import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { TrendingUp, Flame, Target, Award, ArrowRight, Sparkles, Brain, Play, Trophy, Zap, Star, BookOpen, Rocket, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { courses } from "@/lib/courses";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — SkillCraft" },
      { name: "description", content: "Track your learning progress, streaks, weak areas, and AI-personalized recommendations." },
    ],
  }),
  component: Dashboard,
});

const dayLabels = ["S", "M", "T", "W", "T", "F", "S"];
const XP_PER_LEVEL = 250;

/* ---------- Animation styles (scoped with the "sc-" prefix) ---------- */
const SC_CSS = `
@keyframes sc-up { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@keyframes sc-grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@keyframes sc-fillx { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes sc-pop { from { opacity: 0; transform: scale(.6); } 70% { transform: scale(1.06); } to { opacity: 1; transform: scale(1); } }
@keyframes sc-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
@keyframes sc-sweep { 0% { transform: translateX(-100%); } 60%, 100% { transform: translateX(100%); } }
@keyframes sc-float { 0%, 100% { transform: translate3d(0,0,0); } 50% { transform: translate3d(20px, 24px, 0); } }
@keyframes sc-flicker { 0%, 100% { transform: scale(1) rotate(0deg); } 25% { transform: scale(1.12) rotate(-5deg); } 50% { transform: scale(.97) rotate(3deg); } 75% { transform: scale(1.08) rotate(-2deg); } }

.sc-reveal { opacity: 0; }
.sc-reveal.sc-in { opacity: 1; animation: sc-up .65s cubic-bezier(.22,1,.36,1) backwards; animation-delay: var(--d, 0ms); }

.sc-in .sc-bar { transform-origin: bottom; animation: sc-grow .9s cubic-bezier(.22,1,.36,1) backwards; animation-delay: var(--d, 0ms); }
.sc-in .sc-fill { transform-origin: left; animation: sc-fillx 1s cubic-bezier(.22,1,.36,1) backwards; animation-delay: var(--d, 0ms); }
.sc-fill-now { transform-origin: left; animation: sc-fillx 1s cubic-bezier(.22,1,.36,1) backwards; animation-delay: var(--d, 0ms); }
.sc-in .sc-pop { animation: sc-pop .55s cubic-bezier(.22,1,.36,1) backwards; animation-delay: var(--d, 0ms); }
.sc-in .sc-row { animation: sc-up .5s ease backwards; animation-delay: var(--d, 0ms); }

.sc-skel {
  border-radius: .5rem;
  background: linear-gradient(90deg, rgba(255,255,255,.06) 25%, rgba(255,255,255,.16) 50%, rgba(255,255,255,.06) 75%);
  background-size: 200% 100%;
  animation: sc-shimmer 1.4s linear infinite;
}

.sc-shine { position: relative; overflow: hidden; }
.sc-shine::after {
  content: ""; position: absolute; inset: 0;
  background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent);
  transform: translateX(-100%);
  animation: sc-sweep 2.6s ease-in-out infinite;
}

.sc-shine-hover { position: relative; overflow: hidden; }
.sc-shine-hover::after {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(110deg, transparent 30%, rgba(255,255,255,.2) 50%, transparent 70%);
  transform: translateX(-120%);
  transition: transform .7s ease;
}
.sc-shine-hover:hover::after { transform: translateX(120%); }

.sc-float { animation: sc-float 12s ease-in-out infinite; }
.sc-float-slow { animation: sc-float 18s ease-in-out infinite reverse; }
.sc-flicker { transform-origin: 50% 90%; animation: sc-flicker 1.8s ease-in-out infinite; }

@media (prefers-reduced-motion: reduce) {
  .sc-reveal { opacity: 1; }
  .sc-reveal.sc-in,
  .sc-in .sc-bar, .sc-in .sc-fill, .sc-fill-now, .sc-in .sc-pop, .sc-in .sc-row,
  .sc-shine::after, .sc-float, .sc-float-slow, .sc-flicker, .sc-skel { animation: none !important; }
}
`;

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/* ---------- Small helpers ---------- */
function useCountUp(target: number, duration = 900) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVal(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

function CountUp({ value }: { value: number }) {
  const v = useCountUp(value);
  return <>{v.toLocaleString()}</>;
}

/** Renders the card element itself and fades it up when it scrolls into view. */
function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`sc-reveal ${shown ? "sc-in" : ""} ${className}`} style={d(delay)}>
      {children}
    </div>
  );
}

