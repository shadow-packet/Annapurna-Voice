import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, type Lang, type Providers, type Snapshot } from "./api";
import { browserSttSupported, setServerVoice, type SttProvider } from "./speech";

export type Page = "home" | "teacher" | "kitchen" | "parent" | "dashboard" | "split";
export interface Toast {
  id: number;
  kind: "ok" | "critical" | "info";
  text: string;
}

interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Language of the spoken conversation (demo: Hindi), independent of the UI language. */
  voiceLang: Lang;
  setVoiceLang: (l: Lang | "auto") => void;
  provider: SttProvider;
  setProvider: (p: SttProvider) => void;
  providers: Providers | null;
  snap: Snapshot | null;
  refresh: () => Promise<void>;
  page: Page;
  go: (p: Page) => void;
  offline: boolean;
  lastSync: number;
  toasts: Toast[];
  notify: (text: string, kind?: Toast["kind"]) => void;
}

const C = createContext<Ctx | null>(null);

const read = (k: string, d: string) => {
  try {
    return localStorage.getItem(k) ?? d;
  } catch {
    return d;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* private mode */
  }
};

const pageFromHash = (): Page => {
  const h = window.location.hash.replace("#/", "").replace("#", "");
  return (["home", "teacher", "kitchen", "parent", "dashboard", "split"] as Page[]).includes(h as Page) ? (h as Page) : "home";
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (read("av-ui-lang", "en") === "hi" ? "hi" : "en"));
  const [voicePref, setVoicePref] = useState<string>(() => read("av-voice-lang", "auto"));
  const [provider, setProviderState] = useState<SttProvider>(() => read("av-stt", "") as SttProvider);
  const [providers, setProviders] = useState<Providers | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [page, setPage] = useState<Page>(pageFromHash);
  const [offline, setOffline] = useState(false);
  const [lastSync, setLastSync] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const notify = useCallback((text: string, kind: Toast["kind"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "critical" ? 7000 : 3200);
  }, []);

  const setLang = (l: Lang) => {
    setLangState(l);
    write("av-ui-lang", l);
    document.documentElement.lang = l;
  };
  const setVoiceLang = (l: Lang | "auto") => {
    setVoicePref(l);
    write("av-voice-lang", l);
  };
  const voiceLang: Lang = voicePref === "hi" || voicePref === "en" ? voicePref : lang;
  const setProvider = (p: SttProvider) => {
    setProviderState(p);
    write("av-stt", p);
  };

  const refresh = useCallback(async () => {
    try {
      setSnap(await api.today());
      setOffline(false);
      setLastSync(Date.now());
    } catch {
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api
      .providers()
      .then((p) => {
        setProviders(p);
        setServerVoice(!!p.tts.sarvam);
        // Auto-select the best available speech engine once.
        setProviderState((cur) => {
          if (cur === "groq" && p.stt.groq) return cur;
          if (cur === "wispr" && p.stt.wispr) return cur;
          if (cur === "browser" && browserSttSupported) return cur;
          return p.stt.groq ? "groq" : browserSttSupported ? "browser" : p.stt.wispr ? "wispr" : "browser";
        });
      })
      .catch(() => setOffline(true));
    refresh();
    const id = setInterval(refresh, 4000);
    const onHash = () => setPage(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => {
      clearInterval(id);
      window.removeEventListener("hashchange", onHash);
    };
  }, [refresh]);

  const go = useCallback((p: Page) => {
    window.location.hash = `/${p}`;
    setPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const value = useMemo(
    () => ({ lang, setLang, voiceLang, setVoiceLang, provider: provider || "browser", setProvider, providers, snap, refresh, page, go, offline, lastSync, toasts, notify }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, voiceLang, provider, providers, snap, refresh, page, go, offline, lastSync, toasts, notify],
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useStore() {
  const v = useContext(C);
  if (!v) throw new Error("StoreProvider missing");
  return v;
}
