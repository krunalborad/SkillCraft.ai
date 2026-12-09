import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Play, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import heroImg from "@/assets/hero.jpg";
import { courses } from "@/lib/courses";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

const totalLessons = courses.reduce((n, c) => n + c.lessons, 0);
const starter = courses.find((c) => c.slug === "python-from-zero") ?? courses[0];

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type Snapshot = {
  streak: number;
  xp: number;
  next: { title: string; slug: string; pct: number } | null;
};

/** Real data for signed-in users: streak, XP and the course they're partway through. */
function useSnapshot(): Snapshot | null {
  const { user } = useAuth();
  const [snap, setSnap] = useState<Snapshot | null>(null);

  useEffect(() => {
    if (!user) {
      setSnap(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const [prof, prog] = await Promise.all([
        supabase.from("profiles").select("xp, current_streak, last_active_date").eq("user_id", user.id).maybeSingle(),
        supabase.from("lesson_progress").select("course_slug, lesson_id").eq("user_id", user.id),
      ]);
      if (cancelled) return;

      const doneBySlug = new Map<string, number>();
      (prog.data ?? []).forEach((r) => {
        doneBySlug.set(r.course_slug, (doneBySlug.get(r.course_slug) ?? 0) + 1);
      });

      let next: Snapshot["next"] = null;
      for (const c of courses) {
        const count = doneBySlug.get(c.slug) ?? 0;
        if (count > 0 && count < c.lessons) {
          const pct = Math.round((count / c.lessons) * 100);
          if (!next || pct > next.pct) next = { title: c.title, slug: c.slug, pct };
        }
      }

      // A streak only counts if the student was active today or yesterday
      const last = prof.data?.last_active_date ? String(prof.data.last_active_date).slice(0, 10) : null;
      const today = ymd(new Date());
      const yesterday = ymd(new Date(Date.now() - 86400000));
      const streak = last === today || last === yesterday ? (prof.data?.current_streak ?? 0) : 0;

      setSnap({ streak, xp: prof.data?.xp ?? 0, next });
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  return snap;
}

function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setN(to);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 1200;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{n}</>;
}

export function Hero() {
  const snap = useSnapshot();
  const card = snap?.next ?? { title: starter.title, slug: starter.slug, pct: 0 };

  return (
    <section className="relative overflow-hidden pt-20 pb-28">
      <div className="absolute inset-0 grid-bg opacity-40" />
      <div className="absolute inset-0" style={{ background: "var(--gradient-glow)" }} />

      <div className="relative mx-auto max-w-7xl px-6">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-6 inline-flex animate-glow items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-1.5">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span className="text-xs font-medium tracking-wide">Free courses · AI tutor · Adaptive practice</span>
            </div>

            <h1 className="font-display text-5xl font-bold leading-[1.05] tracking-tighter md:text-7xl">
              Learn what you need.
              <br />
              <span className="text-gradient">Skip what you don't.</span>
            </h1>

            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
              SkillCraft is the e-learning platform that adapts to <em>you</em> — not the average student. An AI tutor
              learns where you struggle, and quizzes, practice and your learning path follow your progress.
            </p>

            <div className="mt-10 flex flex-wrap items-center gap-4">
              {snap?.next ? (
                <Button variant="hero" size="xl" asChild>
                  <Link to="/courses/$slug" params={{ slug: snap.next.slug }}>
                    Continue learning <ArrowRight className="ml-1" />
                  </Link>
                </Button>
              ) : (
                <Button variant="hero" size="xl" asChild>
                  <Link to="/courses">
                    Browse courses <ArrowRight className="ml-1" />
                  </Link>
                </Button>
              )}
              <Button variant="glow" size="xl" asChild>
                <Link to="/tutor">
                  <Play className="mr-1" /> Try the AI tutor
                </Link>
              </Button>
            </div>

            <div className="mt-12 flex flex-wrap items-center gap-8 text-sm">
              <div>
                <div className="font-display text-2xl font-bold text-foreground">
                  <CountUp to={courses.length} />
                </div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground">Courses</div>
              </div>
              <div className="h-10 w-px bg-border" />
              <div>
                <div className="font-display text-2xl font-bold text-foreground">
                  <CountUp to={totalLessons} />
                </div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground">Video lessons</div>
              </div>
              <div className="h-10 w-px bg-border" />
              <div>
                <div className="font-display text-2xl font-bold text-foreground">Free</div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground">To start learning</div>
              </div>
            </div>
          </div>

          <div className="relative lg:col-span-5">
            <div className="relative animate-float">
              <div className="absolute -inset-4 animate-glow rounded-3xl bg-gradient-primary opacity-30 blur-2xl" />
              <img
                src={heroImg}
                alt="AI-powered learning visualization"
                width={1920}
                height={1280}
                className="relative rounded-3xl border border-border/60 shadow-elegant"
              />
            </div>

            {/* Floating cards: real data when signed in */}
            <Link
              to="/courses/$slug"
              params={{ slug: card.slug }}
              className="glass absolute -left-8 top-1/4 hidden animate-float rounded-xl p-4 shadow-card transition-colors hover:border-primary/50 md:block"
              style={{ animationDelay: "1s" }}
            >
              <div className="text-xs text-muted-foreground">{snap?.next ? "Continue where you left off" : "Start here"}</div>
              <div className="mt-1 max-w-[12rem] truncate text-sm font-semibold">{card.title}</div>
              {snap?.next ? (
                <>
                  <div className="mt-2 h-1.5 w-32 overflow-hidden rounded-full bg-secondary">
                    <div className="h-full bg-gradient-primary" style={{ width: `${card.pct}%` }} />
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">{card.pct}% complete</div>
                </>
              ) : (
                <div className="mt-1 text-xs text-muted-foreground">
                  {starter.level} · {starter.lessons} lessons
                </div>
              )}
            </Link>

            <div
              className="glass absolute -right-4 bottom-8 hidden animate-float rounded-xl p-4 shadow-card md:block"
              style={{ animationDelay: "2s" }}
            >
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 animate-pulse rounded-full bg-success" />
                <div className="text-xs text-muted-foreground">{snap ? "Your streak" : "Daily streak"}</div>
              </div>
              {snap ? (
                <>
                  <div className="mt-1 font-display text-2xl font-bold">
                    {snap.streak} day{snap.streak === 1 ? "" : "s"} 🔥
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{snap.xp.toLocaleString()} XP</div>
                </>
              ) : (
                <>
                  <div className="mt-1 font-display text-lg font-bold">Learn daily 🔥</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">Earn XP for every lesson</div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}