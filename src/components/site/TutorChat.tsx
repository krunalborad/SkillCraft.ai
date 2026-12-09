import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Briefcase,
  Bug,
  CalendarDays,
  Check,
  Copy,
  History,
  Lightbulb,
  ListChecks,
  Loader2,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  User,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type Msg = { id?: string; role: "user" | "assistant"; content: string };
type Conversation = { id: string; title: string; updated_at: string };
type ModeId = "general" | "explain" | "debug" | "plan" | "interview" | "quiz";

const MAX_INPUT = 4000;

const MODES: {
  id: ModeId;
  label: string;
  icon: LucideIcon;
  placeholder: string;
  starters: string[];
}[] = [
  {
    id: "general",
    label: "Ask anything",
    icon: Sparkles,
    placeholder: "Ask anything — concepts, code, careers...",
    starters: [
      "Explain recursion like I'm 12",
      "What's the difference between BFS and DFS?",
      "Why does my React useEffect run twice?",
      "How do I prepare for a system design interview?",
    ],
  },
  {
    id: "explain",
    label: "Explain",
    icon: Lightbulb,
    placeholder: "What concept should I explain?",
    starters: [
      "Explain recursion like I'm 12",
      "How does the JavaScript event loop work?",
      "What is Big-O notation, really?",
    ],
  },
  {
    id: "debug",
    label: "Debug code",
    icon: Bug,
    placeholder: "Paste your code and the error message...",
    starters: [
      "Why does my React useEffect run twice?",
      "My async function returns a Promise instead of a value",
      "How do I trace 'undefined is not a function'?",
    ],
  },
  {
    id: "plan",
    label: "Study plan",
    icon: CalendarDays,
    placeholder: "What do you want to learn, and how much time do you have?",
    starters: [
      "Make me a 4-week plan to learn React",
      "Roadmap to become a backend developer in 6 months",
      "30-day DSA plan, 1 hour a day",
    ],
  },
  {
    id: "interview",
    label: "Interview prep",
    icon: Briefcase,
    placeholder: "Tell me the role you're preparing for...",
    starters: [
      "Mock interview me for a frontend role",
      "Ask me system design questions",
      "Practice behavioral questions with feedback",
    ],
  },
  {
    id: "quiz",
    label: "Quiz me",
    icon: ListChecks,
    placeholder: "Which topic should I quiz you on?",
    starters: [
      "Quiz me on JavaScript fundamentals",
      "Test me on data structures",
      "Quiz me on SQL joins",
    ],
  },
];

const FOLLOW_UPS: { label: string; text: string; mode?: ModeId }[] = [
  { label: "Explain simpler", text: "Can you explain that in simpler terms?" },
  { label: "Show an example", text: "Can you show me a concrete example?" },
  { label: "Go deeper", text: "Go deeper into the technical details." },
  { label: "Quiz me on this", text: "Quiz me on this topic with one question.", mode: "quiz" },
];

// The new tutor_* tables are not in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/* ---------- small UI pieces ---------- */

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy to clipboard.");
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-primary transition-colors"
    >
      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : label}
    </button>
  );
}

function CodeBlock({ language, code }: { language?: string; code: string }) {
  return (
    <div className="my-3 overflow-hidden rounded-xl border border-border/60 bg-background/70">
      <div className="flex items-center justify-between border-b border-border/60 px-3 py-1.5">
        <span className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
          {language ?? "code"}
        </span>
        <CopyButton text={code} />
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
}

const mdComponents: Components = {
  code({ className, children }) {
    const text = String(children).replace(/\n$/, "");
    const match = /language-(\w+)/.exec(className || "");
    const isBlock = !!match || text.includes("\n");
    if (!isBlock) {
      return (
        <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[0.85em]">{children}</code>
      );
    }
    return <CodeBlock language={match?.[1]} code={text} />;
  },
  pre({ children }) {
    return <>{children}</>;
  },
  p({ children }) {
    return <p className="mb-2 last:mb-0">{children}</p>;
  },
  ul({ children }) {
    return <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>;
  },
  ol({ children }) {
    return <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>;
  },
  h1({ children }) {
    return <h3 className="mb-2 mt-3 font-display text-base font-semibold">{children}</h3>;
  },
  h2({ children }) {
    return <h3 className="mb-2 mt-3 font-display text-base font-semibold">{children}</h3>;
  },
  h3({ children }) {
    return <h4 className="mb-1 mt-3 font-display text-sm font-semibold">{children}</h4>;
  },
  a({ children, href }) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">
        {children}
      </a>
    );
  },
  blockquote({ children }) {
    return (
      <blockquote className="my-2 border-l-2 border-primary/50 pl-3 text-muted-foreground">
        {children}
      </blockquote>
    );
  },
  table({ children }) {
    return (
      <div className="my-2 overflow-x-auto">
        <table className="border-collapse text-xs">{children}</table>
      </div>
    );
  },
  th({ children }) {
    return <th className="border border-border/60 px-2 py-1 text-left font-semibold">{children}</th>;
  },
  td({ children }) {
    return <td className="border border-border/60 px-2 py-1">{children}</td>;
  },
};

