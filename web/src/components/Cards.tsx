import { motion } from "motion/react";
import { PackagePlus, SearchCheck, Soup, ThumbsUp, Utensils } from "lucide-react";
import type { Card, Lang, PlanItem } from "../lib/api";
import { CLASS_LABEL, issueLabel } from "../lib/i18n";
import { Check, CountUp, EASE } from "./ui";

const kg = (n: number) => (n < 1 ? `${Math.round(n * 1000)} g` : `${+n.toFixed(2)} kg`);

export function AttendanceGrid({ counts, changed, lang, dark = false }: { counts: Record<string, number>; changed?: number | null; lang: Lang; dark?: boolean }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {Object.entries(counts).map(([g, n], i) => (
        <motion.div
          key={g}
          initial={{ opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: i * 0.04, duration: 0.6, ease: EASE }}
          className={`rounded-2xl border px-3 py-2 ${
            Number(g) === changed ? "border-amber bg-amber/25" : dark ? "border-white/10 bg-white/5" : "border-line bg-white/70"
          }`}
        >
          <div className="tc !text-[10px]">{CLASS_LABEL[lang][Number(g)]}</div>
          <CountUp value={n} className="display text-3xl" />
        </motion.div>
      ))}
    </div>
  );
}

export function PlanList({ items, current, lang, dark = false }: { items: PlanItem[]; current?: string | null; lang: Lang; dark?: boolean }) {
  return (
    <ul className="space-y-2">
      {items.map((it, i) => {
        const isCur = it.key === current;
        return (
          <motion.li
            key={it.key}
            layout
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05, duration: 0.6, ease: EASE }}
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 transition-colors ${
              isCur ? "border-amber bg-amber/20" : it.issued ? (dark ? "border-white/5 bg-white/[.03] opacity-60" : "border-line bg-mint/40") : dark ? "border-white/10" : "border-line bg-white/60"
            }`}
          >
            <div className="flex items-center gap-3">
              <span className={`grid h-7 w-7 place-items-center rounded-full ${it.issued ? "bg-green text-white" : isCur ? "bg-amber text-ink" : dark ? "bg-white/10" : "bg-paper-2"}`}>
                {it.issued ? <Check className="h-4 w-4" /> : <span className="mono text-xs">{i + 1}</span>}
              </span>
              <span className={`font-semibold ${lang === "hi" ? "hindi text-lg" : ""}`}>{lang === "hi" ? it.hi : it.en}</span>
            </div>
            <div className="text-right">
              <div className={`font-semibold ${lang === "hi" ? "hindi" : ""}`}>{lang === "hi" ? it.say_hi : it.say_en}</div>
              <div className="mono text-[11px] opacity-60">
                {kg(it.kg)}
                {it.issued && Math.abs(it.issued_kg - it.kg) > 0.05 ? ` → ${kg(it.issued_kg)}` : ""}
              </div>
            </div>
          </motion.li>
        );
      })}
    </ul>
  );
}

export function CardView({ card, lang, dark = false }: { card: Card; lang: Lang; dark?: boolean }) {
  const shell = `rounded-3xl border p-4 ${dark ? "border-white/10 bg-white/5" : "border-line bg-white/80"}`;
  switch (card.type) {
    case "attendance": {
      const c = card as unknown as { counts: Record<string, number>; primary: number; upper: number; total: number; changed: number | null; estimated?: boolean };
      return (
        <div className={shell}>
          <div className="mb-3 flex items-baseline justify-between">
            <span className="tc">{lang === "hi" ? "हाजिरी — पुष्टि करें" : "Attendance — confirm"}</span>
            <span className="display text-3xl">
              <CountUp value={c.total} /> <span className="text-base opacity-60">{lang === "hi" ? "बच्चे" : "children"}</span>
            </span>
          </div>
          <AttendanceGrid counts={c.counts} changed={c.changed} lang={lang} dark={dark} />
          <div className="mono mt-3 flex gap-4 text-xs opacity-70">
            <span>P {c.primary}</span>
            <span>U {c.upper}</span>
            {c.estimated && <span>~ {lang === "hi" ? "अनुमानित" : "estimated"}</span>}
          </div>
        </div>
      );
    }
    case "plan": {
      const c = card as unknown as { items: PlanItem[]; current: string | null; dish: { hi: string; en: string; emoji: string }; total: number; roti_count: number | null };
      return (
        <div className={shell}>
          <div className="mb-3 flex items-center justify-between">
            <span className="tc">
              {c.dish.emoji} {lang === "hi" ? c.dish.hi : c.dish.en} · {c.total} {lang === "hi" ? "बच्चे" : "children"}
            </span>
            {c.roti_count ? <span className="chip bg-peach">~{c.roti_count} {lang === "hi" ? "रोटियां" : "rotis"}</span> : null}
          </div>
          <PlanList items={c.items} current={c.current} lang={lang} dark={dark} />
        </div>
      );
    }
    case "steps": {
      const c = card as unknown as { steps: string[]; current: number };
      return (
        <div className={shell}>
          <div className="tc mb-3">{lang === "hi" ? "बनाने के स्टेप" : "Cooking steps"}</div>
          <ol className="space-y-2">
            {c.steps.map((s, i) => (
              <li key={i} className={`flex gap-3 rounded-2xl px-3 py-2 transition ${i === c.current ? "bg-amber/25" : i < c.current ? "opacity-45" : "opacity-80"}`}>
                <span className="mono mt-0.5 text-xs">{String(i + 1).padStart(2, "0")}</span>
                <span className={lang === "hi" ? "hindi" : ""}>{s}</span>
              </li>
            ))}
          </ol>
        </div>
      );
    }
    case "alert":
      return (
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: [0.9, 1.03, 1], opacity: 1 }}
          transition={{ duration: 0.7, ease: EASE }}
          className="flex items-center gap-4 rounded-3xl bg-coral p-5 text-white shadow-[0_20px_60px_-20px_#ff6c4c]"
        >
          <SearchCheck className="h-10 w-10 shrink-0" />
          <div>
            <div className="display text-3xl">{lang === "hi" ? "जांच तक रोका" : "Held for inspection"}</div>
            <div className="text-sm opacity-90">
              {((card.danger as string[]) ?? []).map((d) => issueLabel(d, lang)).join(", ")} · {lang === "hi" ? "हेडमास्टर को सूचना · नमूना रखें · जांच के बाद बोलें" : "Head teacher informed · keep a sample · report after checking"}
            </div>
          </div>
        </motion.div>
      );
    case "saved":
      return (
        <div className={`${shell} flex items-center gap-3`}>
          <span className="grid h-10 w-10 place-items-center rounded-full bg-green text-white">
            <Check className="h-6 w-6" />
          </span>
          <div>
            <div className="font-semibold">{lang === "hi" ? "सेव हो गया" : "Saved"}</div>
            <div className="mono text-xs opacity-60">
              {card.what === "attendance" ? `${card.total} ${lang === "hi" ? "बच्चे · रसोई को मात्रा भेजी" : "children · quantities sent to kitchen"}` : `${card.item} → ${(card.balance_kg as number)?.toFixed?.(1)} kg`}
            </div>
          </div>
        </div>
      );
    case "receive":
      return (
        <div className={`${shell} flex items-center gap-3`}>
          <PackagePlus className="h-8 w-8 text-blue" />
          <div className="display text-2xl">+{card.kg as number} kg</div>
          <span className="tc">{lang === "hi" ? "स्टॉक आया — पुष्टि करें" : "Stock in — confirm"}</span>
        </div>
      );
    case "leftover":
      return (
        <div className={`${shell} flex items-center gap-3`}>
          <Soup className="h-8 w-8 text-amber" />
          <div className="display text-2xl">≈ {card.kg as number} kg</div>
          <span className="tc">{lang === "hi" ? "बचा खाना — पुष्टि करें" : "Leftover — confirm"}</span>
        </div>
      );
    case "eaten": {
      const c = card as unknown as { pct: number; nutrition: { eaten: Record<string, { kcal: number; protein: number }> | null; norms: Record<string, { kcal: number; protein: number }> } };
      const e = c.nutrition.eaten?.primary;
      const n = c.nutrition.norms.primary;
      return (
        <div className={shell}>
          <div className="flex items-end justify-between">
            <div>
              <div className="tc">{lang === "hi" ? "बच्चों ने खाया" : "Children ate"}</div>
              <CountUp value={c.pct} suffix="%" className="display text-6xl" />
            </div>
            <Utensils className="mb-3 h-8 w-8 opacity-40" />
          </div>
          {e && (
            <div className="mt-3 space-y-2">
              <Bar label={`${lang === "hi" ? "कैलोरी" : "kcal"} · ${lang === "hi" ? "प्राथमिक" : "primary"}`} value={e.kcal} max={n.kcal} />
              <Bar label={`${lang === "hi" ? "प्रोटीन (g)" : "protein (g)"}`} value={e.protein} max={n.protein} />
            </div>
          )}
        </div>
      );
    }
    case "tasting":
      return (
        <div className={`${shell} flex items-center gap-3`}>
          <ThumbsUp className={`h-8 w-8 ${card.status === "ok" ? "text-green" : "text-amber"}`} />
          <div className="font-semibold">
            {card.inspected ? (card.status === "ok" ? (lang === "hi" ? "जांच: ठीक पाया — परोसें" : "Inspection: found fine — serve") : (lang === "hi" ? "जांच: खाना बदला गया — घटना दर्ज" : "Inspection: food replaced — incident logged")) : card.status === "ok" ? (lang === "hi" ? "चखा: ठीक — परोसें" : "Tasted: OK — serve") : `${lang === "hi" ? "चखा" : "Tasted"}: ${((card.issues as string[]) ?? []).map((i) => issueLabel(i, lang)).join(", ")}`}
          </div>
        </div>
      );
    default:
      return null;
  }
}

export function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div>
      <div className="mono mb-1 flex justify-between text-[11px] opacity-70">
        <span>{label}</span>
        <span>
          {value} / {max}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-ink/10">
        <motion.div
          className="h-full rounded-full"
          style={{ background: pct >= 95 ? "#034f46" : pct >= 80 ? "#ffa946" : "#ff6c4c" }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 1.2, ease: EASE }}
        />
      </div>
    </div>
  );
}
