import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  Sparkles, Loader2, Target, BookOpen, Lightbulb, ArrowRight, Wand2,
  Check, Clock, AlertTriangle, RotateCcw, Printer, ChevronDown, Copy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { courses } from "@/lib/courses";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/learning-path")({
  head: () => ({
    meta: [
      { title: "AI Learning Path Generator — SkillCraft" },
      { name: "description", content: "Tell SkillCraft your goal and we'll generate a personalized, week-by-week action plan with tasks and hours, built around your time and skill level." },
      { property: "og:title", content: "AI Learning Path Generator — SkillCraft" },
    ],
  }),
  component: LearningPathPage,
});

type Task = { title: string; details: string; hours: number };

type Week = {
  week: number;
  phase: string;
  title: string;
  goal: string;
  hours: number;
  courseSlug: string | null;
  courseTitle: string | null;
  tasks: Task[];
  deliverable: string;
};

type PlanCourse = { slug: string; title: string; category: string; level: string; hours: number };

type Plan = {
  title: string;
  summary: string;
  totalWeeks: number;
  hoursPerWeek: number;
  totalHours: number;
  weeks: Week[];
  courses: PlanCourse[];
  gaps: string[];
  tips: string[];
};

// Response format of the older learning-path function (before the weekly-schedule upgrade)
type LegacyMilestone = { week?: number; title?: string; courseSlug?: string; focus?: string; project?: string };
type LegacyPlan = {
  title?: string;
  summary?: string;
  weeks?: number;
  milestones: LegacyMilestone[];
  tips?: string[];
};

type SavedState = { plan: Plan; completed: string[]; goal: string; legacy?: boolean };

const STORAGE_KEY = "skillcraft:learning-path:v2";
const MAX_GOAL = 600;

const EXAMPLES = [
  "Build and launch a startup MVP in 2 months",
  "Land a frontend engineer job in 3 months",
  "Become an ML engineer from scratch",
  "Pass FAANG system design interviews",
];

const DURATIONS: { value: string; label: string }[] = [
  { value: "auto", label: "Let AI decide" },
  { value: "4", label: "4 weeks (1 month)" },
  { value: "6", label: "6 weeks" },
  { value: "8", label: "8 weeks (2 months)" },
  { value: "12", label: "12 weeks (3 months)" },
  { value: "16", label: "16 weeks (4 months)" },
  { value: "24", label: "24 weeks (6 months)" },
];

const taskKey = (wi: number, ti: number) => `${wi}:${ti}`;

async function readFunctionError(error: unknown): Promise<string> {
  try {
    const res = (error as { context?: Response }).context;
    if (res && typeof res.json === "function") {
      const body = await res.json();
      if (body?.error) return String(body.error);
    }
  } catch {
    /* fall through */
  }
  return error instanceof Error && error.message ? error.message : "Something went wrong. Please try again.";
}

/**
 * Accepts the response of the new function (weeks with tasks) and, as a fallback,
 * the older one (milestones), so the page works either way.
 */
function normalizePlan(raw: unknown, hoursPerWeek: number): { plan: Plan; legacy: boolean } | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;

  // New format
  if (Array.isArray(r.weeks) && r.weeks.length > 0 && Array.isArray((r.weeks[0] as Week)?.tasks)) {
    const p = r as unknown as Plan;
    return {
      plan: { ...p, gaps: p.gaps ?? [], tips: p.tips ?? [], courses: p.courses ?? [] },
      legacy: false,
    };
  }

  // Old format: convert each milestone into a simple week with two tasks
  if (Array.isArray(r.milestones) && r.milestones.length > 0) {
    const old = r as unknown as LegacyPlan;
    const study = Math.max(0.5, Math.round(hoursPerWeek * 0.6 * 2) / 2);
    const build = Math.max(0.5, hoursPerWeek - study);

    const weeks: Week[] = old.milestones.map((m, i) => {
      const course = courses.find((c) => c.slug === m.courseSlug);
      return {
        week: i + 1,
        phase: "Course",
        title: m.title ?? `Week ${i + 1}`,
        goal: m.focus ?? "",
        hours: hoursPerWeek,
        courseSlug: course ? course.slug : null,
        courseTitle: course ? course.title : null,
        tasks: [
          { title: course ? `Study: ${course.title}` : "Study the material", details: m.focus ?? "Work through this week's topic.", hours: study },
          { title: "Build the project", details: m.project ?? "Apply what you learned in a small project.", hours: build },
        ],
        deliverable: m.project ?? "A small working project",
      };
    });

    return {
      plan: {
        title: old.title ?? "Your learning plan",
        summary: old.summary ?? "",
        totalWeeks: weeks.length,
        hoursPerWeek,
        totalHours: weeks.length * hoursPerWeek,
        weeks,
        courses: [],
        gaps: [],
        tips: old.tips ?? [],
      },
      legacy: true,
    };
  }

  return null;
}

