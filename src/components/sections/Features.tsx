import { Link } from "@tanstack/react-router";
import { ArrowRight, Award, Brain, Code2, MessageSquare, Target, Briefcase } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";

const features = [
  {
    icon: Brain,
    title: "Adaptive learning paths",
    desc: "Tell us your goal and current level. SkillCraft builds a path and keeps it in step with your progress.",
    to: "/learning-path",
    cta: "Build my path",
  },
  {
    icon: MessageSquare,
    title: "AI tutor with six modes",
    desc: "Explain concepts, debug code, plan your study, practice interviews, or get quizzed. Chats are saved so you can pick them up later.",
    to: "/tutor",
    cta: "Ask the tutor",
  },
  {
    icon: Target,
    title: "Quizzes that find weak spots",
    desc: "AI-generated quizzes on any topic. Your results shape what the tutor revisits with you.",
    to: "/quiz",
    cta: "Take a quiz",
  },
  {
    icon: Code2,
    title: "Code Lab",
    desc: "Get a senior-level review of your code, or solve fresh challenges generated on demand and earn XP.",
    to: "/playground",
    cta: "Open Code Lab",
  },
  {
    icon: Briefcase,
    title: "Career toolkit",
    desc: "Practice with mock interviews and sharpen your resume with ATS scoring and impact-focused bullets.",
    to: "/resume",
    cta: "Improve my resume",
  },
  {
    icon: Award,
    title: "Progress & certificates",
    desc: "Watch time, streaks and XP on your dashboard. Finish a course and its certificate unlocks automatically.",
    to: "/dashboard",
    cta: "See my progress",
  },
] as const;

export function Features() {
  return (
    <section className="relative py-24">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mx-auto mb-16 max-w-2xl text-center">
          <span className="mb-4 inline-block font-mono text-xs uppercase tracking-widest text-primary">
            — What makes SkillCraft different —
          </span>
          <h2 className="font-display text-4xl font-bold tracking-tight md:text-5xl">
            Learn, practice and get hired — <span className="text-gradient">in one place</span>
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Six tools that work together, so what you watch turns into skills you can show.
          </p>
        </Reveal>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => (
            <Reveal key={f.title} delay={Math.min(i, 5) * 70} className="[&>*]:h-full">
              <Link
                to={f.to}
                className="group relative block overflow-hidden rounded-2xl border border-border/60 bg-gradient-card p-7 transition-all hover:-translate-y-1 hover:border-primary/40"
              >
                <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-primary/10 opacity-0 blur-2xl transition-opacity group-hover:opacity-100" />
                <div className="relative">
                  <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-primary shadow-glow">
                    <f.icon className="h-5 w-5 text-primary-foreground" />
                  </div>
                  <h3 className="mb-2 font-display text-lg font-bold">{f.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                    {f.cta}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}