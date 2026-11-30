import { AnimatePresence, motion } from "motion/react";
import { Mic, Square, Volume2 } from "lucide-react";
import { Dots, EASE, Wave } from "./ui";

export type OrbState = "idle" | "listening" | "processing" | "speaking";

interface Props {
  state: OrbState;
  level: number;
  onClick: () => void;
  size?: number;
  accent?: string;
  dark?: boolean;
  label?: string;
}

/** The big voice button. Rings breathe with the live mic level. */
export function MicOrb({ state, level, onClick, size = 132, accent = "#0041ca", dark = false, label }: Props) {
  const active = state === "listening";
  const base = dark ? "#f6f5ef" : "#1a1a1a";
  const fg = dark ? "#121210" : "#f1f0ec";
  return (
    <div className="flex flex-col items-center gap-4 select-none">
      <div className="relative grid place-items-center" style={{ width: size * 1.9, height: size * 1.9 }}>
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="absolute rounded-full"
            style={{ width: size, height: size, border: `1.5px solid ${active ? accent : dark ? "rgba(255,255,255,.18)" : "rgba(26,26,26,.12)"}` }}
            animate={
              active
                ? { scale: 1 + (i + 1) * 0.16 + level * (0.5 + i * 0.25), opacity: 0.85 - i * 0.22 }
                : state === "speaking"
                  ? { scale: [1.05 + i * 0.12, 1.18 + i * 0.14, 1.05 + i * 0.12], opacity: 0.6 - i * 0.15 }
                  : { scale: 1 + (i + 1) * 0.1, opacity: 0.5 - i * 0.14 }
            }
            transition={
              state === "speaking"
                ? { duration: 1.6, repeat: Infinity, ease: "easeInOut", delay: i * 0.15 }
                : { duration: active ? 0.18 : 0.9, ease: EASE }
            }
          />
        ))}
        {active && (
          <motion.span
            className="absolute rounded-full blur-2xl"
            style={{ width: size, height: size, background: accent }}
            animate={{ opacity: 0.18 + level * 0.5, scale: 1 + level * 0.6 }}
            transition={{ duration: 0.15 }}
          />
        )}
        <motion.button
          type="button"
          onClick={onClick}
          aria-label={label ?? "microphone"}
          className="relative z-10 grid place-items-center rounded-full shadow-[0_18px_50px_-18px_rgba(0,0,0,.55)] outline-none focus-visible:ring-4 focus-visible:ring-amber"
          style={{ width: size, height: size, background: active ? accent : base, color: active ? "#fff" : fg }}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          animate={{ scale: active ? 1 + level * 0.08 : 1 }}
          transition={{ duration: 0.4, ease: EASE }}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={state}
              initial={{ opacity: 0, scale: 0.6, rotate: -20 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ duration: 0.35, ease: EASE }}
              className="grid place-items-center"
            >
              {state === "idle" && <Mic size={size * 0.34} strokeWidth={2} />}
              {state === "listening" && (
                <span className="flex flex-col items-center gap-1">
                  <Wave bars={5} />
                  <Square size={size * 0.12} fill="currentColor" />
                </span>
              )}
              {state === "processing" && <Dots />}
              {state === "speaking" && <Volume2 size={size * 0.3} strokeWidth={2} />}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </div>
    </div>
  );
}
