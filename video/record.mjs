// Pass 2 — film the golden school day in a real Chrome window (Xvfb :99) with ffmpeg x11grab.
// Every demo line goes through the real app via the "av-say" director hook; every reply is the app's own.
// Output: _preview/video/take.mp4 + events.json (wall-clock times of shots, narration, lines, replies).
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zoomTo, zoomOut, highlight } from "./focus.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const OUT = path.join(root, "_preview", "video");
const APP = "http://localhost:3000";
const M = JSON.parse(readFileSync(path.join(OUT, "manifest.json"), "utf8"));
const S = JSON.parse(readFileSync(path.join(here, "script.json"), "utf8"));
const CARD = (c) => `file://${path.join(here, "card.html")}?${new URLSearchParams(c)}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now();
const events = [];
const log = (e) => events.push({ ...e, t: now() });
const GAP = 350;

// ---------------------------------------------------------------- capture
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "x11grab", "-draw_mouse", "0", "-framerate", "30", "-video_size", "1920x1080", "-i", process.env.DISPLAY || ":99", "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", path.join(OUT, "take.mp4")], { stdio: ["pipe", "inherit", "inherit"] });

const browser = await chromium.launch({ headless: false, args: ["--window-position=0,0", "--window-size=1920,1080", "--hide-scrollbars", "--disable-infobars"], ignoreDefaultArgs: ["--enable-automation"] });
const ctx = await browser.newContext({ viewport: null });
await ctx.addInitScript(() => {
  localStorage.setItem("av-silent", "1");
  localStorage.setItem("av-ui-lang", "en");
  localStorage.setItem("av-voice-lang", "hi");
  localStorage.setItem("av-stt", "browser");
});
const page = await ctx.newPage();
// true fullscreen (no tab/address bar) — Xvfb has no window manager, so ask Chrome directly
const cdp = await ctx.newCDPSession(page);
const { windowId } = await cdp.send("Browser.getWindowForTarget");
await cdp.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "fullscreen" } });
// count every call that starts, so the fast segment never misses one
let callStarts = 0;
let converses = 0;
page.on("response", (r) => {
  if (r.url().includes("/api/call/start")) callStarts += 1;
  if (r.url().includes("/api/converse")) converses += 1;
});
const waitCalls = async (n) => { while (callStarts < n) await sleep(200); };
// Ask Annapurna: replay the exact AI answer captured in pass 1 so audio matches the screen.
await page.route("**/api/ask", (route) => route.fulfill({ json: { answer: M.replies.r_ask.text, error: null, tools: M.ask_tools } }));

await fetch(`${APP}/api/demo/flags`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ai_call_reply: false }) });
await fetch(`${APP}/api/demo/reset`, { method: "POST" });

// sync marker: black → white
await page.setContent("<body style='margin:0;background:#000;width:100vw;height:100vh'></body>");
await sleep(2500);
await page.setContent("<body style='margin:0;background:#fff;width:100vw;height:100vh'></body>");
log({ type: "sync" });
await sleep(800);

// ---------------------------------------------------------------- helpers
let shot = null;
const begin = (id, extra = {}) => { shot = id; console.log(`shot: ${id}`); log({ type: "shot_start", id, ...extra }); };
const end = (id) => log({ type: "shot_end", id });
const dur = (grp, id) => Math.round(M[grp][id].dur * 1000);

async function narrate(id, after = GAP) {
  log({ type: "narr", id, shot });
  await sleep(dur("narration", id) + after);
}

/** Smoothly frame an element: its top sits `offset` px below the viewport top (clear of the sticky bars). */
async function frame(text, offset = 150) {
  await page.evaluate(([t, o]) => {
    const el = [...document.querySelectorAll("h1,h2,h3,div,span,p,button")].find((e) => e.childElementCount < 3 && e.textContent?.trim().startsWith(t));
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - o, behavior: "smooth" });
  }, [text, offset]);
}

async function scrollToText(text, block = "center") {
  await page.evaluate(([t, b]) => {
    const el = [...document.querySelectorAll("h1,h2,h3,div,span,p")].find((e) => e.childElementCount < 3 && e.textContent?.trim().startsWith(t));
    el?.scrollIntoView({ behavior: "smooth", block: b });
  }, [text, block]);
}

/** A person speaks a scripted line into the real app, then we wait for Annapurna's real reply. */
async function say(lineId, replyId, { role = S.lines[lineId].role, endpoint = "/api/converse", onLine, onReply } = {}) {
  const lineMs = dur("lines", lineId);
  const resp = page.waitForResponse((r) => r.url().includes(endpoint) && r.request().method() === "POST", { timeout: 30000 });
  log({ type: "line", id: lineId, shot });
  onLine?.();
  await page.evaluate(([r, text, ms]) => window.dispatchEvent(new CustomEvent("av-say", { detail: { role: r, text, ms } })), [role, S.lines[lineId].hi, Math.round(lineMs * 0.9)]);
  await resp;
  await sleep(Math.max(0, lineMs - (now() - events.at(-1).t)) + 150);
  log({ type: "reply", id: replyId, shot });
  onReply?.(dur("replies", replyId));
  await sleep(dur("replies", replyId) + GAP);
}

/** Run camera moves at fractions of a clip's duration (fire-and-forget, errors ignored). */
const at = (ms, fn) => setTimeout(() => fn().catch(() => {}), ms);
const RED = "#e5482f";
/** Clear any zoom left over from the previous shot (hash routes keep the same document). */
const resetCam = () => page.evaluate(() => {
  const r = document.getElementById("root");
  if (r) { r.style.transition = "none"; r.style.transform = ""; }
  for (const h of document.querySelectorAll("header")) h.style.opacity = "";
}).catch(() => {});

async function api(pathname, body) {
  const r = await fetch(`${APP}${pathname}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}

