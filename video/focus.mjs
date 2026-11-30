// Camera helpers for the recorder: smooth in-browser zoom (crisp text, no upscaling) and pulsing highlights.
// Targets are elements marked with data-focus="…" in the app.

/** Zoom the page so the target fills most of the screen. Returns false if the target is missing. */
export async function zoomTo(page, id, { fill = 0.82, max = 1.9, ms = 1100, offsetY = 70 } = {}) {
  return page.evaluate(([id, fill, max, ms, offsetY]) => {
    const el = document.querySelector(`[data-focus="${id}"]`);
    const root = document.getElementById("root");
    if (!el || !root) return false;
    // measure with the current transform removed, so repeated zooms compose correctly
    const prev = root.style.transform;
    root.style.transition = "none";
    root.style.transform = "";
    const r = el.getBoundingClientRect();
    root.style.transform = prev;
    void root.offsetWidth;
    const W = innerWidth, H = innerHeight;
    const s = Math.min(max, (W * fill) / r.width, (H * fill) / r.height);
    const cx = r.left + scrollX + r.width / 2, cy = r.top + scrollY + r.height / 2 + offsetY;
    let tx = W / 2 - s * cx, ty = scrollY + H / 2 - s * cy;
    tx = Math.min(0, Math.max(W - s * W, tx));
    ty = Math.min(scrollY * (1 - s), ty);  // never reveal above the page top; below the page end is fine
    document.documentElement.style.overflowX = "hidden";
    root.style.transformOrigin = "0 0";
    root.style.transition = `transform ${ms}ms cubic-bezier(.65,0,.35,1)`;
    root.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    for (const h of document.querySelectorAll("header")) { h.style.transition = "opacity .5s"; h.style.opacity = "0"; }
    return true;
  }, [id, fill, max, ms, offsetY]);
}

/** Ease back to the full page. */
export async function zoomOut(page, ms = 1000) {
  await page.evaluate((ms) => {
    const root = document.getElementById("root");
    if (!root || !root.style.transform) return;
    root.style.transition = `transform ${ms}ms cubic-bezier(.65,0,.35,1)`;
    root.style.transform = "translate(0px, 0px) scale(1)";
    for (const h of document.querySelectorAll("header")) h.style.opacity = "";
    // only clear if no newer zoom started meanwhile
    setTimeout(() => { if (root.style.transform === "translate(0px, 0px) scale(1)") { root.style.transition = ""; root.style.transform = ""; } }, ms + 50);
  }, ms);
}

/** Draw a pulsing ring around the target (amber, or coral for a warning). */
export async function highlight(page, id, { color = "#ffa946", ms = 3200, pad = 10 } = {}) {
  return page.evaluate(([id, color, ms, pad]) => {
    const el = document.querySelector(`[data-focus="${id}"]`);
    const root = document.getElementById("root");
    if (!el || !root) return false;
    if (!document.getElementById("av-hl-style")) {
      const st = document.createElement("style");
      st.id = "av-hl-style";
      st.textContent = `@keyframes avPulse{0%{box-shadow:0 0 0 0 var(--c)}70%{box-shadow:0 0 0 18px transparent}100%{box-shadow:0 0 0 0 transparent}}
        @keyframes avIn{from{opacity:0;transform:scale(1.06)}to{opacity:1;transform:none}}
        .av-hl{position:absolute;pointer-events:none;z-index:60;border:4px solid var(--c);border-radius:22px;
          animation:avIn .45s cubic-bezier(.16,1,.3,1) both, avPulse 1.2s ease-out .3s 3;transition:opacity .5s}`;
      document.head.appendChild(st);
    }
    // position in #root's own (untransformed) coordinates
    const prev = root.style.transform, pt = root.style.transition;
    root.style.transition = "none"; root.style.transform = "";
    const r = el.getBoundingClientRect(), rr = root.getBoundingClientRect();
    root.style.transform = prev; void root.offsetWidth; root.style.transition = pt;
    if (getComputedStyle(root).position === "static") root.style.position = "relative";
    const d = document.createElement("div");
    d.className = "av-hl";
    d.style.setProperty("--c", color);
    Object.assign(d.style, { left: `${r.left - rr.left - pad}px`, top: `${r.top - rr.top - pad}px`, width: `${r.width + 2 * pad}px`, height: `${r.height + 2 * pad}px` });
    root.appendChild(d);
    setTimeout(() => { d.style.opacity = "0"; setTimeout(() => d.remove(), 600); }, ms);
    return true;
  }, [id, color, ms, pad]);
}
