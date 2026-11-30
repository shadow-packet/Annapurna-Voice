export type Lang = "hi" | "en";
export type Role = "teacher" | "cook" | "parent" | "officer";

export interface PlanItem {
  key: string;
  hi: string;
  en: string;
  kg: number;
  say_hi: string;
  say_en: string;
  issued_kg: number;
  issued: boolean;
}

export interface Alert {
  kind: string;
  severity: "critical" | "warning" | "info";
  hi: string;
  en: string;
  id: string;
  action_hi: string;
  action_en: string;
  owner: string;
  done: boolean;
  meta: Record<string, unknown>;
}

export interface RoutineStep {
  key: string;
  hi: string;
  en: string;
  expected: string;
  at: string | null;
  status: "done" | "late" | "pending";
  detail: string | null;
}

export interface CallTarget {
  id: string;
  grade: number;
  phone: string;
  consented: boolean;
  language: string;
}

export interface Score {
  total: number;
  consumption: number;
  nutrition: number;
  parents: number;
  process: number;
  capped: boolean;
  pending: string[];
}

export interface Snapshot {
  date: string;
  school: { name: string; udise: string; block: string; district: string; state: string; enrolled: Record<string, number>; enrolled_total: number };
  dish: { key: string; hi: string; en: string; emoji: string; components: { key: string; hi: string; en: string }[] };
  attendance: { counts: Record<string, number>; primary: number; upper: number; total: number; at: string | null };
  plan: PlanItem[];
  roti_count: number | null;
  tasting: { status: "pending" | "ok" | "issue" | "hold" | "replaced"; note: string; at: string | null };
  leftovers: Record<string, number>;
  eaten: number | null;
  nutrition: {
    planned: Record<"primary" | "upper", { kcal: number; protein: number }>;
    eaten: Record<"primary" | "upper", { kcal: number; protein: number }> | null;
    norms: Record<"primary" | "upper", { kcal: number; protein: number }>;
    supplied: Record<"primary" | "upper", { kcal: number; protein: number }> | null;
  };
  feedback: { calls: number; positive: number; neutral: number; negative: number; hungry: number; urgent: number; issues: Record<string, number>; dishes: Record<string, number> };
  score: Score;
  alerts: Alert[];
  tip: { issue: string; count: number; calls: number; hi: string; en: string } | null;
  report_sms: string | null;
  loop: Record<"attendance" | "quantities" | "issue" | "tasting" | "leftovers" | "parents" | "score", boolean>;
  stock: { key: string; hi: string; en: string; balance_kg: number }[];
  routine: RoutineStep[];
}

export interface Card {
  type: string;
  [k: string]: unknown;
}

export interface Turn {
  reply: string;
  intent: string;
  parsed: Record<string, unknown>;
  card: Card | null;
  pending: string | null;
  done: boolean;
  source: "rules" | "ai" | string;
  severity: string | null;
}

export interface HistoryRow {
  date: string;
  dish: string;
  children: number;
  eaten: number | null;
  score: number;
  calls: number;
  positive: number;
  hungry: number;
  tasting: string;
  alerts: number;
}

export interface Registers {
  attendance: { date: string; dish: string; counts: Record<string, number>; total: number }[];
  tasting: { date: string; status: string; note: string; at: string | null }[];
  stock: { date: string; ts: string; key: string; hi: string; en: string; kind: string; qty_kg: number; planned_kg: number | null; said: string }[];
  feedback: { date: string; ts: string; dish: string | null; sentiment: number; issues: string[]; hungry: boolean | null; urgent: boolean; said: string; source: string }[];
  voice: { ts: string; role: string; said: string; intent: string; reply: string; source: string }[];
}

export interface Providers {
  ai: { groq: boolean; model: string | null };
  stt: { browser: boolean; groq: boolean; wispr: boolean; groq_model: string };
  tts: { browser: boolean; sarvam?: boolean };
}

export interface BlockSchool {
  hi: string;
  en: string;
  you: boolean;
  simulated: boolean;
  enrolled: number;
  children: number;
  reported: boolean;
  eaten: number | null;
  score: number;
  calls: number;
  critical: number;
  warnings: number;
  tasting: string;
  in_progress: boolean;
}

export interface Block {
  date: string;
  block: string;
  totals: { schools: number; reported: number; children: number; enrolled: number; avg_score: number; avg_eaten: number | null; critical: number; warnings: number };
  schools: BlockSchool[];
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, init);
  if (!r.ok) {
    let detail = r.statusText;
    try {
      detail = (await r.json()).detail ?? detail;
    } catch {
      /* not json */
    }
    throw new Error(detail);
  }
  return r.json() as Promise<T>;
}

const post = <T,>(path: string, body?: unknown) =>
  req<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });

export const api = {
  today: () => req<Snapshot>("/api/today"),
  block: () => req<Block>("/api/block"),
  callsPlan: (n = 5) => req<CallTarget[]>(`/api/calls/plan?n=${n}`),
  actionDone: (id: string) => post<Snapshot>("/api/actions/done", { id }),
  exportUrl: (name: string) => `/api/export/${name}.csv`,
  history: (days = 30) => req<HistoryRow[]>(`/api/history?days=${days}`),
  registers: () => req<Registers>("/api/registers"),
  providers: () => req<Providers>("/api/providers"),
  converse: (session_id: string, role: Role, text: string, lang: Lang) => post<Turn>("/api/converse", { session_id, role, text, lang }),
  startCall: (session_id: string, lang: Lang) => post<Turn>("/api/call/start", { session_id, lang }),
  ask: (question: string, lang: Lang) => post<{ answer: string | null; error: string | null; tools: string[] }>("/api/ask", { question, lang }),
  parse: (text: string, role: Role) => post<Record<string, unknown>>("/api/parse", { text, role }),
  briefing: (lang: Lang) => req<{ text: string; source: string }>(`/api/briefing?lang=${lang}`),
  reset: () => post<Snapshot>("/api/demo/reset"),
  demoFlags: (ai_call_reply: boolean) => post<Record<string, boolean>>("/api/demo/flags", { ai_call_reply }),
  backdate: () => post<Record<string, unknown>>("/api/demo/backdate"),
  simulateCalls: (n = 6) => post<Snapshot>(`/api/demo/simulate-calls?n=${n}`),
  stt: async (blob: Blob, provider: string, lang: Lang) => {
    const fd = new FormData();
    fd.append("audio", blob, "speech.wav");
    fd.append("provider", provider);
    fd.append("lang", lang);
    return req<{ text: string; provider: string }>("/api/stt", { method: "POST", body: fd });
  },
};

export function sessionId(role: string): string {
  const k = `av-session-${role}`;
  try {
    const v = sessionStorage.getItem(k);
    if (v) return v;
    const id = `${role}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(k, id);
    return id;
  } catch {
    return `${role}-${Math.random().toString(36).slice(2, 10)}`;
  }
}
