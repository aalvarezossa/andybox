import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, FileText, RotateCcw, UserRound, AlertTriangle, HelpCircle, Plus, Moon, Sun, Ghost, ThumbsUp, ThumbsDown, Pencil, LogOut, X, MessageSquare, Menu, ShieldAlert, Info } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import logoAsset from "@/assets/andybox-logo.png.asset.json";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useKeyboardViewport } from "@/hooks/use-keyboard-viewport";
import { preguntar } from "@/lib/chat-client";
import { ocultarDatos } from "@/lib/privacidad";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AndyBox — Asistente con IA" },
      { name: "description", content: "AndyBox busca en internet y responde tus preguntas indicando sus fuentes." },
      { property: "og:title", content: "AndyBox — Asistente con IA" },
      { property: "og:description", content: "Pregunta y recibe respuestas cortas con las fuentes que las respaldan." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Chat,
});

// Número de WhatsApp de ejemplo: reemplazar por el real.
const WHATSAPP_URL = "https://wa.me/573000000000?text=" + encodeURIComponent("Hola, necesito ayuda con una consulta de AndyBox");

type Source = { title: string; url: string };
// `source` y `bullets` solo existen en conversaciones guardadas antes de conectar la IA.
type Answer = { kind: "answer"; text: string; bullets?: string[]; source?: Source; sources?: Source[]; aviso?: string; altoImpacto?: boolean };
type BotData = Answer | { kind: "unknown"; altoImpacto?: boolean } | { kind: "error"; retry: string; message?: string };
type Msg =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "bot"; data: BotData; rating?: "up" | "down" | undefined };
type Conv = { id: string; title: string; msgs: Msg[] };

const SUGGESTIONS = ["¿Qué noticias hay hoy sobre inteligencia artificial?", "¿Cuándo es el próximo festivo en Colombia?", "¿Cómo está el clima en Bogotá?", "¿Qué es el aprendizaje automático?"];

// Últimos turnos con respuesta, para que la IA entienda preguntas de seguimiento.
const toHistory = (msgs: Msg[]) =>
  msgs
    .flatMap((m): { role: "user" | "assistant"; text: string }[] =>
      m.role === "user"
        ? [{ role: "user" as const, text: m.text }]
        : m.data.kind === "answer"
          ? [{ role: "assistant" as const, text: [m.data.text, ...(m.data.bullets ?? [])].join("\n").slice(0, 4000) }]
          : [],
    )
    .slice(-10);

let uid = 0;
const nid = () => `m${Date.now()}-${++uid}`;

function bold(t: string) {
  return t.split(/\*\*(.+?)\*\*/g).map((p, i) => (i % 2 ? <strong key={i} className="font-semibold">{p}</strong> : p));
}

