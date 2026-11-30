import { motion } from "motion/react";
import { Copy, ShieldAlert, ShieldCheck, Ticket } from "lucide-react";
import { useState } from "react";
import { AttendanceGrid } from "../components/Cards";
import { Timecode, Reveal, CountUp, EASE } from "../components/ui";
import { VoiceConsole } from "../components/VoiceConsole";
import { PHRASES } from "../lib/i18n";
import { useStore } from "../lib/store";

export default function Teacher() {
  const { lang, snap, go } = useStore();
  const hi = lang === "hi";
  const [copied, setCopied] = useState(false);

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-8 lg:grid-cols-[1.2fr_1fr]">
      <section data-focus="tconsole" className="card p-5 md:p-7">
        <Timecode t="00:12" label={hi ? "शिक्षक · कक्षा से" : "Teacher · from the classroom"} />
        <h1 className={`display mt-3 text-4xl md:text-5xl ${hi ? "hindi" : ""}`}>
          {hi ? (
            <>
              हाजिरी <em className="text-blue">बोलिए</em>, लिखिए मत
            </>
          ) : (
            <>
              <em className="text-blue">Speak</em> the headcount
            </>
          )}
        </h1>
        <p className={`mt-2 text-ink-2 ${hi ? "hindi text-lg" : ""}`}>
          {hi ? "हर कक्षा की संख्या बोलें। अन्नपूर्णा दोहराएगी — 'हाँ' बोलते ही रसोई को मात्रा पहुंच जाएगी।" : "Say each class count. Annapurna reads it back — say 'yes' and the kitchen gets exact quantities."}
        </p>
        <VoiceConsole role="teacher" phrases={PHRASES.teacher[lang]} accent="#0041ca" />
      </section>

      <aside className="space-y-4">
        <Reveal>
          <div data-focus="att" className="card p-5">
            <div className="flex items-center justify-between">
              <span className="tc">{hi ? "आज की हाजिरी" : "Today's attendance"}</span>
              {snap?.attendance.at ? (
                <span className="display text-3xl">
                  <CountUp value={snap.attendance.total} />
                  <span className="text-base opacity-50"> / {snap.school.enrolled_total}</span>
                </span>
              ) : (
                <span className="chip bg-amber/30">{hi ? "बाकी" : "pending"}</span>
              )}
            </div>
            <div className="mt-4">
              {snap?.attendance.at ? (
                <AttendanceGrid counts={snap.attendance.counts} lang={lang} />
              ) : (
                <p className={`text-ink-2 ${hi ? "hindi" : ""}`}>{hi ? "अभी कोई संख्या नहीं। माइक दबाकर बोलें।" : "No counts yet. Tap the mic and speak."}</p>
              )}
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.06}>
          <div
            className={`card flex items-center gap-4 p-5 ${snap?.tasting.status === "hold" ? "!border-coral !bg-coral/10" : snap?.tasting.status === "ok" ? "!bg-mint/60" : ""}`}
          >
            {snap?.tasting.status === "hold" ? <ShieldAlert className="h-9 w-9 text-coral" /> : <ShieldCheck className={`h-9 w-9 ${snap?.tasting.status === "ok" ? "text-green" : "opacity-40"}`} />}
            <div>
              <div className="tc">{hi ? "चखने का रजिस्टर" : "Tasting register"}</div>
              <div className={`text-lg font-semibold ${hi ? "hindi" : ""}`}>
                {snap?.tasting.status === "ok" && (hi ? "चखा — ठीक है" : "Tasted — OK")}
                {snap?.tasting.status === "issue" && `${hi ? "चखा — " : "Tasted — "}${snap.tasting.note}`}
                {snap?.tasting.status === "hold" && `${hi ? "जांच बाकी — " : "Inspection pending — "}${snap.tasting.note}`}
                {snap?.tasting.status === "replaced" && `${hi ? "जांच पूरी — " : "Inspected — "}${snap.tasting.note}`}
                {snap?.tasting.status === "pending" && (hi ? "परोसने से पहले 2-3 बड़े चखें (एक शिक्षक)" : "2–3 adults (one teacher) taste before serving")}
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.12}>
          <motion.div
            className="ticket relative overflow-hidden rounded-3xl bg-ink p-6 text-paper"
            initial={false}
            animate={{ rotate: snap?.report_sms ? -1 : 0 }}
            transition={{ duration: 0.8, ease: EASE }}
          >
            <div className="flex items-center justify-between">
              <span className="tc !text-paper/60">
                <Ticket className="mr-1 inline h-3.5 w-3.5" />
                {hi ? "दैनिक रिपोर्ट (SMS)" : "Daily report (SMS)"}
              </span>
              <span className="mono text-xs text-amber">ADMIT · PM POSHAN</span>
            </div>
            <div className="my-4 border-t border-dashed border-paper/20" />
            <div className="mono break-all text-sm leading-relaxed">{snap?.report_sms ?? (hi ? "हाजिरी के बाद अपने आप बनेगी…" : "Generated automatically after attendance…")}</div>
            {snap?.report_sms && (
              <button
                className="chip mt-4 bg-paper/10 hover:bg-paper/20"
                onClick={() => {
                  navigator.clipboard?.writeText(snap.report_sms ?? "").then(() => setCopied(true));
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                <Copy size={13} /> {copied ? (hi ? "कॉपी हुआ" : "Copied") : hi ? "कॉपी करें" : "Copy"}
              </button>
            )}
          </motion.div>
        </Reveal>

        {snap?.attendance.at && (
          <Reveal delay={0.18}>
            <button onClick={() => go("kitchen")} className="btn btn-ghost w-full justify-center">
              {hi ? "रसोई में मात्रा देखें →" : "See quantities in the kitchen →"}
            </button>
          </Reveal>
        )}
      </aside>
    </div>
  );
}
