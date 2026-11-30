// Shared state + events between the guided demo (DemoPlayer) and the live app components.
// The demo drives the *real* app: lines go through the real parser/backend via "av-say",
// and components report Annapurna's real replies back with "av-reply".
import type { Role, Turn } from "./api";

export const demo = {
  /** A guided demo is running: consoles don't auto-listen. */
  active: false,
  /** Consoles skip speaking replies (the demo plays the recorded voice instead). */
  mute: false,
};

export interface ReplyDetail {
  role: Role;
  turn: Turn;
}

/** Fired by VoiceConsole after a reply is shown (and spoken, unless muted). */
export const emitReply = (role: Role, turn: Turn) => window.dispatchEvent(new CustomEvent<ReplyDetail>("av-reply", { detail: { role, turn } }));

/** Ask a console to start listening to the microphone ("Your turn"). */
export const askMic = (role: Role) => window.dispatchEvent(new CustomEvent("av-mic", { detail: { role } }));

/** Speak a line into a console as if said aloud (word-by-word live transcript). */
export const sayLine = (role: Role, text: string, ms?: number) => window.dispatchEvent(new CustomEvent("av-say", { detail: { role, text, ms } }));

/** Wait for the next reply from a console with this role (rejects on abort / timeout). */
export function waitReply(role: Role, signal: AbortSignal, timeout = 30000): Promise<Turn> {
  return new Promise((resolve, reject) => {
    const done = () => {
      window.removeEventListener("av-reply", on);
      signal.removeEventListener("abort", onAbort);
      clearTimeout(t);
    };
    const on = (e: Event) => {
      const d = (e as CustomEvent<ReplyDetail>).detail;
      if (d.role !== role) return;
      done();
      resolve(d.turn);
    };
    const onAbort = () => {
      done();
      reject(new DOMException("aborted", "AbortError"));
    };
    const t = setTimeout(() => {
      done();
      reject(new Error("timeout"));
    }, timeout);
    window.addEventListener("av-reply", on);
    signal.addEventListener("abort", onAbort);
  });
}