function Chat() {
  const [convs, setConvs] = useState<Conv[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [temp, setTemp] = useState(false);
  const [tempMsgs, setTempMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  // Texto de la respuesta que se está escribiendo en este momento.
  const [partial, setPartial] = useState("");
  const [dark, setDark] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const hydrated = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  // Área visible real: en móvil se encoge cuando el teclado está abierto.
  const kb = useKeyboardViewport();
  const kbOpen = kb?.open ?? false;

  const msgs = temp ? tempMsgs : convs.find((c) => c.id === activeId)?.msgs ?? [];
  // Con llaves: algunos navegadores móviles devuelven una promesa al desplazar y el efecto no debe devolverla.
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: partial ? "auto" : "smooth", block: "end" });
  }, [msgs, loading, partial, kb?.height]);
  // El cuadro de texto crece con lo que se escribe.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [input]);

  useEffect(() => {
    setDark(localStorage.getItem("rf-theme") === "dark");
    const saved = localStorage.getItem("rf-convs");
    if (saved) {
      try { setConvs(JSON.parse(saved) as Conv[]); } catch { /* ignore */ }
    }
    hydrated.current = true;
  }, []);
  useEffect(() => {
    if (!hydrated.current) return;
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("rf-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    if (!hydrated.current) return;
    localStorage.setItem("rf-convs", JSON.stringify(convs));
  }, [convs]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setUser(s?.user ?? null); if (s) setLoginOpen(false); });
    return () => data.subscription.unsubscribe();
  }, []);

  // Aplica cambios a la conversación destino (temporal o guardada)
  const apply = (target: string, fn: (m: Msg[]) => Msg[]) => {
    if (target === "temp") setTempMsgs(fn);
    else setConvs((cs) => cs.map((c) => (c.id === target ? { ...c, msgs: fn(c.msgs) } : c)));
  };

  const respond = async (target: string, q: string, prior: Msg[]) => {
    setLoading(true);
    setPartial("");
    let data: BotData;
    try {
      const r = await preguntar({ question: q, history: toHistory(prior) }, setPartial);
      data = r.kind === "error" ? { kind: "error", retry: q, message: r.message } : r;
    } catch {
      data = { kind: "error", retry: q };
    }
    apply(target, (m) => [...m, { id: nid(), role: "bot", data }]);
    setPartial("");
    setLoading(false);
  };

  const send = (q: string) => {
    // Los datos personales se ocultan antes de guardar o enviar la pregunta.
    const t = ocultarDatos(q.trim());
    if (!t || loading) return;
    const prior = msgs;
    let target = temp ? "temp" : activeId;
    if (!target) {
      target = nid();
      const id = target;
      setConvs((cs) => [{ id, title: t.length > 32 ? t.slice(0, 32) + "…" : t, msgs: [] }, ...cs]);
      setActiveId(id);
    }
    const tg = target;
    apply(tg, (m) => [...m, { id: nid(), role: "user", text: t }]);
    setInput("");
    respond(tg, t, prior);
  };

  const cur = () => (temp ? "temp" : activeId!);
  const retry = (q: string) => { const tg = cur(); apply(tg, (m) => m.slice(0, -1)); respond(tg, q, msgs.slice(0, -2)); };
  const rate = (id: string, r: "up" | "down") =>
    apply(cur(), (m) => m.map((x) => (x.id === id && x.role === "bot" ? { ...x, rating: x.rating === r ? undefined : r } : x)));
  const edit = (id: string, text: string) => {
    if (loading) return;
    const tg = cur();
    const t = ocultarDatos(text);
    apply(tg, (m) => { const i = m.findIndex((x) => x.id === id); return [...m.slice(0, i), { id, role: "user", text: t }]; });
    respond(tg, t, msgs.slice(0, msgs.findIndex((x) => x.id === id)));
  };

  const newChat = () => { setTemp(false); setActiveId(null); };
  const toggleTemp = () => { setTemp((v) => !v); setTempMsgs([]); setActiveId(null); };

  const signInGoogle = async () => {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (r.error) alert("No se pudo iniciar sesión con Google. Inténtalo de nuevo.");
  };

  const name = (user?.user_metadata?.["full_name"] as string) || user?.email || "";
  const avatar = user?.user_metadata?.["avatar_url"] as string | undefined;

  const sidebarContent = (
    <>
      <div className="flex items-center justify-between px-2 py-1">
        <div className="flex items-center gap-2">
          <Logo className="h-8 w-8 shrink-0" />
          <span className="font-display text-xl font-semibold">AndyBox</span>
        </div>
        {menuOpen && <button onClick={() => setMenuOpen(false)} aria-label="Cerrar menú" className="rounded-lg p-1 hover:bg-secondary md:hidden"><X className="h-4 w-4" /></button>}
      </div>
      <button onClick={newChat} className="mt-6 flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm hover:bg-secondary">
        <Plus className="h-4 w-4" /> Nueva conversación
      </button>
      <p className="mt-6 px-2 text-xs uppercase tracking-wide text-muted-foreground">Recientes</p>
      <ul className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto text-sm">
        {convs.filter((c) => c.msgs.length).map((c) => (
          <li key={c.id}>
            <button onClick={() => { setTemp(false); setActiveId(c.id); setMenuOpen(false); }}
              className={`flex w-full items-center gap-2 truncate rounded-lg px-2 py-1.5 text-left hover:bg-secondary ${!temp && c.id === activeId ? "bg-secondary text-foreground" : "text-muted-foreground"}`}>
              <MessageSquare className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{c.title}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 shrink-0 space-y-3">
        <div className="rounded-xl bg-secondary p-3 text-xs text-secondary-foreground">
          <Bot className="mb-1 h-4 w-4" /> Estás hablando con una <strong>IA</strong>. Puede equivocarse: verifica la fuente.
        </div>
        {user ? (
          <div className="flex items-center gap-2 rounded-xl px-2 py-1.5">
            {avatar ? <img src={avatar} alt="" className="h-8 w-8 rounded-full" /> : <div className="grid h-8 w-8 place-items-center rounded-full bg-accent text-accent-foreground"><UserRound className="h-4 w-4" /></div>}
            <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
            <button onClick={() => supabase.auth.signOut()} aria-label="Cerrar sesión" className="rounded-lg p-1.5 hover:bg-secondary"><LogOut className="h-4 w-4" /></button>
          </div>
        ) : (
          <button onClick={() => { setMenuOpen(false); setLoginOpen(true); }} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">
            <UserRound className="h-4 w-4" /> Iniciar sesión
          </button>
        )}
      </div>
    </>
  );

  return (
    <div className="fixed inset-x-0 top-0 flex h-dvh overflow-hidden bg-background text-foreground" style={kb ? { height: kb.height, top: kb.top } : undefined}>
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-sidebar p-4 md:flex">{sidebarContent}</aside>
      {menuOpen && (
        <div className="fixed inset-0 z-40 flex bg-foreground/40 md:hidden" onClick={() => setMenuOpen(false)}>
          <aside className="flex w-72 max-w-[85vw] flex-col border-r border-border bg-sidebar p-4" onClick={(e) => e.stopPropagation()}>{sidebarContent}</aside>
        </div>
      )}

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border px-3 py-2.5 sm:px-4 sm:py-3 md:flex md:justify-between">
          <div className="flex min-w-0 items-center gap-2 md:hidden">
            <button onClick={() => setMenuOpen(true)} aria-label="Abrir historial" className="shrink-0 rounded-lg p-1.5 hover:bg-muted"><Menu className="h-5 w-5" /></button>
            <Logo className="h-7 w-7 shrink-0" /><span className="truncate font-display font-semibold">AndyBox</span>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground md:inline-flex">
            <Bot className="h-3.5 w-3.5" /> Asistente con IA
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <button onClick={toggleTemp} aria-pressed={temp} aria-label="Chat temporal" title="Chat temporal"
              className={`inline-flex items-center gap-1.5 rounded-full border p-1.5 text-xs sm:px-3 sm:py-1 ${temp ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"}`}>
              <Ghost className="h-4 w-4 sm:h-3.5 sm:w-3.5" /><span className="hidden sm:inline">Chat temporal</span>
            </button>
            <button onClick={() => setDark((d) => !d)} aria-label={dark ? "Activar modo claro" : "Activar modo oscuro"} className="rounded-full border border-border p-1.5 hover:bg-muted">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {!user && <button onClick={() => setLoginOpen(true)} className="rounded-full border border-border px-3 py-1 text-xs hover:bg-muted md:hidden">Entrar</button>}
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {msgs.length === 0 && !loading ? (
            temp ? (
              <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center px-4 py-8 text-center">
                <div className={`mb-4 rounded-full bg-secondary p-4 shadow-soft ${kbOpen ? "hidden" : ""}`}><Ghost className="h-8 w-8 text-primary" /></div>
                <h1 className="text-balance font-display text-2xl font-semibold sm:text-3xl">Chat temporal</h1>
                <p className="mt-2 text-sm text-muted-foreground">Esta conversación no se guardará en tu historial y se borrará al salir de este modo.</p>
              </div>
            ) : (
              <div className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center px-4 py-8 text-center">
                <div className={`mb-4 rounded-full bg-secondary p-4 shadow-soft ${kbOpen ? "hidden" : ""}`}><Logo className="h-12 w-12" /></div>
                <h1 className="text-balance font-display text-2xl font-semibold sm:text-3xl">{user ? `¿En qué te ayudo hoy, ${name.split(" ")[0]}?` : "¿En qué te ayudo hoy?"}</h1>
                <p className="mt-2 text-sm text-muted-foreground">Soy AndyBox, un asistente de IA. Busco en internet y te cuento de dónde salió cada respuesta.</p>
                <div className="mt-6 grid w-full gap-2.5 sm:mt-8 sm:grid-cols-2 sm:gap-3">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="rounded-2xl border border-border bg-card p-3.5 text-left text-sm transition sm:p-4 hover:-translate-y-0.5 hover:bg-muted hover:shadow-soft">{s}</button>
                  ))}
                </div>
              </div>
            )
          ) : (
            <div className="mx-auto w-full max-w-3xl space-y-5 px-3 py-6 sm:space-y-6 sm:px-4 sm:py-8">
              {temp && <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><Ghost className="h-3.5 w-3.5" /> Chat temporal · no se guardará</p>}
              {msgs.map((m) => m.role === "user"
                ? <UserMsg key={m.id} text={m.text} disabled={loading} onEdit={(t) => edit(m.id, t)} />
                : <BotMsg key={m.id} data={m.data} rating={m.rating} onRate={(r) => rate(m.id, r)} onRetry={retry} onSuggest={() => document.getElementById("q")?.focus()} />)}
              {loading && partial && (
                <div className="flex gap-2 sm:gap-3">
                  <Avatar />
                  <div className="min-w-0 flex-1 break-words text-[15px] leading-relaxed" aria-busy="true">
                    <p className="mb-1 text-xs text-muted-foreground">AndyBox · IA</p>
                    <AnswerText text={partial} />
                    <span className="dot-pulse mt-2 block h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                  </div>
                </div>
              )}
              {loading && !partial && (
                <div className="flex gap-2 sm:gap-3" role="status" aria-live="polite">
                  <Avatar />
                  <div className="flex items-center gap-2 pt-1.5 text-sm text-muted-foreground">
                    Pensando
                    <span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="dot-pulse h-1.5 w-1.5 rounded-full bg-primary" style={{ animationDelay: `${i * 0.15}s` }} />)}</span>
                  </div>
                </div>
              )}
              <div ref={end} />
            </div>
          )}
        </div>

        <div className={`shrink-0 px-3 sm:px-4 sm:pb-4 ${kbOpen ? "pb-2" : "pb-[max(0.75rem,env(safe-area-inset-bottom))]"}`}>
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="mx-auto flex max-w-3xl items-end gap-2 rounded-3xl border border-border bg-card p-2 pl-4 shadow-soft focus-within:ring-2 focus-within:ring-ring">
            <label htmlFor="q" className="sr-only">Escribe tu pregunta</label>
            <textarea id="q" ref={box} rows={1} enterKeyHint="send" value={input} onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
              placeholder="Pregunta lo que quieras" className={`${kbOpen ? "max-h-24" : "max-h-40"} min-w-0 flex-1 resize-none bg-transparent py-2 text-base outline-none sm:text-sm placeholder:text-muted-foreground`} />
            <button type="submit" disabled={!input.trim() || loading} aria-label="Enviar" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"><ArrowUp className="h-4 w-4" /></button>
          </form>
          {!kbOpen && <p className="mt-2 text-balance text-center text-[11px] leading-snug text-muted-foreground sm:text-xs">AndyBox es una IA y puede cometer errores. Revisa siempre la fuente. Ocultamos correos, celulares y documentos.</p>}
        </div>
      </main>

      {loginOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/40 p-4" onClick={() => setLoginOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="login-title" className="relative w-full max-w-sm rounded-3xl border border-border bg-card p-6 text-center shadow-soft" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setLoginOpen(false)} aria-label="Cerrar" className="absolute right-3 top-3 rounded-full p-1.5 hover:bg-muted"><X className="h-4 w-4" /></button>
            <Logo className="mx-auto h-12 w-12" />
            <h2 id="login-title" className="mt-3 font-display text-2xl font-semibold">Inicia sesión</h2>
            <p className="mt-1 text-sm text-muted-foreground">Enlaza tu cuenta para conservar tus conversaciones.</p>
            <Button type="button" onClick={signInGoogle} className="mt-6 h-10 w-full gap-[10px] rounded-full border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] font-medium leading-5 text-[#1F1F1F] hover:bg-[#F2F2F2] dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3] dark:hover:bg-[#1E1F20]">
              <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
              Continuar con Google
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// Párrafos y listas ("- ") de la respuesta, con **negrita**.
function AnswerText({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const list = /^[-•*]\s+/.test(line);
    const last = blocks.at(-1);
    const clean = line.replace(/^[-•*]\s+/, "");
    if (last && last.list && list) last.lines.push(clean);
    else blocks.push({ list, lines: [clean] });
  }
  return (
    <div className="space-y-2">
      {blocks.map((b, i) => b.list
        ? <ul key={i} className="list-disc space-y-0.5 pl-5">{b.lines.map((l, j) => <li key={j}>{bold(l)}</li>)}</ul>
        : <p key={i}>{bold(b.lines[0] ?? "")}</p>)}
    </div>
  );
}

function Logo({ className }: { className: string }) {
  return <img src={logoAsset.url} alt="" width={256} height={256} className={`object-contain ${className}`} />;
}

function Avatar() {
  return <Logo className="h-7 w-7 shrink-0 sm:h-8 sm:w-8" />;
}

function UserMsg({ text, disabled, onEdit }: { text: string; disabled: boolean; onEdit: (t: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(text);
  if (editing)
    return (
      <div className="flex justify-end">
        <div className="w-full rounded-3xl border border-border bg-muted p-3 sm:max-w-[80%]">
          <label className="sr-only" htmlFor="edit-msg">Editar mensaje</label>
          <textarea id="edit-msg" autoFocus value={val} onChange={(e) => setVal(e.target.value)} rows={2} className="w-full resize-none bg-transparent text-base outline-none sm:text-sm" />
          <div className="mt-2 flex justify-end gap-2">
            <button onClick={() => { setVal(text); setEditing(false); }} className="rounded-full border border-border bg-card px-3 py-1.5 text-sm hover:bg-secondary">Cancelar</button>
            <button disabled={!val.trim()} onClick={() => { setEditing(false); onEdit(val.trim()); }} className="rounded-full bg-primary px-3 py-1.5 text-sm text-primary-foreground disabled:opacity-40">Enviar</button>
          </div>
        </div>
      </div>
    );
  return (
    <div className="group flex items-center justify-end gap-1">
      <button disabled={disabled} onClick={() => { setVal(text); setEditing(true); }} aria-label="Editar mensaje" className="shrink-0 rounded-full p-1.5 text-muted-foreground opacity-70 transition hover:bg-muted hover:opacity-100 focus:opacity-100 disabled:hidden md:opacity-0 md:group-hover:opacity-100"><Pencil className="h-3.5 w-3.5" /></button>
      <div className="min-w-0 max-w-[85%] whitespace-pre-wrap break-words rounded-3xl bg-primary px-4 py-2.5 text-primary-foreground sm:max-w-[80%]">{text}</div>
    </div>
  );
}

function BotMsg({ data, rating, onRate, onRetry, onSuggest }: { data: BotData; rating?: "up" | "down" | undefined; onRate: (r: "up" | "down") => void; onRetry: (q: string) => void; onSuggest: () => void }) {
  return (
    <div className="flex gap-2 sm:gap-3">
      <Avatar />
      <div className="min-w-0 flex-1 break-words text-[15px] leading-relaxed">
        <p className="mb-1 text-xs text-muted-foreground">AndyBox · IA</p>
        {data.kind !== "error" && data.altoImpacto && (
          <p className="mb-2 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <span><strong className="font-semibold">Tema de alto impacto.</strong> Esta respuesta es solo informativa: confírmala con un profesional antes de decidir.</span>
          </p>
        )}
        {data.kind === "answer" && (
          <>
            <AnswerText text={data.text} />
            {data.bullets && <ul className="mt-2 list-disc space-y-0.5 pl-5">{data.bullets.map((b) => <li key={b}>{b}</li>)}</ul>}
            <div className="mt-3 flex flex-wrap gap-2">
              {(data.sources ?? (data.source ? [data.source] : [])).map((src) => (
                <a key={src.url} href={src.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-2 rounded-xl border border-border bg-muted px-3 py-2 text-sm hover:bg-secondary">
                  <FileText className="h-4 w-4 shrink-0 text-primary" /><span className="truncate font-medium underline underline-offset-2">{src.title}</span>
                </a>
              ))}
            </div>
            {data.aviso && <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />{data.aviso}</p>}
          </>
        )}
        {data.kind === "unknown" && (
          <div className="rounded-2xl border border-border bg-muted p-4">
            <p className="flex items-center gap-2 font-medium"><HelpCircle className="h-4 w-4 text-primary" /> No encontré una respuesta confiable en internet.</p>
            <p className="mt-1 text-sm text-muted-foreground">Prefiero no inventar una respuesta. Prueba a reformular tu pregunta.</p>
            <button onClick={onSuggest} className="mt-3 rounded-full border border-border bg-card px-3 py-1.5 text-sm hover:bg-secondary">Reformular la pregunta</button>
          </div>
        )}
        {data.kind === "error" && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
            <p className="flex items-center gap-2 font-medium text-destructive"><AlertTriangle className="h-4 w-4" /> El servicio no respondió.</p>
            <p className="mt-1 text-sm text-muted-foreground">{data.message ?? "No es tu culpa: tuvimos un problema de conexión. Tu pregunta no se perdió."}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => onRetry(data.retry)} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-sm text-primary-foreground"><RotateCcw className="h-3.5 w-3.5" /> Reintentar</button>
              <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-sm hover:bg-secondary"><UserRound className="h-3.5 w-3.5" /> Hablar con una persona</a>
            </div>
          </div>
        )}
        {data.kind !== "error" && (
          <div className="mt-2 flex flex-wrap items-center gap-1 text-muted-foreground">
            <span className="mr-1 text-xs">¿Te fue útil?</span>
            <button onClick={() => onRate("up")} aria-label="Útil" aria-pressed={rating === "up"} className={`rounded-full p-1.5 hover:bg-muted ${rating === "up" ? "bg-secondary text-primary" : ""}`}><ThumbsUp className={`h-3.5 w-3.5 ${rating === "up" ? "fill-current" : ""}`} /></button>
            <button onClick={() => onRate("down")} aria-label="No útil" aria-pressed={rating === "down"} className={`rounded-full p-1.5 hover:bg-muted ${rating === "down" ? "bg-secondary text-destructive" : ""}`}><ThumbsDown className={`h-3.5 w-3.5 ${rating === "down" ? "fill-current" : ""}`} /></button>
            {rating && <span className="ml-1 text-xs">¡Gracias por tu opinión!</span>}
          </div>
        )}
      </div>
    </div>
  );
}
