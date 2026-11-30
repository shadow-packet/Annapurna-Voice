// The guided demo: one school day played through the real app, with the same voices and camera as the video.
// Every scripted line goes through the real parser/backend; Annapurna's reply on screen is the app's own.
// If the live reply matches the recorded one, the recorded Sarvam voice plays; otherwise the live text is spoken.
import { api, type Role, type Turn } from "../lib/api";
import { demo, askMic, sayLine, waitReply } from "../lib/demo";
import { speak, stopSpeaking } from "../lib/speech";
import type { Page } from "../lib/store";
import clipsJson from "./clips.json";
import { clickButton, frameText, highlight, resetCamera, zoomOut, zoomTo } from "./camera";

type Clip = { role: string; text: string; en: string; dur: number };
const CLIPS = clipsJson as Record<string, Clip>;
const RED = "#e5482f";

export type Mode = "watch" | "voice";
export type Speaker = "narrator" | "teacher" | "cook" | "parent" | "annapurna";

export interface YourTurn {
  role: Role;
  prompt: string;
  suggestion: { hi: string; en: string };
  seconds: number;
}

export interface DemoState {
  running: boolean;
  part: number;
  caption: { who: Speaker; text: string; hindi?: boolean } | null;
  paused: boolean;
  turn: YourTurn | null;
  listening: boolean;
  ended: boolean;
}

export const PARTS = [
  { id: "intro", label: "The problem", time: "" },
  { id: "teacher", label: "Attendance", time: "09:40" },
  { id: "kitchen", label: "Cooking", time: "10:15" },
  { id: "leftover", label: "Leftovers", time: "14:00" },
  { id: "calls", label: "Parent calls", time: "18:30" },
  { id: "dash", label: "Report", time: "19:00" },
] as const;

const OFFCAM = {
  cook_rest: ["ले लिया", "ले लिया", "ले लिया", "ले लिया"],
  tasting: "खाना चखा, स्वाद ठीक है",
  calls_fast: [
    ["बहुत बढ़िया था, बच्ची खुश थी", "हाँ"],
    ["चावल कच्चा था", "हाँ, भर गया"],
    ["खाना अच्छा था", "हाँ"],
    ["ठीक था, पर थोड़ा कम मिला", "नहीं, भूखा आया"],
  ],
};

const norm = (s: string) => s.replace(/\s+/g, " ").replace(/[।.?!,—–-]/g, "").trim();
class Abort extends Error {}

export class Director {
  private ac = new AbortController();
  private audio: HTMLAudioElement | null = null;
  private timers: number[] = [];
  private paused = false;
  private sent = new Set<string>();
  private choice: ((c: "tap" | "mic" | "auto") => void) | null = null;
  private skipTo: number | null = null;
  state: DemoState = { running: false, part: 0, caption: null, paused: false, turn: null, listening: false, ended: false };

  constructor(
    private mode: Mode,
    private go: (p: Page) => void,
    private refresh: () => void,
    private onState: (s: DemoState) => void,
    /** Switch the app's voice language (the demo runs in Hindi, like the video) and restore it after. */
    private setVoice: (l: "hi" | "en") => void = () => {},
    private prevVoice: "hi" | "en" = "hi",
  ) {}

  private set(p: Partial<DemoState>) {
    this.state = { ...this.state, ...p };
    this.onState(this.state);
  }

  // ------------------------------------------------------------------ public controls
  async start() {
    this.setVoice("hi");
    await new Promise((r) => setTimeout(r, 50));
    demo.active = true;
    demo.mute = true;
    for (const id of Object.keys(CLIPS)) new Audio(`/demo/${id}.mp3`).preload = "auto";
    this.set({ running: true, ended: false, part: 0 });
    await api.demoFlags(false).catch(() => {});
    await api.reset().catch(() => {});
    this.refresh();
    let i = 0;
    while (i < PARTS.length && this.state.running) {
      this.set({ part: i, turn: null });
      this.ac = new AbortController();
      try {
        await this.parts[i]();
        i += 1;
      } catch (e) {
        if (!this.state.running) return;
        if (!(e instanceof Abort || (e as Error)?.name === "AbortError")) console.warn("demo step failed", e);
        this.cleanup();
        // finish the skipped part quietly so the next one starts from the right state
        await this.catchUp(i).catch(() => {});
        i = this.skipTo ?? i + 1;
        this.skipTo = null;
      }
    }
    if (this.state.running) this.finish();
  }