async function finish(ok) {
  await sleep(500);
  ff.stdin.write("q");
  await new Promise((r) => ff.on("close", r));
  await browser.close().catch(() => {});
  await fetch(`${APP}/api/demo/flags`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ai_call_reply: true }) });
  writeFileSync(path.join(OUT, "events.json"), JSON.stringify(events, null, 2));
  console.log(`${ok ? "recorded" : "FAILED after"} ${events.filter((e) => e.type === "shot_start").length} shots, ${events.length} events`);
  process.exit(ok ? 0 : 1);
}
process.on("unhandledRejection", (e) => { console.error(e); finish(false); });
process.on("uncaughtException", (e) => { console.error(e); finish(false); });

// ---------------------------------------------------------------- ACT 1 · problem
await page.goto(CARD(S.cards.hook));
await sleep(200);
begin("hook", { card: true });
await narrate("n_hook", 900);
end("hook");

await page.goto(`${APP}/#/home`);
await resetCam();
await sleep(2000);
await frame("Four questions no one can answer today", 150);
await sleep(1200);
begin("questions");
await sleep(500);
await narrate("n_questions", 500);
end("questions");

await frame("Served ≠ nourished", 175);
await sleep(1200);
begin("plate");
setTimeout(() => page.getByRole("button", { name: "Dal cut in half" }).click().catch(() => {}), 2600);
await narrate("n_plate", 700);
end("plate");

await page.goto(CARD(S.cards.why));
await sleep(200);
begin("why", { card: true });
await narrate("n_why", 600);
end("why");

// ---------------------------------------------------------------- ACT 2 · solution
await page.goto(CARD(S.cards.title));
await sleep(200);
begin("title", { card: true });
await sleep(3000);
end("title");

await page.goto(`${APP}/#/home`);
await resetCam();
await sleep(1500);
await frame("Four questions no one can answer today", 150);
await sleep(1500);
begin("solution");
const QS = ["How much rice should be cooked", "Did the children actually eat it", "Was the food safe", "What did the children say"];
QS.forEach((q, i) => setTimeout(() => page.locator("button", { hasText: q }).first().click().catch(() => {}), 700 + i * 900));
// then glide to the before → after flow and switch it to "With Annapurna"
setTimeout(() => frame("Funds and grain arrive.", 160).catch(() => {}), 4600);
setTimeout(() => page.getByRole("button", { name: "With Annapurna", exact: true }).click().catch(() => {}), 6100);
await narrate("n_solution", 900);
end("solution");

// ---------------------------------------------------------------- ACT 3 · one school day
await page.goto(CARD(S.cards.day));
await sleep(200);
begin("day", { card: true });
await sleep(2600);
end("day");

await page.goto(`${APP}/#/split`);
await resetCam();
await sleep(2000);
begin("teacher", { label: "09:40 · TEACHER" });
await narrate("n_teacher", 200);
await say("t1", "r_t1", { onReply: () => at(0, async () => { await zoomTo(page, "convo-teacher", { max: 1.6 }); await highlight(page, "convo-teacher", { ms: 4200 }); }) });
await say("t2", "r_t2", { onLine: () => at(0, () => zoomOut(page, 800)),
  onReply: () => at(0, async () => { await zoomTo(page, "convo-teacher", { max: 1.6 }); await highlight(page, "convo-teacher", { ms: 4200 }); }) });
await say("t3", "r_t3", { onLine: () => at(0, () => zoomOut(page, 700)) });
log({ type: "fx", id: "tick", shot });
at(0, async () => { await zoomTo(page, "now", { max: 1.8 }); await highlight(page, "now", { ms: 3600 }); });
await narrate("n_kitchen", 600);
end("teacher");

