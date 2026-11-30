// Guided-demo "camera": smooth zoom on #root and pulsing highlight rings, targeting [data-focus] elements.
// Same moves as the video (video/focus.mjs), run in-page.

const root = () => document.getElementById("root");
const el = (id: string) => document.querySelector<HTMLElement>(`[data-focus="${id}"]`);

/** Measure an element as if #root had no transform. */
function rect(target: HTMLElement) {
  const r = root()!;
  const prev = r.style.transform;
  const pt = r.style.transition;
  r.style.transition = "none";
  r.style.transform = "";
  const b = target.getBoundingClientRect();
  const rr = r.getBoundingClientRect();
  r.style.transform = prev;
  void r.offsetWidth;
  r.style.transition = pt;
  return { b, rr };
}

/** Bring a target into view the way a person would: smooth scroll, no zoom. */
export function zoomTo(id: string, _opts: { fill?: number; max?: number; ms?: number; offsetY?: number } = {}): boolean {
  void _opts;
  const target = el(id);
  if (!target) return false;
  const b = target.getBoundingClientRect();
  const fullyVisible = b.top >= 80 && b.bottom <= innerHeight - 150;
  if (!fullyVisible) target.scrollIntoView({ behavior: "smooth", block: b.height > innerHeight * 0.6 ? "start" : "center" });
  return true;
}

/** Kept for the script's shape; the app demo never zooms. */
export function zoomOut(_ms = 0) {
  void _ms;
}

/** Instantly clear any zoom (page change, exit). */
export function resetCamera() {
  const r = root();
  if (r) {
    r.style.transition = "none";
    r.style.transform = "";
  }
  for (const h of document.querySelectorAll<HTMLElement>("#root header")) h.style.opacity = "";
  document.querySelectorAll(".av-hl").forEach((n) => n.remove());
}

export function highlight(id: string, { color = "#ffa946", ms = 3200, pad = 10 } = {}): boolean {
  const target = el(id);
  const r = root();
  if (!target || !r) return false;
  if (!document.getElementById("av-hl-style")) {
    const st = document.createElement("style");
    st.id = "av-hl-style";
    st.textContent = `@keyframes avPulse{0%{box-shadow:0 0 0 0 var(--c)}70%{box-shadow:0 0 0 18px transparent}100%{box-shadow:0 0 0 0 transparent}}
      @keyframes avIn{from{opacity:0;transform:scale(1.06)}to{opacity:1;transform:none}}
      .av-hl{position:absolute;pointer-events:none;z-index:60;border:4px solid var(--c);border-radius:22px;
        animation:avIn .45s cubic-bezier(.16,1,.3,1) both, avPulse 1.2s ease-out .3s 3;transition:opacity .5s}`;
    document.head.appendChild(st);
  }
  const { b, rr } = rect(target);
  if (getComputedStyle(r).position === "static") r.style.position = "relative";
  const d = document.createElement("div");
  d.className = "av-hl";
  d.style.setProperty("--c", color);
  Object.assign(d.style, { left: `${b.left - rr.left - pad}px`, top: `${b.top - rr.top - pad}px`, width: `${b.width + 2 * pad}px`, height: `${b.height + 2 * pad}px` });
  r.appendChild(d);
  window.setTimeout(() => {
    d.style.opacity = "0";
    window.setTimeout(() => d.remove(), 600);
  }, ms);
  return true;
}

/** Smoothly scroll so an element whose text starts with `text` sits `offset` px below the top. */
export function frameText(text: string, offset = 150) {
  const t = [...document.querySelectorAll<HTMLElement>("h1,h2,h3,div,span,p,button")].find((e) => e.childElementCount < 3 && e.textContent?.trim().startsWith(text));
  if (t) window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - offset, behavior: "smooth" });
}

export function clickButton(text: string, exact = false) {
  const b = [...document.querySelectorAll<HTMLButtonElement>("button")].find((x) => (exact ? x.textContent?.trim() === text : x.textContent?.includes(text)));
  b?.click();
  return !!b;
}