function Dashboard() {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [profile, setProfile] = useState<{ display_name: string | null; xp: number; current_streak: number; longest_streak: number } | null>(null);
  const [progressByCourse, setProgressByCourse] = useState<Record<string, number>>({});
  const [certCount, setCertCount] = useState(0);
  const [weekly, setWeekly] = useState<{ label: string; count: number }[]>([]);
  const [resume, setResume] = useState<{ courseSlug: string; courseTitle: string; lessonTitle: string; gradient: string } | null>(null);
  const [totalLessons, setTotalLessons] = useState(0);
  const [quizzes, setQuizzes] = useState<{ id: string; topic: string; difficulty: string; total: number; correct: number; created_at: string }[]>([]);
  const [solved, setSolved] = useState<{ id: string; challenge_title: string; difficulty: string; language: string; xp_earned: number; solved_at: string }[]>([]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setReady(false);
    setLoadError(false);

    (async () => {
      try {
        const res = await Promise.all([
          supabase.from("profiles").select("display_name, xp, current_streak, longest_streak").eq("user_id", userId).maybeSingle(),
          supabase.from("lesson_progress").select("course_slug, completed_at").eq("user_id", userId),
          supabase.from("certificates").select("*", { count: "exact", head: true }).eq("user_id", userId),
          supabase.from("lesson_progress").select("course_slug, lesson_id, completed_at").eq("user_id", userId).order("completed_at", { ascending: false }).limit(1),
          supabase.from("quiz_attempts").select("id, topic, difficulty, total, correct, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
          supabase.from("solved_challenges").select("id, challenge_title, difficulty, language, xp_earned, solved_at").eq("user_id", userId).order("solved_at", { ascending: false }).limit(50),
        ]);
        if (cancelled) return;

        const [profRes, progRes, certRes, recentRes, qzRes, scRes] = res;
        if ((res as { error: unknown }[]).some((r) => r.error)) setLoadError(true);

        const prof = profRes.data;
        const prog = progRes.data;
        const count = certRes.count;
        const recent = recentRes.data;
        const qz = qzRes.data;
        const sc = scRes.data;

        setProfile(prof as any);
        const counts: Record<string, number> = {};
        (prog ?? []).forEach((p: any) => { counts[p.course_slug] = (counts[p.course_slug] ?? 0) + 1; });
        setProgressByCourse(counts);
        setCertCount(count ?? 0);
        setTotalLessons((prog ?? []).length);
        setQuizzes((qz ?? []) as any);
        setSolved((sc ?? []) as any);

        // Build last-7-days activity from all activity timestamps
        const today = new Date();
        const buckets: { label: string; count: number }[] = [];
        for (let i = 6; i >= 0; i--) {
          const dt = new Date(today);
          dt.setDate(today.getDate() - i);
          dt.setHours(0, 0, 0, 0);
          buckets.push({ label: dayLabels[dt.getDay()], count: 0 });
        }
        const startOfWeek = new Date(today);
        startOfWeek.setDate(today.getDate() - 6);
        startOfWeek.setHours(0, 0, 0, 0);
        const stamps = [
          ...(prog ?? []).map((p: any) => p.completed_at),
          ...(qz ?? []).map((q: any) => q.created_at),
          ...(sc ?? []).map((s: any) => s.solved_at),
        ];
        stamps.forEach((ts: string) => {
          const dt = new Date(ts);
          const diff = Math.floor((dt.getTime() - startOfWeek.getTime()) / 86400000);
          if (diff >= 0 && diff < 7) buckets[diff].count += 1;
        });
        setWeekly(buckets);

        // Resume last lesson
        if (recent && recent.length > 0) {
          const r: any = recent[0];
          const course = courses.find((c) => c.slug === r.course_slug);
          if (course) {
            let lessonTitle = "Continue where you left off";
            for (const m of course.curriculum) {
              const found = m.lessons.find((l) => l.videoId === r.lesson_id);
              if (found) { lessonTitle = found.title; break; }
            }
            setResume({ courseSlug: course.slug, courseTitle: course.title, lessonTitle, gradient: course.gradient });
          }
        }
      } catch (err) {
        console.error("[dashboard] load failed:", err);
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => { cancelled = true; };
  }, [userId, reloadKey]);

  const inProgress = courses
    .map((c) => ({ course: c, done: progressByCourse[c.slug] ?? 0 }))
    .filter((x) => x.done > 0)
    .map((x) => ({ ...x, progress: Math.round((x.done / x.course.lessons) * 100) }))
    .slice(0, 5);

  const xp = profile?.xp ?? 0;
  const streak = profile?.current_streak ?? 0;
  const longest = profile?.longest_streak ?? 0;
  const coursesCompleted = certCount;
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const levelPct = ((xp % XP_PER_LEVEL) / XP_PER_LEVEL) * 100;
  const xpToNext = XP_PER_LEVEL - (xp % XP_PER_LEVEL);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const badges = [
    { id: "first-step", label: "First Step", desc: "Complete your first lesson", icon: Play, earned: totalLessons >= 1 },
    { id: "scholar", label: "Scholar", desc: "Complete 10 lessons", icon: BookOpen, earned: totalLessons >= 10 },
    { id: "marathoner", label: "Marathoner", desc: "Complete 50 lessons", icon: Rocket, earned: totalLessons >= 50 },
    { id: "spark", label: "Spark", desc: "3-day streak", icon: Zap, earned: longest >= 3 },
    { id: "on-fire", label: "On Fire", desc: "7-day streak", icon: Flame, earned: longest >= 7 },
    { id: "unstoppable", label: "Unstoppable", desc: "30-day streak", icon: Trophy, earned: longest >= 30 },
    { id: "graduate", label: "Graduate", desc: "Earn your first certificate", icon: Award, earned: coursesCompleted >= 1 },
    { id: "polymath", label: "Polymath", desc: "Earn 3 certificates", icon: Star, earned: coursesCompleted >= 3 },
    { id: "quizzer", label: "Quizzer", desc: "Complete 5 quizzes", icon: Target, earned: quizzes.length >= 5 },
    { id: "coder", label: "Problem Solver", desc: "Solve 5 code challenges", icon: Brain, earned: solved.length >= 5 },
    { id: "xp-100", label: "Rising Star", desc: "Reach 100 XP", icon: Sparkles, earned: xp >= 100 },
    { id: "xp-1000", label: "XP Master", desc: "Reach 1,000 XP", icon: Trophy, earned: xp >= 1000 },
  ];
  const earnedCount = badges.filter((b) => b.earned).length;
  const max = Math.max(1, ...weekly.map((w) => w.count));
  const weekTotal = weekly.reduce((a, w) => a + w.count, 0);

  const quizAvg = quizzes.length
    ? Math.round((quizzes.reduce((a, q) => a + q.correct, 0) / Math.max(1, quizzes.reduce((a, q) => a + q.total, 0))) * 100)
    : 0;

  const stats = [
    { icon: Flame, flame: true, label: "Day streak", value: streak, trend: `Best: ${longest}d`, color: "text-warning" },
    { icon: Sparkles, flame: false, label: "Total XP", value: xp, trend: "Lessons, quizzes & challenges", color: "text-primary" },
    { icon: Target, flame: false, label: "Lessons done", value: totalLessons, trend: `${inProgress.length} courses active`, color: "text-success" },
    { icon: Brain, flame: false, label: "Quizzes taken", value: quizzes.length, trend: quizzes.length ? `${quizAvg}% average` : "Try one today", color: "text-primary" },
    { icon: Zap, flame: false, label: "Challenges solved", value: solved.length, trend: solved.length ? `+${solved.reduce((a, s) => a + s.xp_earned, 0)} XP earned` : "Open Code Lab", color: "text-warning" },
    { icon: Award, flame: false, label: "Certificates", value: certCount, trend: certCount ? "Earned" : "Complete a course", color: "text-accent" },
  ];

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-6">
        <div className="sc-skel h-10 w-64" />
        <style>{SC_CSS}</style>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-6 py-20">
        <div className="max-w-md text-center">
          <h1 className="font-display text-4xl font-bold tracking-tighter">Sign in to see your <span className="text-gradient">dashboard</span></h1>
          <p className="mt-3 text-muted-foreground">Track XP, streaks, certificates, and personalized AI insights.</p>
          <Button variant="hero" size="lg" className="mt-6" asChild>
            <Link to="/auth">Sign in / Create account</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-x-clip">
      <style>{SC_CSS}</style>

      {/* Header */}
      <section className="relative pt-12 pb-8">
        <div className="pointer-events-none absolute -top-24 left-4 h-72 w-72 rounded-full bg-primary/20 blur-3xl sc-float" />
        <div className="pointer-events-none absolute -top-10 right-4 h-64 w-64 rounded-full bg-accent/20 blur-3xl sc-float-slow" />
        <div className="relative mx-auto max-w-7xl px-6">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <span className="text-xs font-mono uppercase tracking-widest text-primary">— Welcome back —</span>
              <h1 className="mt-2 font-display text-4xl md:text-5xl font-bold tracking-tighter">
                {greeting}, <span className="text-gradient">{profile?.display_name ?? user.email?.split("@")[0]}</span>
              </h1>
              {ready ? (
                <>
                  <p className="mt-2 text-muted-foreground">{xp.toLocaleString()} XP · keep your streak alive today.</p>
                  <div className="mt-3 flex items-center gap-3 max-w-sm" title={`${xpToNext} XP to level ${level + 1}`}>
                    <span className="text-xs font-mono text-primary whitespace-nowrap">LVL {level}</span>
                    <div className="h-1.5 flex-1 rounded-full bg-secondary overflow-hidden">
                      <div className="sc-fill-now sc-shine h-full rounded-full bg-gradient-primary" style={{ width: `${Math.max(levelPct, 3)}%`, ...d(300) }} />
                    </div>
                    <span className="text-[11px] text-muted-foreground whitespace-nowrap">{xpToNext} XP to go</span>
                  </div>
                </>
              ) : (
                <div className="mt-3 space-y-2">
                  <div className="sc-skel h-4 w-56" />
                  <div className="sc-skel h-2 w-72" />
                </div>
              )}
            </div>
            <Button variant="hero" size="lg" asChild>
              <Link to="/courses">Continue learning <ArrowRight /></Link>
            </Button>
          </div>
        </div>
      </section>

      {loadError && (
        <div className="mx-auto max-w-7xl px-6 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
            <span>Couldn&apos;t load all your data. Check your connection and try again.</span>
            <Button variant="glow" size="sm" onClick={() => setReloadKey((k) => k + 1)}>Retry</Button>
          </div>
        </div>
      )}

      {/* Stat cards */}
      <section className="pb-8">
        <div className="mx-auto max-w-7xl px-6 grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {stats.map((s, i) => (
            <Reveal
              key={s.label}
              delay={i * 70}
              className="group rounded-2xl bg-gradient-card border border-border/60 p-5 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-glow"
            >
              <div className="flex items-center justify-between">
                <s.icon className={`h-5 w-5 ${s.color} ${s.flame && streak > 0 ? "sc-flicker" : ""}`} />
                <TrendingUp className="h-3.5 w-3.5 text-muted-foreground transition-colors group-hover:text-primary" />
              </div>
              <div className="mt-4 font-display text-3xl font-bold tabular-nums">
                {ready ? <CountUp value={s.value} /> : <span className="sc-skel inline-block h-8 w-16 align-middle" />}
              </div>
              <div className="text-xs text-muted-foreground mt-1">{s.label}</div>
              <div className="text-xs text-muted-foreground/70 mt-2">{ready ? s.trend : <span className="sc-skel inline-block h-3 w-24" />}</div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Activity + resume */}
      <section className="pb-8">
        <div className="mx-auto max-w-7xl px-6 grid lg:grid-cols-3 gap-6">
          <Reveal className="lg:col-span-2 rounded-2xl bg-gradient-card border border-border/60 p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-display text-lg font-bold">Learning activity</h2>
              <span className="text-xs text-muted-foreground">Last 7 days{ready ? ` · ${weekTotal} ${weekTotal === 1 ? "activity" : "activities"}` : ""}</span>
            </div>
            <div className="flex items-end gap-3 h-48">
              {!ready
                ? [40, 65, 30, 80, 55, 25, 70].map((h, i) => (
                    <div key={i} className="flex-1 flex flex-col items-center gap-2">
                      <div className="w-full flex-1 flex items-end">
                        <div className="sc-skel w-full rounded-t-lg" style={{ height: `${h}%` }} />
                      </div>
                      <div className="sc-skel h-3 w-4" />
                    </div>
                  ))
                : weekly.map((v, i) => {
                    const isToday = i === weekly.length - 1;
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center gap-2">
                        <div className="w-full flex-1 flex items-end relative group" aria-label={`${v.count} activities`}>
                          <div
                            className={`sc-bar w-full rounded-t-lg bg-gradient-primary transition-all min-h-[4px] group-hover:brightness-125 ${isToday ? "shadow-glow" : ""}`}
                            style={{
                              height: `${v.count === 0 ? 4 : (v.count / max) * 100}%`,
                              opacity: v.count === 0 ? 0.2 : isToday ? 1 : 0.85,
                              ...d(i * 80),
                            }}
                          />
                          <span className="absolute -top-7 left-1/2 -translate-x-1/2 rounded-md bg-secondary px-1.5 py-0.5 text-xs font-mono text-foreground opacity-0 group-hover:opacity-100 transition-opacity">
                            {v.count}
                          </span>
                        </div>
                        <span className={`text-xs ${isToday ? "text-primary font-semibold" : "text-muted-foreground"}`}>{isToday ? "Today" : v.label}</span>
                      </div>
                    );
                  })}
            </div>
          </Reveal>

          {resume ? (
            <Reveal delay={120} className="rounded-2xl bg-gradient-card border border-primary/30 p-6 relative overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-1 hover:shadow-glow">
              <div className={`absolute -top-20 -right-20 h-40 w-40 rounded-full bg-gradient-to-br ${resume.gradient} blur-3xl opacity-60 sc-float`} />
              <div className="relative flex flex-col h-full">
                <div className="flex items-center gap-2 mb-3">
                  <Play className="h-4 w-4 text-primary animate-pulse" />
                  <span className="text-xs font-mono uppercase tracking-wider text-primary">Pick up where you left off</span>
                </div>
                <h3 className="font-display text-lg font-bold leading-snug">{resume.courseTitle}</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed line-clamp-2">{resume.lessonTitle}</p>
                <div className="flex-1" />
                <Button variant="glow" size="sm" className="mt-5 w-full" asChild>
                  <Link to="/courses/$slug/watch" params={{ slug: resume.courseSlug }}>Resume lesson <ArrowRight className="h-3.5 w-3.5" /></Link>
                </Button>
              </div>
            </Reveal>
          ) : (
            <Reveal delay={120} className="rounded-2xl bg-gradient-card border border-primary/30 p-6 relative overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-glow">
              <div className="absolute -top-20 -right-20 h-40 w-40 rounded-full bg-primary/20 blur-3xl sc-float" />
              <div className="relative">
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles className="h-4 w-4 text-primary animate-pulse" />
                  <span className="text-xs font-mono uppercase tracking-wider text-primary">Get started</span>
                </div>
                <h3 className="font-display text-lg font-bold leading-snug">Start your first lesson</h3>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">Pick a course from the catalog and the resume card will guide you back here next time.</p>
                <Button variant="glow" size="sm" className="mt-5 w-full" asChild>
                  <Link to="/courses">Browse courses <ArrowRight className="h-3.5 w-3.5" /></Link>
                </Button>
              </div>
            </Reveal>
          )}
        </div>
      </section>

      {/* Achievements */}
      <section className="pb-8">
        <div className="mx-auto max-w-7xl px-6">
          <Reveal className="rounded-2xl bg-gradient-card border border-border/60 p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="font-display text-lg font-bold">Achievements</h2>
                <p className="text-xs text-muted-foreground mt-0.5">{earnedCount} of {badges.length} unlocked</p>
              </div>
              <div className="text-xs font-mono text-primary">{Math.round((earnedCount / badges.length) * 100)}%</div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {badges.map((b, i) => (
                <div
                  key={b.id}
                  className={`sc-pop group relative rounded-xl border p-4 text-center transition-all duration-300 ${
                    b.earned
                      ? "sc-shine-hover border-primary/40 bg-gradient-to-br from-primary/10 to-transparent hover:border-primary/70 hover:-translate-y-1 hover:shadow-glow"
                      : "border-border/40 bg-secondary/30 opacity-60 hover:opacity-80"
                  }`}
                  style={d(i * 45)}
                  title={b.desc}
                >
                  <div className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full transition-transform duration-300 group-hover:scale-110 ${b.earned ? "bg-gradient-primary shadow-glow" : "bg-secondary"}`}>
                    {b.earned ? <b.icon className="h-5 w-5 text-primary-foreground" /> : <Lock className="h-4 w-4 text-muted-foreground" />}
                  </div>
                  <div className="mt-2 text-xs font-display font-semibold truncate">{b.label}</div>
                  <div className="mt-0.5 text-[10px] text-muted-foreground line-clamp-2 leading-tight">{b.desc}</div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* Quizzes + challenges */}
      <section className="pb-8">
        <div className="mx-auto max-w-7xl px-6 grid md:grid-cols-2 gap-6">
          <Reveal className="rounded-2xl bg-gradient-card border border-border/60 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold">Recent quizzes</h2>
              <Link to="/quiz" className="text-xs text-primary hover:underline">Take a quiz →</Link>
            </div>
            {quizzes.length === 0 ? (
              <p className="text-sm text-muted-foreground">No quizzes yet. Your scores will show up here after you submit one.</p>
            ) : (
              <div className="space-y-3">
                {quizzes.slice(0, 5).map((q, i) => {
                  const pct = q.total ? (q.correct / q.total) * 100 : 0;
                  const tone = pct >= 80 ? "text-success" : pct >= 50 ? "text-warning" : "text-destructive";
                  return (
                    <div
                      key={q.id}
                      className="sc-row flex items-center gap-3 rounded-xl border border-border/50 bg-secondary/20 p-3 transition-colors hover:border-primary/40 hover:bg-secondary/40"
                      style={d(i * 70)}
                    >
                      <Target className="h-4 w-4 text-success flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{q.topic}</div>
                        <div className="text-xs text-muted-foreground">{q.difficulty} · {new Date(q.created_at).toLocaleDateString()}</div>
                      </div>
                      <div className={`font-mono text-sm font-semibold ${tone}`}>{q.correct}/{q.total}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </Reveal>

          <Reveal delay={100} className="rounded-2xl bg-gradient-card border border-border/60 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold">Solved challenges</h2>
              <Link to="/playground" className="text-xs text-primary hover:underline">Open Code Lab →</Link>
            </div>
            {solved.length === 0 ? (
              <p className="text-sm text-muted-foreground">No challenges solved yet. Accepted solutions in Code Lab appear here with the XP they earned.</p>
            ) : (
              <div className="space-y-3">
                {solved.slice(0, 5).map((s, i) => (
                  <div
                    key={s.id}
                    className="sc-row flex items-center gap-3 rounded-xl border border-border/50 bg-secondary/20 p-3 transition-colors hover:border-primary/40 hover:bg-secondary/40"
                    style={d(i * 70)}
                  >
                    <Zap className="h-4 w-4 text-warning flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{s.challenge_title}</div>
                      <div className="text-xs text-muted-foreground">{s.difficulty} · {s.language} · {new Date(s.solved_at).toLocaleDateString()}</div>
                    </div>
                    <div className="font-mono text-sm text-primary">+{s.xp_earned}</div>
                  </div>
                ))}
              </div>
            )}
          </Reveal>
        </div>
      </section>

      {/* In progress */}
      <section className="pb-24">
        <div className="mx-auto max-w-7xl px-6">
          <h2 className="font-display text-2xl font-bold mb-6">In progress</h2>
          {inProgress.length === 0 ? (
            <div className="rounded-2xl border border-border/60 bg-gradient-card p-8 text-center text-muted-foreground">
              No courses started yet. <Link to="/courses" className="text-primary hover:underline">Browse the catalog →</Link>
            </div>
          ) : (
            <Reveal className="space-y-4">
              {inProgress.map((e, i) => (
                <Link
                  key={e.course.slug}
                  to="/courses/$slug"
                  params={{ slug: e.course.slug }}
                  className="sc-row group flex flex-col md:flex-row md:items-center gap-4 p-5 rounded-2xl bg-gradient-card border border-border/60 hover:border-primary/50 hover:-translate-y-0.5 hover:shadow-glow transition-all duration-300"
                  style={d(i * 90)}
                >
                  <div className={`hidden md:flex h-16 w-16 rounded-xl bg-gradient-to-br ${e.course.gradient} items-center justify-center flex-shrink-0 transition-transform duration-300 group-hover:scale-105`}>
                    <Brain className="h-7 w-7 text-foreground/70" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs text-primary uppercase tracking-wider font-medium">{e.course.category}</span>
                    </div>
                    <h3 className="font-display font-bold truncate group-hover:text-gradient transition-all">{e.course.title}</h3>
                    <p className="text-xs text-muted-foreground mt-1">{e.done} of {e.course.lessons} lessons complete</p>
                  </div>
                  <div className="md:w-64">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs text-muted-foreground">{e.progress}% complete</span>
                    </div>
                    <div className="h-2 rounded-full bg-secondary overflow-hidden">
                      <div
                        className="sc-fill sc-shine h-full rounded-full bg-gradient-primary"
                        style={{ width: `${e.progress}%`, ...d(250 + i * 120) }}
                      />
                    </div>
                  </div>
                  <ArrowRight className="hidden md:block h-5 w-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                </Link>
              ))}
            </Reveal>
          )}
        </div>
      </section>
    </div>
  );
}