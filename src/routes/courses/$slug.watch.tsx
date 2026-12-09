import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Lock,
  NotebookPen,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { LessonPlayer } from "@/components/site/LessonPlayer";
import { getCourse, type Course, type Lesson } from "@/lib/courses";
import { formatWatchTime } from "@/lib/learning-stats";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

export const Route = createFileRoute("/courses/$slug/watch")({
  validateSearch: (s: Record<string, unknown>): { lesson?: string } => ({
    lesson: typeof s.lesson === "string" ? s.lesson : undefined,
  }),
  loader: ({ params }) => {
    const course = getCourse(params.slug);
    if (!course) throw notFound();
    return { course };
  },
  head: ({ loaderData }) => {
    const c = loaderData?.course;
    return {
      meta: [
        { title: c ? `Watch: ${c.title} — SkillCraft` : "Watch — SkillCraft" },
        { name: "description", content: c?.description ?? "" },
      ],
    };
  },
  component: WatchPage,
});

type Flat = { lesson: Lesson; modIdx: number; lesIdx: number; modTitle: string; globalIdx: number };
type WatchInfo = { seconds: number; position: number };

// The new tables/functions are not in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function WatchPage() {
  const { course: c } = Route.useLoaderData() as { course: Course };
  const { lesson: lessonParam } = Route.useSearch();
  const { user } = useAuth();

  const flat = useMemo<Flat[]>(() => {
    const out: Flat[] = [];
    c.curriculum.forEach((m, mi) =>
      m.lessons.forEach((l, li) =>
        out.push({ lesson: l, modIdx: mi, lesIdx: li, modTitle: m.title, globalIdx: out.length }),
      ),
    );
    return out;
  }, [c]);

  const [activeIdx, setActiveIdx] = useState(() => {
    const i = flat.findIndex((f) => f.lesson.videoId === lessonParam);
    return i >= 0 ? i : 0;
  });
  const userPicked = useRef(!!lessonParam);
  const [completed, setCompleted] = useState<Set<number>>(new Set());
  const completedRef = useRef(completed);
  completedRef.current = completed;
  const [watchMap, setWatchMap] = useState<Record<string, WatchInfo>>({});
  const [loadedProgress, setLoadedProgress] = useState(false);
  const [autoplay, setAutoplay] = useState(false);
  const [autoNext, setAutoNext] = useState(true);
  const [upNext, setUpNext] = useState<{ idx: number; secs: number } | null>(null);

  const active = flat[activeIdx];
  const progressKey = `skillcraft:progress:${c.slug}`;

  useEffect(() => {
    try {
      if (localStorage.getItem("skillcraft:autonext") === "off") setAutoNext(false);
    } catch {
      /* ignore */
    }
  }, []);

  const toggleAutoNext = () => {
    setAutoNext((v) => {
      try {
        localStorage.setItem("skillcraft:autonext", v ? "off" : "on");
      } catch {
        /* ignore */
      }
      return !v;
    });
  };

  /* ---------- load progress + watch history ---------- */
  useEffect(() => {
    let cancelled = false;
    setLoadedProgress(false);
    (async () => {
      const done = new Set<number>();
      const wm: Record<string, WatchInfo> = {};

      if (user) {
        const [prog, watch] = await Promise.all([
          db.from("lesson_progress").select("lesson_id").eq("user_id", user.id).eq("course_slug", c.slug),
          db
            .from("lesson_watch")
            .select("lesson_id,seconds_watched,last_position")
            .eq("user_id", user.id)
            .eq("course_slug", c.slug),
        ]);
        if (cancelled) return;
        const ids = new Set<string>((prog.data ?? []).map((d: { lesson_id: string }) => d.lesson_id));
        flat.forEach((f) => {
          if (ids.has(f.lesson.videoId)) done.add(f.globalIdx);
        });
        (watch.data ?? []).forEach(
          (w: { lesson_id: string; seconds_watched: number | null; last_position: number | null }) => {
            wm[w.lesson_id] = { seconds: w.seconds_watched ?? 0, position: w.last_position ?? 0 };
          },
        );
      } else {
        try {
          const raw = localStorage.getItem(progressKey) ?? localStorage.getItem(`lume:progress:${c.slug}`);
          if (raw) (JSON.parse(raw) as number[]).forEach((n) => done.add(n));
        } catch {
          /* ignore */
        }
      }

      if (cancelled) return;
      setCompleted(done);
      setWatchMap(wm);
      if (!userPicked.current) {
        const first = flat.findIndex((f) => !done.has(f.globalIdx));
        setActiveIdx(first >= 0 ? first : 0);
      }
      setLoadedProgress(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, c.slug]);

  /* ---------- complete / un-complete ---------- */
  const persistGuest = (s: Set<number>) => {
    try {
      localStorage.setItem(progressKey, JSON.stringify([...s]));
    } catch {
      /* ignore */
    }
  };

  const markComplete = async (i: number) => {
    if (completedRef.current.has(i)) return;
    const next = new Set(completedRef.current);
    next.add(i);
    completedRef.current = next;
    setCompleted(next);

    if (!user) {
      persistGuest(next);
      toast.success("Lesson complete — sign in to earn XP and track it on your dashboard.");
      return;
    }

    const { data, error } = await db.rpc("complete_lesson", {
      p_course_slug: c.slug,
      p_lesson_id: flat[i].lesson.videoId,
      p_course_title: c.title,
      p_total_lessons: flat.length,
      p_today: localToday(),
    });

    if (error) {
      console.error("complete_lesson failed:", error.message);
      const rb = new Set(completedRef.current);
      rb.delete(i);
      completedRef.current = rb;
      setCompleted(rb);
      toast.error("Couldn't save your progress. Please try again.");
      return;
    }

    if (data?.certificate && next.size >= flat.length) toast.success("🎉 Course complete! Certificate unlocked.");
    else if (data?.xp_awarded > 0) toast.success(`Lesson complete · +${data.xp_awarded} XP`);
    else toast.success("Lesson complete");
  };

  const unmarkComplete = async (i: number) => {
    const next = new Set(completedRef.current);
    next.delete(i);
    completedRef.current = next;
    setCompleted(next);

    if (!user) {
      persistGuest(next);
      return;
    }
    const { error } = await db.rpc("uncomplete_lesson", {
      p_course_slug: c.slug,
      p_lesson_id: flat[i].lesson.videoId,
    });
    if (error) {
      console.error("uncomplete_lesson failed:", error.message);
      const rb = new Set(completedRef.current);
      rb.add(i);
      completedRef.current = rb;
      setCompleted(rb);
      toast.error("Couldn't update your progress.");
    }
  };

  /* ---------- watch tracking (from the player) ---------- */
  const onWatchTick = ({ delta, position, duration }: { delta: number; position: number; duration: number }) => {
    const lessonId = active.lesson.videoId;
    setWatchMap((prev) => ({
      ...prev,
      [lessonId]: { seconds: (prev[lessonId]?.seconds ?? 0) + delta, position },
    }));
    if (!user) return;
    db.rpc("record_watch", {
      p_course_slug: c.slug,
      p_lesson_id: lessonId,
      p_seconds: delta,
      p_position: Math.floor(position),
      p_duration: Math.floor(duration),
      p_today: localToday(),
    }).then(({ error }: { error: { message: string } | null }) => {
      if (error) console.error("record_watch failed:", error.message);
    });
  };

  /* ---------- navigation + autoplay-next ---------- */
  const goTo = (idx: number, play = false) => {
    if (idx < 0 || idx >= flat.length) return;
    userPicked.current = true;
    setUpNext(null);
    setAutoplay(play);
    setActiveIdx(idx);
  };

  const onEnded = () => {
    if (autoNext && activeIdx < flat.length - 1) setUpNext({ idx: activeIdx + 1, secs: 5 });
  };

  useEffect(() => {
    if (!upNext) return;
    if (upNext.secs <= 0) {
      goTo(upNext.idx, true);
      return;
    }
    const t = setTimeout(() => setUpNext((u) => (u ? { ...u, secs: u.secs - 1 } : u)), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upNext]);

  const progress = Math.round((completed.size / flat.length) * 100);
  const totalWatched = Object.values(watchMap).reduce((n, w) => n + w.seconds, 0);
  const resumeAt = (() => {
    const w = watchMap[active.lesson.videoId];
    if (!w || completed.has(activeIdx) || w.position < 5) return 0;
    return w.position;
  })();

  /* ---------- notes (fixed: never saves into the wrong lesson) ---------- */
  const noteKey = `skillcraft:notes:${c.slug}:${active.lesson.videoId}`;
  const [note, setNote] = useState("");
  const [noteReadyFor, setNoteReadyFor] = useState<string | null>(null);
  const loadedNote = useRef("");

  useEffect(() => {
    let cancelled = false;
    setNoteReadyFor(null);
    (async () => {
      let text = "";
      if (user) {
        const { data } = await db
          .from("lesson_notes")
          .select("content")
          .eq("user_id", user.id)
          .eq("course_slug", c.slug)
          .eq("lesson_id", active.lesson.videoId)
          .maybeSingle();
        text = data?.content ?? "";
      } else {
        try {
          text =
            localStorage.getItem(noteKey) ??
            localStorage.getItem(`lume:notes:${c.slug}:${active.lesson.videoId}`) ??
            "";
        } catch {
          /* ignore */
        }
      }
      if (cancelled) return;
      loadedNote.current = text;
      setNote(text);
      setNoteReadyFor(noteKey);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, noteKey, c.slug, active.lesson.videoId]);

  useEffect(() => {
    if (noteReadyFor !== noteKey || note === loadedNote.current) return;
    if (!user) {
      try {
        localStorage.setItem(noteKey, note);
      } catch {
        /* ignore */
      }
      return;
    }
    const t = setTimeout(() => {
      db.from("lesson_notes")
        .upsert(
          { user_id: user.id, course_slug: c.slug, lesson_id: active.lesson.videoId, content: note },
          { onConflict: "user_id,course_slug,lesson_id" },
        )
        .then(({ error }: { error: { message: string } | null }) => {
          if (error) console.error("Saving note failed:", error.message);
        });
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note, noteReadyFor, noteKey]);

  /* ---------- focus timer ---------- */
  const [secs, setSecs] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSecs((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [running]);
  useEffect(() => {
    if (secs === 0) {
      setRunning(false);
      toast.success("Focus session complete — take a 5 minute break ☕");
    }
  }, [secs]);
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");

  const askTutor = (mode: "explain" | "quiz") => ({
    q:
      mode === "explain"
        ? `I'm watching "${active.lesson.title}" in the course "${c.title}". Explain the key ideas of this topic and give me one small example.`
        : `Quiz me on "${active.lesson.title}" from the course "${c.title}".`,
    mode,
  });

  return (
    <div>
      <div
        className={`absolute -top-40 right-0 h-[40rem] w-[40rem] rounded-full bg-gradient-to-br ${c.gradient} blur-[120px] opacity-30 pointer-events-none`}
      />
      <div className="relative mx-auto max-w-7xl px-6 py-10">
        <Link
          to="/courses/$slug"
          params={{ slug: c.slug }}
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Course overview
        </Link>

        <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
          <div>
            {/* Player */}
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-border/60 bg-black shadow-elegant">
              {loadedProgress ? (
                <LessonPlayer
                  key={active.lesson.videoId}
                  videoId={active.lesson.videoId}
                  startAt={resumeAt}
                  autoplay={autoplay}
                  onWatchTick={onWatchTick}
                  onComplete={() => markComplete(activeIdx)}
                  onEnded={onEnded}
                  onSkip={() => goTo(activeIdx + 1, false)}
                />
              ) : (
                <div className="h-full w-full animate-pulse bg-secondary/40" />
              )}

              {upNext && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 p-6 text-center">
                  <div className="text-xs font-mono uppercase tracking-widest text-primary">Up next in {upNext.secs}s</div>
                  <div className="font-display text-xl font-semibold text-white">{flat[upNext.idx].lesson.title}</div>
                  <div className="flex gap-2">
                    <Button variant="hero" size="sm" onClick={() => goTo(upNext.idx, true)}>
                      <Play className="mr-1.5 h-4 w-4" /> Play now
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setUpNext(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Title + actions */}
            <div className="mt-6">
              <div className="mb-2 flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-primary">
                <span>Module {active.modIdx + 1}</span>
                <span>·</span>
                <span>{active.modTitle}</span>
              </div>
              <h1 className="font-display text-3xl font-bold tracking-tight">{active.lesson.title}</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Lesson {active.globalIdx + 1} of {flat.length} · {active.lesson.duration}
              </p>

              <div className="mt-5 flex flex-wrap gap-3">
                <Button
                  variant={completed.has(activeIdx) ? "glow" : "hero"}
                  onClick={() => (completed.has(activeIdx) ? unmarkComplete(activeIdx) : markComplete(activeIdx))}
                >
                  <CheckCircle2 className="mr-1.5" />
                  {completed.has(activeIdx) ? "Completed" : "Mark complete"}
                </Button>
                <Button variant="glow" onClick={() => goTo(activeIdx - 1)} disabled={activeIdx === 0}>
                  <SkipBack className="mr-1.5 h-4 w-4" /> Previous
                </Button>
                <Button variant="glow" onClick={() => goTo(activeIdx + 1)} disabled={activeIdx === flat.length - 1}>
                  Next <SkipForward className="ml-1.5 h-4 w-4" />
                </Button>
                {completed.size === flat.length && (
                  <Button variant="hero" asChild>
                    <Link to="/certificate/$slug" params={{ slug: c.slug }}>
                      <Award className="mr-1.5 h-4 w-4" /> View certificate
                    </Link>
                  </Button>
                )}
              </div>

              <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={autoNext} onChange={toggleAutoNext} className="accent-[hsl(var(--primary))]" />
                Autoplay next lesson
              </label>

              {/* AI helper */}
              <div className="mt-8 rounded-2xl border-border/60 p-5 glass">
                <div className="mb-1.5 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span className="text-xs font-mono uppercase tracking-wider text-primary">Make it stick</span>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Finished watching? Ask the AI tutor to explain the key ideas, or test yourself with a quick quiz on this lesson.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="glow" size="sm" asChild>
                    <Link to="/tutor" search={askTutor("explain")}>Explain this lesson</Link>
                  </Button>
                  <Button variant="glow" size="sm" asChild>
                    <Link to="/tutor" search={askTutor("quiz")}>Quiz me on this</Link>
                  </Button>
                </div>
              </div>

              {/* Notes */}
              <div className="mt-5 rounded-2xl border-border/60 p-5 glass">
                <div className="mb-2 flex items-center gap-2">
                  <NotebookPen className="h-4 w-4 text-primary" />
                  <span className="text-xs font-mono uppercase tracking-wider text-primary">My notes</span>
                  <span className="ml-auto text-xs text-muted-foreground">Autosaved · per lesson</span>
                </div>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Jot key insights, timestamps, or questions for the AI tutor…"
                  className="min-h-[120px] w-full resize-y rounded-lg border border-border/60 bg-background/40 p-3 text-sm focus:border-primary/50 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <aside>
            <div className="sticky top-24 rounded-2xl border border-border/60 bg-gradient-card p-5">
              <div className="mb-5 rounded-xl border border-primary/30 bg-primary/5 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <Timer className="h-4 w-4 text-primary" />
                  <span className="text-xs font-mono uppercase tracking-wider text-primary">Focus timer</span>
                </div>
                <div className="text-center font-display text-3xl font-bold tabular-nums">
                  {mm}:{ss}
                </div>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant={running ? "glow" : "hero"} className="flex-1" onClick={() => setRunning(!running)}>
                    {running ? (
                      <>
                        <Pause className="mr-1 h-3.5 w-3.5" /> Pause
                      </>
                    ) : (
                      <>
                        <Play className="mr-1 h-3.5 w-3.5" /> Start
                      </>
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setRunning(false);
                      setSecs(25 * 60);
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display font-bold">Course content</h2>
                <span className="text-xs text-muted-foreground">
                  {completed.size}/{flat.length}
                </span>
              </div>
              <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div className="h-full bg-gradient-primary transition-all" style={{ width: `${progress}%` }} />
              </div>
              <div className="mb-5 flex items-center justify-between text-xs text-muted-foreground">
                <span>{progress}% complete</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {formatWatchTime(totalWatched)} watched
                </span>
              </div>

              <div className="max-h-[60vh] space-y-5 overflow-y-auto pr-1">
                {c.curriculum.map((mod, mi) => (
                  <div key={mi}>
                    <div className="mb-2 text-xs font-mono uppercase tracking-wider text-muted-foreground">
                      M{String(mi + 1).padStart(2, "0")} · {mod.title}
                    </div>
                    <div className="space-y-1">
                      {mod.lessons.map((les, li) => {
                        const idx = flat.findIndex((f) => f.modIdx === mi && f.lesIdx === li);
                        const isActive = idx === activeIdx;
                        const isDone = completed.has(idx);
                        const started = (watchMap[les.videoId]?.seconds ?? 0) > 0;
                        return (
                          <button
                            key={li}
                            onClick={() => goTo(idx)}
                            className={`flex w-full items-start gap-3 rounded-lg border p-2.5 text-left transition-colors ${
                              isActive ? "border-primary/40 bg-primary/10" : "border-transparent hover:bg-muted/50"
                            }`}
                          >
                            {isDone ? (
                              <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-success" />
                            ) : (
                              <PlayCircle
                                className={`mt-0.5 h-4 w-4 flex-shrink-0 ${isActive ? "text-primary" : "text-muted-foreground"}`}
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className={`text-sm leading-snug ${isActive ? "font-medium text-foreground" : "text-foreground/80"}`}>
                                {les.title}
                              </div>
                              <div className="mt-0.5 text-xs text-muted-foreground">
                                {les.duration}
                                {!isDone && started && " · in progress"}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {!user && (
                <Link
                  to="/auth"
                  className="mt-5 flex items-center gap-2 border-t border-border/60 pt-5 text-xs text-muted-foreground hover:text-foreground"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Sign in to save progress, earn XP and count it on your dashboard
                </Link>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}