/* ---------- main component ---------- */

export function TutorChat({
  initialPrompt,
  initialMode,
}: {
  initialPrompt?: string;
  initialMode?: string;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<ModeId>("general");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const currentMode = MODES.find((m) => m.id === mode) ?? MODES[0];

  /* prefill from /tutor?q=...&mode=... */
  useEffect(() => {
    if (initialMode && MODES.some((m) => m.id === initialMode)) setMode(initialMode as ModeId);
    if (initialPrompt) setInput(initialPrompt.slice(0, MAX_INPUT));
  }, [initialMode, initialPrompt]);

  /* auto-scroll */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: loading ? "auto" : "smooth" });
  }, [messages, loading]);

  /* auto-grow textarea */
  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  }, [input]);

  /* ---------- saved history ---------- */

  const loadConversations = useCallback(async () => {
    const { data, error } = await db
      .from("tutor_conversations")
      .select("id,title,updated_at")
      .order("updated_at", { ascending: false })
      .limit(30);
    if (error) {
      console.error("Couldn't load chat history:", error.message);
      return;
    }
    setConversations(data ?? []);
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const createConversation = async (firstText: string): Promise<string | null> => {
    const { data, error } = await db
      .from("tutor_conversations")
      .insert({ title: firstText.slice(0, 60) })
      .select("id")
      .single();
    if (error) {
      console.error("Couldn't create conversation:", error.message);
      return null;
    }
    return data.id as string;
  };

  const saveMessage = async (
    conversationId: string,
    role: "user" | "assistant",
    content: string,
  ): Promise<string | undefined> => {
    const { data, error } = await db
      .from("tutor_messages")
      .insert({ conversation_id: conversationId, role, content })
      .select("id")
      .single();
    if (error) {
      console.error("Couldn't save message:", error.message);
      return undefined;
    }
    return data.id as string;
  };

  const openConversation = async (id: string) => {
    if (loading) return;
    const { data, error } = await db
      .from("tutor_messages")
      .select("id,role,content")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true });
    if (error) {
      toast.error("Couldn't load that chat.");
      return;
    }
    setMessages((data ?? []) as Msg[]);
    setActiveId(id);
    setSidebarOpen(false);
  };

  const newChat = () => {
    abortRef.current?.abort();
    setMessages([]);
    setActiveId(null);
    setInput("");
    setSidebarOpen(false);
  };

  const deleteConversation = async (id: string) => {
    const { error } = await db.from("tutor_conversations").delete().eq("id", id);
    if (error) {
      toast.error("Couldn't delete that chat.");
      return;
    }
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (id === activeId) newChat();
  };

  /* ---------- streaming ---------- */

  const run = async (history: Msg[], convId: string | null, useMode: ModeId) => {
    setLoading(true);
    setMessages([...history, { role: "assistant", content: "" }]);

    const controller = new AbortController();
    abortRef.current = controller;
    let acc = "";

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        toast.error("Please sign in to use the AI tutor.");
        setMessages(history);
        return;
      }

      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-tutor`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          messages: history.map(({ role, content }) => ({ role, content })),
          mode: useMode,
        }),
      });

      if (!resp.ok || !resp.body) {
        let msg = "Couldn't reach the AI tutor.";
        try {
          const j = await resp.json();
          if (j?.error) msg = j.error;
        } catch {
          /* ignore */
        }
        toast.error(msg);
        setMessages(history);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let done = false;

      while (!done) {
        const { done: d, value } = await reader.read();
        if (d) break;
        buffer += decoder.decode(value, { stream: true });

        let idx;
        while ((idx = buffer.indexOf("\n")) !== -1) {
          let line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line || line.startsWith(":")) continue;
          if (!line.startsWith("data: ")) continue;
          const json = line.slice(6).trim();
          if (json === "[DONE]") {
            done = true;
            break;
          }
          try {
            const parsed = JSON.parse(json);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) {
              acc += content;
              setMessages((prev) => {
                const copy = prev.slice();
                copy[copy.length - 1] = { role: "assistant", content: acc };
                return copy;
              });
            }
          } catch {
            buffer = line + "\n" + buffer;
            break;
          }
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        console.error(e);
        toast.error("Something went wrong with the AI tutor.");
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }

    // Save the reply (also when the student pressed Stop and we have partial text)
    if (acc.trim()) {
      if (convId) {
        const savedId = await saveMessage(convId, "assistant", acc);
        if (savedId) {
          setMessages((prev) => {
            const copy = prev.slice();
            const last = copy[copy.length - 1];
            if (last?.role === "assistant") copy[copy.length - 1] = { ...last, id: savedId };
            return copy;
          });
        }
        await db
          .from("tutor_conversations")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", convId);
        loadConversations();
      }
    } else {
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        return last?.role === "assistant" && !last.content ? prev.slice(0, -1) : prev;
      });
    }
  };

  const send = async (text: string, modeOverride?: ModeId) => {
    const clean = text.trim();
    if (!clean || loading) return;

    const useMode = modeOverride ?? mode;
    if (modeOverride) setMode(modeOverride);

    const history: Msg[] = [...messages, { role: "user", content: clean }];
    setInput("");
    setLoading(true);
    setMessages([...history, { role: "assistant", content: "" }]);

    let convId = activeId;
    if (!convId) {
      convId = await createConversation(clean);
      if (convId) setActiveId(convId);
    }
    if (convId) await saveMessage(convId, "user", clean);

    await run(history, convId, useMode);
  };

  const stop = () => abortRef.current?.abort();

  const regenerate = async () => {
    if (loading) return;
    const last = messages[messages.length - 1];
    if (last?.role !== "assistant") return;
    const history = messages.slice(0, -1);
    if (history.length === 0 || history[history.length - 1].role !== "user") return;
    if (last.id) await db.from("tutor_messages").delete().eq("id", last.id);
    await run(history, activeId, mode);
  };

  const lastMsg = messages[messages.length - 1];
  const showFollowUps = !loading && lastMsg?.role === "assistant" && !!lastMsg.content;

  /* ---------- render ---------- */

  return (
    <div
      className="relative flex overflow-hidden rounded-3xl border border-border/60 bg-gradient-card shadow-elegant"
      style={{ height: "min(78vh, 720px)" }}
    >
      {/* Sidebar: saved chats */}
      <aside
        className={`${
          sidebarOpen ? "flex" : "hidden"
        } absolute inset-y-0 left-0 z-20 w-64 flex-col border-r border-border/60 bg-card md:static md:flex`}
      >
        <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
          <span className="font-display text-sm font-semibold">Your chats</span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="text-muted-foreground hover:text-foreground md:hidden"
            aria-label="Close chat history"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {conversations.length === 0 && (
            <p className="px-2 py-3 text-xs text-muted-foreground">
              Your conversations will appear here so you can pick up where you left off.
            </p>
          )}
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`group flex items-center gap-1 rounded-lg px-2 py-2 text-sm transition-colors ${
                c.id === activeId ? "bg-primary/10 text-primary" : "hover:bg-secondary"
              }`}
            >
              <button
                type="button"
                onClick={() => openConversation(c.id)}
                className="flex-1 truncate text-left"
                title={c.title}
              >
                {c.title}
              </button>
              <button
                type="button"
                onClick={() => deleteConversation(c.id)}
                className="text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                aria-label="Delete chat"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </aside>

      {/* Chat column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <div className="glass flex items-center gap-3 border-b border-border/60 px-4 py-3 md:px-6">
          <button
            type="button"
            onClick={() => setSidebarOpen((o) => !o)}
            className="text-muted-foreground hover:text-foreground md:hidden"
            aria-label="Open chat history"
          >
            <History className="h-5 w-5" />
          </button>
          <div className="relative">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-primary shadow-glow">
              <Sparkles className="h-5 w-5 text-primary-foreground" />
            </div>
            <div className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card bg-success" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-semibold">SkillCraft Tutor</div>
            <div className="truncate text-xs text-muted-foreground">
              Online · {currentMode.label} mode
            </div>
          </div>
          <button
            type="button"
            onClick={newChat}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-border/60 px-3 py-1.5 text-xs transition-colors hover:border-primary/60 hover:text-primary"
          >
            <Plus className="h-3.5 w-3.5" /> New chat
          </button>
        </div>

        {/* Mode chips */}
        <div className="flex gap-2 overflow-x-auto border-b border-border/60 px-4 py-2 md:px-6">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = m.id === mode;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                  active
                    ? "border-primary/60 bg-primary/10 text-primary"
                    : "border-border/60 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto px-4 py-6 md:px-6">
          {messages.length === 0 && (
            <div className="mx-auto flex max-w-md flex-col items-center py-8 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-primary shadow-glow">
                <Sparkles className="h-7 w-7 text-primary-foreground" />
              </div>
              <h2 className="font-display text-xl font-semibold">Hey 👋 I'm SkillCraft</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Pick a mode above, then ask me anything about CS, web dev, ML, system design or
                your career — or start with one of these.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {currentMode.starters.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="rounded-full border border-border/60 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => {
            const isLast = i === messages.length - 1;
            return (
              <div key={m.id ?? i} className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
                <div
                  className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg ${
                    m.role === "user" ? "bg-secondary" : "bg-gradient-primary shadow-glow"
                  }`}
                >
                  {m.role === "user" ? (
                    <User className="h-4 w-4" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-primary-foreground" />
                  )}
                </div>

                <div className="min-w-0 max-w-[85%]">
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      m.role === "user"
                        ? "whitespace-pre-wrap bg-gradient-primary text-primary-foreground"
                        : "glass border-border/60"
                    }`}
                  >
                    {m.role === "user" ? (
                      m.content
                    ) : m.content ? (
                      <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
                        {m.content}
                      </ReactMarkdown>
                    ) : loading && isLast ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : null}
                  </div>

                  {m.role === "assistant" && m.content && !(loading && isLast) && (
                    <div className="mt-1.5 flex items-center gap-3 px-1">
                      <CopyButton text={m.content} label="Copy answer" />
                      {isLast && (
                        <button
                          type="button"
                          onClick={regenerate}
                          className="inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-primary"
                        >
                          <RotateCcw className="h-3 w-3" /> Regenerate
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Follow-up chips */}
        {showFollowUps && (
          <div className="flex flex-wrap gap-2 px-4 pb-3 md:px-6">
            {FOLLOW_UPS.map((f) => (
              <button
                key={f.label}
                type="button"
                onClick={() => send(f.text, f.mode)}
                className="rounded-full border border-border/60 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary"
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-end gap-2 border-t border-border/60 p-4"
        >
          <textarea
            ref={taRef}
            rows={1}
            value={input}
            maxLength={MAX_INPUT}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            placeholder={currentMode.placeholder}
            disabled={loading}
            className="max-h-40 flex-1 resize-none rounded-xl border border-border/60 bg-input px-4 py-3 text-sm transition-colors placeholder:text-muted-foreground focus:border-primary/60 focus:outline-none"
          />
          {loading ? (
            <Button type="button" variant="hero" onClick={stop} className="h-auto px-5" aria-label="Stop generating">
              <Square className="h-4 w-4" />
            </Button>
          ) : (
            <Button type="submit" variant="hero" disabled={!input.trim()} className="h-auto px-5" aria-label="Send">
              <Send className="h-4 w-4" />
            </Button>
          )}
        </form>
      </div>
    </div>
  );
}