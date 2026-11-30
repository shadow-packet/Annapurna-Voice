import { animate, motion, useInView, useMotionValue, useTransform } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";

export const EASE = [0.16, 1, 0.3, 1] as const;

/** Fade-up reveal with stagger delay, like the hackathon page. */
export function Reveal({ children, delay = 0, className = "", y = 18 }: { children: ReactNode; delay?: number; className?: string; y?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  return (
    <motion.div
      ref={ref}
      className={className}
      initial={{ opacity: 0, y }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.9, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/** Number that counts up when it changes. */
export function CountUp({ value, decimals = 0, suffix = "", className = "" }: { value: number; decimals?: number; suffix?: string; className?: string }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => Number(v.toFixed(decimals)).toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix);
  useEffect(() => {
    const c = animate(mv, value, { duration: 1.1, ease: EASE });
    return () => c.stop();
  }, [value, mv]);
  return <motion.span className={className}>{text}</motion.span>;
}

/** Mono timecode label — "00:12 · हाजिरी". */
export function Timecode({ t, label, className = "" }: { t: string; label: string; className?: string }) {
  return (
    <div className={`tc flex items-center gap-2 ${className}`}>
      <span className="rounded-full border border-current/20 px-2 py-0.5">{t}</span>
      <span>{label}</span>
    </div>
  );
}

export function Marquee({ items, className = "" }: { items: string[]; className?: string }) {
  const row = [...items, ...items];
  return (
    <div className={`overflow-hidden border-y border-ink/10 py-3 ${className}`}>
      <div className="marquee">
        {row.map((t, i) => (
          <span key={i} className="mono mx-6 flex shrink-0 items-center gap-6 text-sm uppercase tracking-[0.14em]">
            {t}
            <span className="text-amber">✺</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function ScoreRing({ value, size = 180, stroke = 14, label, dark = false }: { value: number; size?: number; stroke?: number; label?: string; dark?: boolean }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = value >= 75 ? "#034f46" : value >= 50 ? "#ffa946" : "#ff6c4c";
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={dark ? "rgba(255,255,255,.1)" : "#e2e0d8"} strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.max(0, Math.min(100, value)) / 100) }}
          transition={{ duration: 1.4, ease: EASE }}
        />
      </svg>
      <div className="absolute text-center">
        <CountUp value={value} className="display block text-5xl" />
        {label && <div className="tc mt-1">{label}</div>}
      </div>
    </div>
  );
}

export function Check({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      <path className="ok-draw" d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function Wave({ bars = 5, className = "" }: { bars?: number; className?: string }) {
  return (
    <span className={`wv inline-flex items-center ${className}`} aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <span key={i} style={{ height: 14 + ((i * 7) % 12), animationDelay: `${i * 0.12}s` }} />
      ))}
    </span>
  );
}

export function Dots() {
  return (
    <span className="tdots inline-flex" aria-label="…">
      <i />
      <i />
      <i />
    </span>
  );
}
