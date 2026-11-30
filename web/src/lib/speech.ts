import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Lang } from "./api";
import { encodeWav, downsample } from "./wav";

export type SttProvider = "browser" | "groq" | "wispr";
export type VoiceState = "idle" | "listening" | "processing";

/* ------------------------------------------------------------------ STT */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SR: any = typeof window !== "undefined" ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;
export const browserSttSupported = !!SR;
export const micSupported = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

interface Options {
  lang: Lang;
  provider: SttProvider;
  onFinal: (text: string) => void;
}

/** One hook for all speech engines. Exposes a live mic level (0..1) for the orb. */
export function useVoice({ lang, provider, onFinal }: Options) {
  const [state, setState] = useState<VoiceState>("idle");
  const [interim, setInterim] = useState("");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const cleanup = useRef<() => void>(() => {});
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const stop = useCallback(() => {
    cleanup.current();
  }, []);

  useEffect(() => () => cleanup.current(), []);

  const start = useCallback(async () => {
    cleanup.current();
    setError(null);
    setInterim("");
    const useBrowser = provider === "browser" || !micSupported;
    if (useBrowser && !SR) {
      setError("no-stt");
      return;
    }

    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let raf = 0;
    let stopped = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let rec: any = null;
    const chunks: Float32Array[] = [];
    let finish: (() => void) | null = null;

    const teardown = () => {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      try {
        rec?.abort?.();
      } catch {
        /* ignore */
      }
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close().catch(() => {});
      setLevel(0);
    };
    cleanup.current = () => {
      if (finish && !stopped) finish();
      else teardown();
      setState((s) => (s === "listening" ? "idle" : s));
    };

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      setError("mic-denied");
      setState("idle");
      return;
    }
    ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    src.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);

    let spoke = false;
    let lastVoice = performance.now();
    const t0 = performance.now();
    const meter = () => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      setLevel(Math.min(1, rms * 9));
      const now = performance.now();
      if (rms > 0.025) {
        spoke = true;
        lastVoice = now;
      }
      if (!useBrowser && finish) {
        // simple end-of-speech detection for recorded engines
        if ((spoke && now - lastVoice > 1300) || now - t0 > 15000) finish();
        else if (!spoke && now - t0 > 7000) {
          teardown();
          setState("idle");
          return;
        }
      }
      raf = requestAnimationFrame(meter);
    };
    raf = requestAnimationFrame(meter);
    setState("listening");

    if (useBrowser) {
      rec = new SR();
      rec.lang = lang === "hi" ? "hi-IN" : "en-IN";
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      let finalText = "";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (e: any) => {
        let inter = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0].transcript;
          else inter += r[0].transcript;
        }
        setInterim((finalText + " " + inter).trim());
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onerror = (e: any) => {
        if (e.error === "not-allowed") setError("mic-denied");
        else if (e.error !== "no-speech" && e.error !== "aborted") setError(e.error);
      };
      rec.onend = () => {
        teardown();
        const text = finalText.trim();
        setInterim("");
        setState("idle");
        if (text) onFinalRef.current(text);
      };
      finish = () => {
        try {
          rec.stop();
        } catch {
          teardown();
        }
      };
      rec.start();
      return;
    }

    // Recorded engines (Groq Whisper / Wispr): capture PCM, send WAV.
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    proc.onaudioprocess = (e) => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    src.connect(proc);
    proc.connect(ctx.destination);
    const rate = ctx.sampleRate;
    finish = async () => {
      finish = null;
      teardown();
      if (!spoke) {
        setState("idle");
        return;
      }
      setState("processing");
      try {
        const total = chunks.reduce((n, c) => n + c.length, 0);
        const pcm = new Float32Array(total);
        let off = 0;
        for (const c of chunks) {
          pcm.set(c, off);
          off += c.length;
        }
        const wav = encodeWav(downsample(pcm, rate, 16000), 16000);
        const { text } = await api.stt(wav, provider, lang);
        setState("idle");
        if (text.trim()) onFinalRef.current(text.trim());
      } catch (err) {
        setError(err instanceof Error ? err.message : "stt-failed");
        setState("idle");
      }
    };
  }, [lang, provider]);

  return { state, interim, level, error, start, stop };
}

/* ------------------------------------------------------------------ TTS */

let voices: SpeechSynthesisVoice[] = [];
function loadVoices() {
  if (typeof speechSynthesis === "undefined") return;
  voices = speechSynthesis.getVoices();
}
if (typeof speechSynthesis !== "undefined") {
  loadVoices();
  speechSynthesis.onvoiceschanged = loadVoices;
}

export function pickVoice(lang: Lang): SpeechSynthesisVoice | null {
  const want = lang === "hi" ? ["hi-IN", "hi"] : ["en-IN", "en-GB", "en-US", "en"];
  for (const w of want) {
    const list = voices.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith(w.toLowerCase()));
    if (list.length) return list.find((v) => /google|female|swara|kalpana|lekha|neerja/i.test(v.name)) ?? list[0];
  }
  return null;
}

export const ttsSupported = typeof speechSynthesis !== "undefined";

let serverVoice = false;
/** Enabled when the API reports SARVAM_API_KEY — Annapurna then speaks with her natural voice. */
export function setServerVoice(on: boolean) {
  serverVoice = on;
}
const silent = () => {
  try {
    return localStorage.getItem("av-silent") === "1";
  } catch {
    return false;
  }
};
let currentAudio: HTMLAudioElement | null = null;

async function speakServer(text: string, lang: Lang, onStart?: () => void): Promise<boolean> {
  try {
    const r = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, role: "annapurna", lang: lang === "hi" ? "hi-IN" : "en-IN" }),
    });
    if (!r.ok) return false;
    const url = URL.createObjectURL(await r.blob());
    await new Promise<void>((resolve) => {
      const a = new Audio(url);
      currentAudio = a;
      a.onplay = () => onStart?.();
      a.onended = a.onerror = () => resolve();
      a.play().catch(() => resolve());
    });
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

/** Speak text; resolves when done. Long text is split per sentence (Chrome cuts off ~15 s). */
export async function speak(text: string, lang: Lang, onStart?: () => void): Promise<void> {
  if (!text || silent()) return;
  if (serverVoice && (await speakServer(text, lang, onStart))) return;
  return speakBrowser(text, lang, onStart);
}

function speakBrowser(text: string, lang: Lang, onStart?: () => void): Promise<void> {
  if (!ttsSupported || !text) return Promise.resolve();
  speechSynthesis.cancel();
  const parts = text.split(/(?<=[।.?!])\s+/).filter(Boolean);
  const voice = pickVoice(lang);
  return new Promise((resolve) => {
    let i = 0;
    let started = false;
    const next = () => {
      if (i >= parts.length) return resolve();
      const u = new SpeechSynthesisUtterance(parts[i++]);
      u.lang = voice?.lang ?? (lang === "hi" ? "hi-IN" : "en-IN");
      if (voice) u.voice = voice;
      u.rate = lang === "hi" ? 1.0 : 1.02;
      u.onstart = () => {
        if (!started) {
          started = true;
          onStart?.();
        }
      };
      u.onend = next;
      u.onerror = () => resolve();
      speechSynthesis.speak(u);
    };
    next();
    // Safety net if the engine never fires onend.
    setTimeout(resolve, 2500 + text.length * 110);
  });
}

export function stopSpeaking() {
  currentAudio?.pause();
  currentAudio = null;
  if (ttsSupported) speechSynthesis.cancel();
}