await page.goto(`${APP}/#/kitchen`);
await resetCam();
await sleep(2000);
begin("kitchen", { label: "10:15 · COOK" });
await say("c1", "r_c1", { onReply: (d) => {
  at(d * 0.22, () => highlight(page, "tip", { ms: d * 0.45 }));
  at(d * 0.7, async () => { await zoomTo(page, "now", { max: 1.8 }); await highlight(page, "now", { ms: 2800 }); });
} });
at(0, () => zoomOut(page, 700));
await sleep(700);
at(0, async () => { await zoomTo(page, "row-turdal", { max: 1.9, fill: 0.7 }); await highlight(page, "row-turdal", { ms: 2600 }); });
await narrate("n_dal", 300);
await say("c3", "r_c3", { onReply: (d) => {
  at(300, () => highlight(page, "row-turdal", { color: RED, ms: d * 0.45 }));
  at(d * 0.5, async () => { await zoomTo(page, "nutri", { max: 1.7 }); await highlight(page, "nutri", { color: RED, ms: d * 0.5 }); });
} });
await sleep(600);
end("kitchen");

// off camera: the cook takes out the rest; the teacher tastes before serving
for (const line of S.offcam.cook_rest) await api("/api/converse", { session_id: "rec-cook-offcam", role: "cook", text: line, lang: "hi" });
await api("/api/converse", { session_id: "rec-teacher-offcam", role: "teacher", text: S.offcam.tasting, lang: "hi" });
await page.reload();
await sleep(2500);

begin("leftover", { label: "14:00 · COOK" });
await narrate("n_leftover", 200);
await say("c4", "r_c4", { onReply: () => at(0, () => zoomTo(page, "convo-cook", { max: 1.5 })) });
await say("c5", "r_c5", { onLine: () => at(0, () => zoomOut(page, 700)), onReply: (d) => at(d * 0.15, async () => { await zoomTo(page, "eaten", { max: 1.8 }); await highlight(page, "eaten", { color: RED, ms: d * 0.8 }); }) });
await sleep(1500);
end("leftover");

// ---------------------------------------------------------------- calls
await page.goto(`${APP}/#/parent`);
await resetCam();
await sleep(2500);
begin("calls", { label: "18:30 · PARENT CALLS" });
await narrate("n_calls", 200);
const greet = page.waitForResponse((r) => r.url().includes("/api/call/start"));
const clickAt = now();
await page.getByRole("button", { name: "Start calls" }).click();
log({ type: "fx", id: "ring", shot });
at(300, () => zoomTo(page, "phone", { fill: 0.9, max: 1.45, ms: 1300 }));
await greet;
await sleep(Math.max(0, 2200 - (now() - clickAt)) + 200);
log({ type: "fx", id: "pickup", shot });
log({ type: "reply", id: "r_call_greet", shot });
await sleep(dur("replies", "r_call_greet") + GAP);
await say("p1a", "r_p1a");
await say("p1b", "r_p1b", { onReply: () => at(0, () => zoomOut(page, 900)) });
await sleep(1200);
end("calls");

// off camera: calls 2–5 through the same API (their results appear on the dashboard)
for (const [k, [a, b]] of S.offcam.calls_fast.entries()) {
  const sid = `rec-call-${k + 2}`;
  await api("/api/call/start", { session_id: sid, lang: "hi" });
  await api("/api/converse", { session_id: sid, role: "parent", text: a, lang: "hi" });
  await api("/api/converse", { session_id: sid, role: "parent", text: b, lang: "hi" });
}

// ---------------------------------------------------------------- dashboard
await api("/api/demo/backdate");
await page.goto(`${APP}/#/dashboard`);
await resetCam();
await sleep(3000);
begin("dash", { label: "19:00 · HEAD TEACHER" });
at(200, async () => { await zoomTo(page, "score", { max: 1.6 }); await highlight(page, "score", { ms: dur("narration", "n_dash") - 900 }); });
await narrate("n_dash", 300);
await zoomOut(page, 600);
await sleep(650);
await scrollToText("Ask Annapurna", "center").catch(() => {});
await sleep(700);
log({ type: "line", id: "ask", shot });
const askInput = page.getByPlaceholder("बोलकर या लिखकर पूछें…");
await askInput.click();
await askInput.pressSequentially(S.lines.ask.hi, { delay: Math.round(dur("lines", "ask") * 0.8 / S.lines.ask.hi.length) });
await page.keyboard.press("Enter");
await sleep(300);
log({ type: "reply", id: "r_ask", shot });
at(0, async () => { await zoomTo(page, "ask", { max: 1.5 }); await highlight(page, "ask", { ms: dur("replies", "r_ask") }); });
await sleep(dur("replies", "r_ask") + 500);
await zoomOut(page, 700);
await sleep(700);
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await sleep(900);
await page.getByRole("button", { name: "Mark done" }).first().click().catch(() => {});
await sleep(1500);
end("dash");

await page.getByRole("button", { name: "Block" }).click();
await sleep(1200);
begin("impact");
await narrate("n_impact", 600);
end("impact");

await page.goto(CARD({ ...S.cards.close, foot: "github.com/shadow-packet/Annapurna-Voice · India Runs on Voice · Scaler × Wispr" }));
await sleep(200);
begin("close", { card: true });
await sleep(900);
await narrate("n_close", 1500);
end("close");

// ---------------------------------------------------------------- finish
await finish(true);