function planToMarkdown(plan: Plan): string {
  const lines: string[] = [
    `# ${plan.title}`,
    "",
    plan.summary,
    "",
    `${plan.totalWeeks} weeks · ${plan.hoursPerWeek}h/week · ${plan.totalHours}h total`,
    "",
  ];
  plan.weeks.forEach((w) => {
    lines.push(`## Week ${w.week}: ${w.title} (${w.phase}, ${w.hours}h)`, `Goal: ${w.goal}`, "");
    w.tasks.forEach((t) => lines.push(`- [ ] ${t.title} (${t.hours}h): ${t.details}`));
    lines.push("", `Deliverable: ${w.deliverable}`, "");
  });
  if (plan.gaps.length) {
    lines.push("## Not covered by SkillCraft courses", ...plan.gaps.map((g) => `- ${g}`), "");
  }
  if (plan.tips.length) {
    lines.push("## Tips", ...plan.tips.map((t) => `- ${t}`), "");
  }
  return lines.join("\n");
}

function LearningPathPage() {
  const [goal, setGoal] = useState("");
  const [hoursPerWeek, setHoursPerWeek] = useState("8");
  const [currentLevel, setCurrentLevel] = useState("Beginner");
  const [duration, setDuration] = useState("auto");
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [legacy, setLegacy] = useState(false);
  const [completed, setCompleted] = useState<string[]>([]);
  const [collapsed, setCollapsed] = useState<number[]>([]);
  const resultRef = useRef<HTMLDivElement>(null);

  // Restore the last saved plan
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as SavedState;
      if (Array.isArray(saved?.plan?.weeks) && saved.plan.weeks.length > 0) {
        setPlan(saved.plan);
        setLegacy(!!saved.legacy);
        setCompleted(Array.isArray(saved.completed) ? saved.completed : []);
        setGoal(saved.goal ?? "");
      }
    } catch {
      /* ignore corrupt storage */
    }
  }, []);

  // Persist plan + progress
  useEffect(() => {
    if (!plan) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ plan, completed, goal, legacy } satisfies SavedState));
    } catch {
      /* storage may be unavailable */
    }
  }, [plan, completed, goal, legacy]);

  const onGenerate = async () => {
    if (goal.trim().length < 5) {
      toast.error("Tell us what you want to learn or build");
      return;
    }
    setLoading(true);
    setPlan(null);
    setLegacy(false);
    setCompleted([]);
    setCollapsed([]);
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    try {
      const { data, error } = await supabase.functions.invoke("learning-path", {
        body: {
          goal: goal.trim(),
          hoursPerWeek,
          currentLevel,
          durationWeeks: duration === "auto" ? null : Number(duration),
        },
      });
      if (error) throw new Error(await readFunctionError(error));
      if (data?.error) throw new Error(data.error);

      const normalized = normalizePlan(data?.plan, Number(hoursPerWeek));
      if (!normalized) {
        throw new Error("The server sent an unexpected response. Please redeploy the learning-path function and try again.");
      }
      if (normalized.legacy) {
        // Developer-only hint (visible in the browser console, not on the page)
        console.warn("learning-path: server returned the old response format. Redeploy the learning-path edge function.");
      }
      setPlan(normalized.plan);
      setLegacy(normalized.legacy);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const weekDone = (wi: number) =>
    !!plan && plan.weeks[wi].tasks.every((_, ti) => completed.includes(taskKey(wi, ti)));

  const toggleTask = (wi: number, ti: number) => {
    const k = taskKey(wi, ti);
    setCompleted((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));
  };

  const toggleWeek = (wi: number) => {
    if (!plan) return;
    const keys = plan.weeks[wi].tasks.map((_, ti) => taskKey(wi, ti));
    setCompleted((prev) =>
      keys.every((k) => prev.includes(k)) ? prev.filter((x) => !keys.includes(x)) : [...new Set([...prev, ...keys])],
    );
  };

  const toggleCollapse = (wi: number) =>
    setCollapsed((prev) => (prev.includes(wi) ? prev.filter((x) => x !== wi) : [...prev, wi]));

  const startOver = () => {
    setPlan(null);
    setLegacy(false);
    setCompleted([]);
    setCollapsed([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const copyPlan = async () => {
    if (!plan) return;
    try {
      await navigator.clipboard.writeText(planToMarkdown(plan));
      toast.success("Plan copied. Paste it into Notion, Docs or a message.");
    } catch {
      toast.error("Couldn't copy the plan");
    }
  };

  const totalTasks = plan ? plan.weeks.reduce((a, w) => a + w.tasks.length, 0) : 0;
  const progress = totalTasks ? Math.round((completed.length / totalTasks) * 100) : 0;
  const doneWeeks = plan ? plan.weeks.filter((_, wi) => weekDone(wi)).length : 0;
  const nextWeek = plan ? plan.weeks.findIndex((_, wi) => !weekDone(wi)) : -1;
  const allCollapsed = !!plan && collapsed.length === plan.weeks.length;

  return (
    <div className="relative">
      <div className="absolute -top-40 left-1/2 -translate-x-1/2 h-[40rem] w-[60rem] rounded-full bg-gradient-primary blur-[140px] opacity-20 pointer-events-none print:hidden" />

      <section className="relative pt-16 pb-10 print:hidden">
        <div className="mx-auto max-w-5xl px-6 text-center">
          <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-primary mb-4">
            <Wand2 className="h-3.5 w-3.5" /> AI feature
          </span>
          <h1 className="font-display text-5xl md:text-6xl font-bold tracking-tighter">
            Your <span className="text-gradient">personal roadmap</span>, generated.
          </h1>
          <p className="mt-5 max-w-2xl mx-auto text-lg text-muted-foreground">
            Tell SkillCraft what you want to achieve. We'll build a week-by-week plan with specific tasks and hours, tailored to your time and skill.
          </p>
        </div>
      </section>

      <section className="pb-12 print:hidden">
        <div className="mx-auto max-w-3xl px-6">
          <div className="rounded-3xl bg-gradient-card border border-border/60 p-6 md:p-8 shadow-elegant">
            <div className="flex items-baseline justify-between mb-2">
              <label htmlFor="goal" className="block text-xs font-mono uppercase tracking-widest text-muted-foreground">
                What do you want to achieve?
              </label>
              <span className={`text-xs ${goal.length > MAX_GOAL - 50 ? "text-warning" : "text-muted-foreground"}`}>
                {goal.length}/{MAX_GOAL}
              </span>
            </div>
            <textarea
              id="goal"
              value={goal}
              maxLength={MAX_GOAL}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g., Build and launch a SaaS MVP in 2 months. I know React basics and want a weekly schedule of exactly what to do."
              rows={4}
              className="w-full bg-input border border-border/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary/60 resize-none"
            />
            <p className="mt-2 text-xs text-muted-foreground">
              More context gives a better plan: your idea, what you already know, and your deadline.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setGoal(ex)}
                  className="text-xs px-3 py-1.5 rounded-full border border-border/60 text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors"
                >
                  {ex}
                </button>
              ))}
            </div>

            <div className="mt-6 grid sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="duration" className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
                  Timeline
                </label>
                <select
                  id="duration"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="w-full bg-input border border-border/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary/60"
                >
                  {DURATIONS.map((d) => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="hours" className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
                  Hours per week
                </label>
                <select
                  id="hours"
                  value={hoursPerWeek}
                  onChange={(e) => setHoursPerWeek(e.target.value)}
                  className="w-full bg-input border border-border/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary/60"
                >
                  {["3", "5", "8", "12", "20"].map((h) => (
                    <option key={h} value={h}>{h} hours</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="level" className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
                  Current level
                </label>
                <select
                  id="level"
                  value={currentLevel}
                  onChange={(e) => setCurrentLevel(e.target.value)}
                  className="w-full bg-input border border-border/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary/60"
                >
                  {["Complete beginner", "Beginner", "Intermediate", "Advanced"].map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              If you pick a timeline, it overrides any deadline mentioned in your goal.
            </p>

            <Button variant="hero" size="lg" className="w-full mt-6" onClick={onGenerate} disabled={loading}>
              {loading ? (
                <><Loader2 className="mr-2 animate-spin" />Crafting your plan… this takes about 20 seconds</>
              ) : plan ? (
                <><RotateCcw className="mr-2" />Regenerate my path</>
              ) : (
                <><Sparkles className="mr-2" />Generate my path</>
              )}
            </Button>
          </div>
        </div>
      </section>

      <div ref={resultRef} className="scroll-mt-24" />

      {/* Loading skeletons */}
      {loading && (
        <section className="pb-24" aria-busy="true" aria-live="polite">
          <div className="mx-auto max-w-5xl px-6 space-y-4">
            <div className="rounded-3xl border border-border/60 p-8 animate-pulse">
              <div className="h-3 w-32 rounded bg-muted mb-4" />
              <div className="h-8 w-2/3 rounded bg-muted mb-3" />
              <div className="h-4 w-full rounded bg-muted" />
            </div>
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-2xl border border-border/60 p-6 animate-pulse flex gap-4">
                <div className="h-12 w-12 rounded-xl bg-muted flex-shrink-0" />
                <div className="flex-1 space-y-3">
                  <div className="h-5 w-1/2 rounded bg-muted" />
                  <div className="h-4 w-3/4 rounded bg-muted" />
                  <div className="h-4 w-2/3 rounded bg-muted" />
                  <div className="h-4 w-1/3 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {plan && !loading && (
        <section className="pb-24">
          <div className="mx-auto max-w-5xl px-6">
            {/* Summary */}
            <div className="rounded-3xl bg-gradient-card border border-primary/30 p-6 md:p-8 shadow-glow mb-8">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono uppercase tracking-widest text-primary mb-3">
                <span className="inline-flex items-center gap-2"><Target className="h-3.5 w-3.5" /> Your {plan.totalWeeks}-week plan</span>
                <span className="inline-flex items-center gap-2 text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" /> {plan.totalHours}h total at {plan.hoursPerWeek}h/week
                </span>
              </div>
              <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight">{plan.title}</h2>
              <p className="mt-3 text-muted-foreground leading-relaxed">{plan.summary}</p>

              <div className="mt-6">
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
                  <span>
                    {completed.length} of {totalTasks} tasks done · {doneWeeks} of {plan.weeks.length} weeks complete
                  </span>
                  <span className="font-medium text-foreground">{progress}%</span>
                </div>
                <div
                  className="h-2 rounded-full bg-muted overflow-hidden"
                  role="progressbar"
                  aria-valuenow={progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Plan progress"
                >
                  <div className="h-full bg-gradient-primary transition-all duration-500" style={{ width: `${progress}%` }} />
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-2 print:hidden">
                <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
                  <Printer className="mr-2 h-4 w-4" />Print or save as PDF
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={copyPlan}>
                  <Copy className="mr-2 h-4 w-4" />Copy plan
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCollapsed(allCollapsed ? [] : plan.weeks.map((_, i) => i))}
                >
                  <ChevronDown className={`mr-2 h-4 w-4 transition-transform ${allCollapsed ? "-rotate-90" : ""}`} />
                  {allCollapsed ? "Expand all weeks" : "Collapse all weeks"}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={startOver}>
                  <RotateCcw className="mr-2 h-4 w-4" />Start over
                </Button>
              </div>
            </div>

            {/* Weekly schedule */}
            <ol className="space-y-4">
              {plan.weeks.map((w, wi) => {
                const done = weekDone(wi);
                const isNext = wi === nextWeek;
                const isCollapsed = collapsed.includes(wi);
                const course = w.courseSlug ? courses.find((c) => c.slug === w.courseSlug) : undefined;
                const tasksDone = w.tasks.filter((_, ti) => completed.includes(taskKey(wi, ti))).length;

                return (
                  <li
                    key={w.week}
                    className={`rounded-2xl bg-gradient-card border p-6 transition-colors ${
                      done ? "border-primary/40 opacity-80" : isNext ? "border-primary/50" : "border-border/60 hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-primary text-primary-foreground font-display font-bold flex-shrink-0">
                        {done ? <Check className="h-5 w-5" /> : `W${w.week}`}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">Week {w.week}</span>
                          <span className="rounded-full border border-border/60 px-2 py-0.5">{w.phase}</span>
                          <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{w.hours}h</span>
                          <span>{tasksDone}/{w.tasks.length} tasks</span>
                          {isNext && <span className="rounded-full bg-primary/15 text-primary px-2 py-0.5">Up next</span>}
                        </div>
                        <h3 className={`font-display text-xl font-bold mt-1 ${done ? "line-through decoration-1" : ""}`}>{w.title}</h3>
                        <p className="text-sm text-muted-foreground mt-1">{w.goal}</p>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleCollapse(wi)}
                        aria-expanded={!isCollapsed}
                        aria-label={isCollapsed ? `Expand week ${w.week}` : `Collapse week ${w.week}`}
                        className="p-1 text-muted-foreground hover:text-foreground print:hidden"
                      >
                        <ChevronDown className={`h-5 w-5 transition-transform ${isCollapsed ? "-rotate-90" : ""}`} />
                      </button>
                    </div>

                    {!isCollapsed && (
                      <div className="mt-5 sm:pl-16">
                        <ul className="space-y-3">
                          {w.tasks.map((t, ti) => {
                            const checked = completed.includes(taskKey(wi, ti));
                            const id = `task-${wi}-${ti}`;
                            return (
                              <li key={ti} className="flex items-start gap-3">
                                <input
                                  id={id}
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleTask(wi, ti)}
                                  className="mt-1 h-4 w-4 flex-shrink-0 accent-[hsl(var(--primary))] print:hidden"
                                />
                                <label htmlFor={id} className="flex-1 min-w-0 cursor-pointer">
                                  <span className={`block text-sm font-medium ${checked ? "line-through text-muted-foreground" : ""}`}>
                                    {t.title}
                                  </span>
                                  <span className="block text-sm text-muted-foreground mt-0.5">{t.details}</span>
                                </label>
                                <span className="text-xs text-muted-foreground whitespace-nowrap mt-0.5">{t.hours}h</span>
                              </li>
                            );
                          })}
                        </ul>

                        {course && (
                          <Link
                            to="/courses/$slug/watch"
                            params={{ slug: course.slug }}
                            className="mt-5 inline-flex items-center gap-2 text-sm rounded-lg glass border-border/60 px-3 py-2 hover:border-primary/50 transition-colors print:hidden"
                          >
                            <BookOpen className="h-4 w-4 text-primary" />
                            <span className="font-medium">{done ? "Review" : "Study"}: {course.title}</span>
                            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          </Link>
                        )}

                        <div className="mt-5 flex items-start gap-2 text-sm">
                          <Lightbulb className="h-4 w-4 text-warning flex-shrink-0 mt-0.5" />
                          <span className="text-muted-foreground">
                            <span className="text-foreground font-medium">Deliverable:</span> {w.deliverable}
                          </span>
                        </div>

                        <label className="mt-4 inline-flex items-center gap-2 text-sm cursor-pointer select-none print:hidden">
                          <input
                            type="checkbox"
                            checked={done}
                            onChange={() => toggleWeek(wi)}
                            className="h-4 w-4 accent-[hsl(var(--primary))]"
                          />
                          <span className="text-muted-foreground">Mark whole week done</span>
                        </label>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>

            {/* Recommended courses */}
            {plan.courses?.length > 0 && (
              <div className="mt-10 rounded-2xl glass border-border/60 p-6">
                <div className="flex items-center gap-2 mb-4">
                  <BookOpen className="h-4 w-4 text-primary" />
                  <span className="font-display font-bold">SkillCraft courses in this plan</span>
                </div>
                <ul className="grid sm:grid-cols-2 gap-3">
                  {plan.courses.map((c) => {
                    const exists = courses.some((x) => x.slug === c.slug);
                    const body = (
                      <>
                        <span className="block text-sm font-medium">{c.title}</span>
                        <span className="block text-xs text-muted-foreground mt-0.5">
                          {c.category} · {c.level} · {c.hours}h
                        </span>
                      </>
                    );
                    return (
                      <li key={c.slug}>
                        {exists ? (
                          <Link
                            to="/courses/$slug/watch"
                            params={{ slug: c.slug }}
                            className="block rounded-xl border border-border/60 px-4 py-3 hover:border-primary/50 transition-colors"
                          >
                            {body}
                          </Link>
                        ) : (
                          <div className="rounded-xl border border-border/60 px-4 py-3">{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Gaps */}
            {plan.gaps?.length > 0 && (
              <div className="mt-6 rounded-2xl border border-warning/40 bg-warning/5 p-6">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="h-4 w-4 text-warning" />
                  <span className="font-display font-bold">Not covered by our courses yet</span>
                </div>
                <p className="text-sm text-muted-foreground mb-3">
                  Your goal also needs these skills. The weekly tasks include time to learn them from free docs and tutorials.
                </p>
                <ul className="space-y-2">
                  {plan.gaps.map((g, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <span className="text-warning mt-1">•</span><span>{g}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Tips */}
            {plan.tips?.length > 0 && (
              <div className="mt-6 rounded-2xl glass border-border/60 p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span className="font-display font-bold">SkillCraft's tips for you</span>
                </div>
                <ul className="space-y-2">
                  {plan.tips.map((t, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <span className="text-primary mt-1">→</span><span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}