  next() {
    if (!this.state.running) return;
    this.skipTo = this.state.part + 1;
    this.ac.abort();
  }

  pause(on: boolean) {
    this.paused = on;
    if (on) this.audio?.pause();
    else this.audio?.play().catch(() => {});
    this.set({ paused: on });
  }

  choose(c: "tap" | "mic" | "auto") {
    this.choice?.(c);
  }

  stop() {
    this.set({ running: false, caption: null, turn: null, paused: false, listening: false });
    this.ac.abort();
    this.cleanup();
    resetCamera();
    demo.active = false;
    demo.mute = false;
    this.setVoice(this.prevVoice);
    api.demoFlags(true).catch(() => {});
  }

  private finish() {
    this.cleanup();
    resetCamera();
    demo.mute = false;
    demo.active = false;
    this.setVoice(this.prevVoice);
    api.demoFlags(true).catch(() => {});
    this.set({ ended: true, caption: null, turn: null });
    this.play("n_close", { who: "narrator" }).catch(() => {});
  }

  private cleanup() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.audio?.pause();
    this.audio = null;
    stopSpeaking();
    this.choice = null;
    demo.mute = true;
    this.set({ turn: null, listening: false });
  }

  // ------------------------------------------------------------------ primitives
  private check() {
    if (this.ac.signal.aborted) throw new Abort();
  }

  private async sleep(ms: number) {
    let left = ms;
    while (left > 0) {
      this.check();
      await new Promise((r) => setTimeout(r, Math.min(100, left)));
      if (!this.paused) left -= 100;
    }
    this.check();
  }

  /** Fire a camera move later (ignored after abort). */
  private at(ms: number, fn: () => void) {
    this.timers.push(window.setTimeout(() => !this.ac.signal.aborted && fn(), ms));
  }

  private async play(id: string, cap?: { who: Speaker; text?: string }) {
    const c = CLIPS[id];
    if (cap) this.set({ caption: { who: cap.who, text: cap.text ?? c.en } });
    const a = new Audio(`/demo/${id}.mp3`);
    this.audio = a;
    await new Promise<void>((resolve) => {
      const fallback = window.setTimeout(resolve, c.dur * 1000 + 4000);
      a.onended = a.onerror = () => {
        clearTimeout(fallback);
        resolve();
      };
      this.ac.signal.addEventListener("abort", () => {
        a.pause();
        resolve();
      });
      a.play().catch(() => window.setTimeout(resolve, c.dur * 1000));
    });
    while (this.paused) await new Promise((r) => setTimeout(r, 100));
    this.check();
  }

  private async narrate(id: string, after = 300) {
    await this.play(id, { who: "narrator" });
    await this.sleep(after);
  }

  private async page(p: Page, wait = 1400) {
    resetCamera();
    this.go(p);
    window.scrollTo({ top: 0 });
    await this.sleep(wait);
  }

  /** Speak Annapurna's reply: recorded voice if it matches the live reply, else the live text. */
  private async reply(replyId: string, turn: Turn) {
    if (norm(turn.reply) === norm(CLIPS[replyId].text)) {
      await this.play(replyId, { who: "annapurna" });
    } else {
      this.set({ caption: { who: "annapurna", text: turn.reply, hindi: true } });
      await Promise.race([speak(turn.reply, "hi"), new Promise((r) => this.ac.signal.addEventListener("abort", r))]);
      this.check();
    }
  }

  /** A scripted line spoken into the real app, then Annapurna's real reply. */
  private async say(lineId: string, replyId: string, hooks: { onLine?: () => void; onReply?: (ms: number) => void; turn?: Omit<YourTurn, "suggestion" | "role" | "seconds"> } = {}) {
    const line = CLIPS[lineId];
    const role = line.role as Role;
    if (hooks.turn && this.mode === "voice") {
      const handled = await this.yourTurn(role, lineId, replyId, hooks);
      if (handled) return;
    }
    demo.mute = true;
    hooks.onLine?.();
    this.set({ caption: { who: role as Speaker, text: line.en } });
    const pending = waitReply(role, this.ac.signal);
    const voice = this.play(lineId);
    sayLine(role, line.text, Math.round(line.dur * 900));
    this.sent.add(lineId);
    const turn = await pending;
    await voice;
    await this.sleep(150);
    hooks.onReply?.(CLIPS[replyId].dur * 1000);
    await this.reply(replyId, turn);
    await this.sleep(350);
  }

  /** "Your turn": the visitor speaks (or taps the suggestion); returns false to fall back to the recording. */
  private async yourTurn(role: Role, lineId: string, replyId: string, hooks: { onLine?: () => void; onReply?: (ms: number) => void; turn?: { prompt: string } }) {
    const line = CLIPS[lineId];
    this.set({ caption: null, turn: { role, prompt: hooks.turn!.prompt, suggestion: { hi: line.text, en: line.en }, seconds: 14 } });
    const c = await new Promise<"tap" | "mic" | "auto">((resolve) => {
      this.choice = resolve;
      this.ac.signal.addEventListener("abort", () => resolve("auto"));
    });
    this.choice = null;
    this.check();
    this.set({ turn: null });
    if (c === "auto") return false;
    demo.mute = true; // Annapurna's reply is voiced here, in the video's voice when it matches
    hooks.onLine?.();
    const pending = waitReply(role, this.ac.signal, c === "mic" ? 30000 : 20000);
    let voice: Promise<void> = Promise.resolve();
    if (c === "tap") {
      // the tapped line is spoken in the same recorded voice as the video
      this.set({ caption: { who: role as Speaker, text: line.en } });
      voice = this.play(lineId);
      sayLine(role, line.text, Math.round(line.dur * 900));
    } else {
      this.set({ listening: true, caption: null });
      askMic(role);
    }
    try {
      const turn = await pending;
      await voice;
      this.sent.add(lineId);
      this.set({ listening: false });
      await this.sleep(150);
      hooks.onReply?.(CLIPS[replyId].dur * 1000);
      await this.reply(replyId, turn);
      await this.sleep(350);
      return true;
    } catch (e) {
      this.set({ listening: false });
      if ((e as Error)?.message === "timeout") return false; // nothing heard: play it for them
      throw e;
    }
  }

  private async conv(session: string, role: Role, text: string) {
    await api.converse(session, role, text, "hi");
  }

  // ------------------------------------------------------------------ the day
  private wide = () => window.innerWidth >= 1280;

  private parts: (() => Promise<void>)[] = [
    // 0 · the problem (landing page)
    async () => {
      await this.page("home", 900);
      await this.narrate("n_hook", 400);
      frameText("Four questions no one can answer today", 150);
      await this.sleep(1000);
      await this.narrate("n_questions", 400);
      frameText("Served ≠ nourished", 175);
      await this.sleep(900);
      this.at(2600, () => clickButton("Dal cut in half"));
      await this.narrate("n_plate", 500);
      frameText("Why this is still unsolved", 560);
      await this.sleep(900);
      await this.narrate("n_why", 400);
      frameText("Four questions no one can answer today", 150);
      await this.sleep(1000);
      ["How much rice should be cooked", "Did the children actually eat it", "Was the food safe", "What did the children say"].forEach((q, i) => this.at(700 + i * 900, () => clickButton(q)));
      this.at(4600, () => frameText("Funds and grain arrive.", 160));
      this.at(6100, () => clickButton("With Annapurna", true));
      await this.narrate("n_solution", 900);
    },

    // 1 · 09:40 teacher takes attendance by voice
    async () => {
      await this.page(this.wide() ? "split" : "teacher", 1600);
      await this.narrate("n_teacher", 200);
      const focus = () => {
        zoomTo("convo-teacher", { max: 1.6 });
        highlight("convo-teacher", { ms: 4200 });
      };
      await this.say("t1", "r_t1", { onReply: () => this.at(0, focus) });
      await this.say("t2", "r_t2", {
        onLine: () => zoomOut(800),
        onReply: () => this.at(0, focus),
        turn: { prompt: "You're the teacher. Correct one class count — e.g. class 2 has 25." },
      });
      await this.say("t3", "r_t3", { onLine: () => zoomOut(700) });
      if (this.wide()) {
        this.at(0, () => {
          zoomTo("now", { max: 1.8 });
          highlight("now", { ms: 3200 });
        });
        await this.narrate("n_kitchen", 600);
        zoomOut(700);
      }
    },

    // 2 · 10:15 cook: quantities, yesterday's lesson, the dal shortfall
    async () => {
      await this.page("kitchen", 1600);
      await this.say("c1", "r_c1", {
        onReply: (d) => {
          this.at(d * 0.22, () => highlight("tip", { ms: d * 0.45 }));
          this.at(d * 0.7, () => {
            zoomTo("now", { max: 1.8 });
            highlight("now", { ms: 2800 });
          });
        },
      });
      zoomOut(700);
      await this.sleep(700);
      this.at(0, () => {
        zoomTo("row-turdal", { max: 1.9, fill: 0.7 });
        highlight("row-turdal", { ms: 2600 });
      });
      await this.narrate("n_dal", 300);
      await this.say("c3", "r_c3", {
        onReply: (d) => {
          this.at(300, () => highlight("row-turdal", { color: RED, ms: d * 0.45 }));
          this.at(d * 0.5, () => {
            zoomTo("nutri", { max: 1.7 });
            highlight("nutri", { color: RED, ms: d * 0.5 });
          });
        },
        turn: { prompt: "You're the cook. Tell Annapurna how much dal you took out — try less than needed." },
      });
      await this.sleep(900);
      zoomOut(700);
      await this.offcamKitchen();
    },

    // 3 · 14:00 leftovers → % eaten and protein per child
    async () => {
      resetCamera();
      this.refresh();
      window.scrollTo({ top: 0, behavior: "smooth" });
      await this.sleep(800);
      await this.narrate("n_leftover", 200);
      await this.say("c4", "r_c4", { onReply: () => this.at(0, () => zoomTo("convo-cook", { max: 1.5 })) });
      await this.say("c5", "r_c5", {
        onLine: () => zoomOut(700),
        onReply: (d) =>
          this.at(d * 0.15, () => {
            zoomTo("eaten", { max: 1.8 });
            highlight("eaten", { color: RED, ms: d * 0.8 });
          }),
      });
      await this.sleep(1200);
      zoomOut(700);
    },

    // 4 · 18:30 parent call
    async () => {
      await this.page("parent", 1600);
      await this.narrate("n_calls", 200);
      const greet = waitReply("parent", this.ac.signal, 15000);
      clickButton("Start calls");
      this.sent.add("call1");
      this.at(300, () => zoomTo("phone", { fill: 0.9, max: 1.45, ms: 1300 }));
      this.set({ caption: { who: "annapurna", text: "Calling a parent…" } });
      const turn = await greet;
      await this.sleep(150);
      await this.reply("r_call_greet", turn);
      await this.sleep(300);
      await this.say("p1a", "r_p1a", { turn: { prompt: "You're the parent. Tell Annapurna how today's food was." } });
      await this.say("p1b", "r_p1b", { onReply: () => this.at(0, () => zoomOut(900)) });
      await this.sleep(600);
      await this.offcamCalls();
    },

    // 5 · 19:00 head teacher's report
    async () => {
      await api.backdate().catch(() => {});
      await this.page("dashboard", 2200);
      this.at(200, () => {
        zoomTo("score", { max: 1.6 });
        highlight("score", { ms: CLIPS.n_dash.dur * 1000 - 600 });
      });
      await this.narrate("n_dash", 300);
      zoomOut(600);
      await this.sleep(700);
      document.querySelector('[data-focus="ask"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
      await this.sleep(900);
      window.dispatchEvent(new CustomEvent("av-ask", { detail: { q: CLIPS.ask.text, answer: CLIPS.r_ask.text, tools: ["get_today"] } }));
      await this.play("ask", { who: "teacher" });
      await this.sleep(1300);
      this.at(0, () => {
        zoomTo("ask", { max: 1.5 });
        highlight("ask", { ms: CLIPS.r_ask.dur * 1000 });
      });
      await this.play("r_ask", { who: "annapurna" });
      await this.sleep(500);
      zoomOut(700);
      await this.sleep(700);
      window.scrollTo({ top: 0, behavior: "smooth" });
      await this.sleep(700);
      clickButton("Block", true);
      await this.sleep(900);
      await this.narrate("n_impact", 500);
    },
  ];

  // ------------------------------------------------------------------ off-camera work + skipping
  private async offcamKitchen() {
    if (!this.sent.has("cook_rest")) {
      for (const l of OFFCAM.cook_rest) await this.conv("demo-cook-offcam", "cook", l);
      this.sent.add("cook_rest");
    }
    if (!this.sent.has("tasting")) {
      await this.conv("demo-teacher-offcam", "teacher", OFFCAM.tasting);
      this.sent.add("tasting");
    }
    this.refresh();
  }

  private async offcamCalls() {
    if (this.sent.has("calls_fast")) return;
    this.sent.add("calls_fast");
    for (const [k, [a, b]] of OFFCAM.calls_fast.entries()) {
      const sid = `demo-call-${Date.now()}-${k}`;
      await api.startCall(sid, "hi");
      await this.conv(sid, "parent", a);
      await this.conv(sid, "parent", b);
    }
    this.refresh();
  }

  /** Quietly do whatever the skipped part had not done yet, through the API. */
  private async catchUp(part: number) {
    const once = async (id: string, fn: () => Promise<void>) => {
      if (this.sent.has(id)) return;
      this.sent.add(id);
      await fn();
    };
    const t = "demo-skip-teacher";
    if (part === 1) {
      await once("t1", () => this.conv(t, "teacher", CLIPS.t1.text));
      if (!this.sent.has("t2")) await once("t2", () => this.conv(t, "teacher", CLIPS.t2.text));
      await once("t3", () => this.conv(t, "teacher", CLIPS.t3.text));
    }
    if (part === 2) {
      await once("c1", () => this.conv("demo-skip-cook", "cook", CLIPS.c1.text));
      await once("c3", () => this.conv("demo-skip-cook", "cook", CLIPS.c3.text));
      await this.offcamKitchen();
    }
    if (part === 3) {
      await once("c4", () => this.conv("demo-skip-left", "cook", CLIPS.c4.text));
      await once("c5", () => this.conv("demo-skip-left", "cook", CLIPS.c5.text));
    }
    if (part === 4) {
      if (!this.sent.has("call1")) {
        this.sent.add("call1");
        await api.startCall("demo-skip-call", "hi");
        await this.conv("demo-skip-call", "parent", CLIPS.p1a.text);
        await this.conv("demo-skip-call", "parent", CLIPS.p1b.text);
      }
      await this.offcamCalls();
    }
    this.refresh();
  }
}
