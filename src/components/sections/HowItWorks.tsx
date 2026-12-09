import { Link } from "@tanstack/react-router";
import { ArrowRight, Award, Brain, Compass, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/site/Reveal";

const steps = [
  {
    icon: Compass,
    title: "Pick a course or path",
    desc: "Browse the catalog, or tell SkillCraft your goal and get a learning path built for you.",
  },
  {
    icon: PlayCircle,
    title: "Watch & practice",
    desc: "Short video lessons, quizzes and Code Lab challenges. Finishing a video marks the lesson complete for you.",
  },
  {
    icon: Brain,
    title: "Let the AI adapt",
    desc: "The tutor sees how you're doing, revisits weak topics and answers questions in six different modes.",
  },
  {
    icon: Award,
    title: "Earn your certificate",
    desc: "Finish every lesson and your certificate unlocks. Your streak, XP and progress live on your dashboard.",
  },
];

export function HowItWorks() {
  return (
    <section className="relative py-24">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mb-16 text-center">
          <span className="mb-3 inline-block font-mono text-xs uppercase tracking-widest text-primary">— How it works —</span>
          <h2 className="font-display text-4xl font-bold tracking-tight md:text-5xl">
            From first lesson to <span className="text-gradient">certificate</span> in four steps
          </h2>
        </Reveal>

        <div className="relative">
          <div className="absolute left-[12%] right-[12%] top-7 hidden h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent lg:block" />
          <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {steps.map((s, i) => (
              <Reveal key={s.title} delay={i * 90}>
                <div className="relative text-center lg:px-2">
                  <div className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-primary shadow-glow">
                    <s.icon className="h-6 w-6 text-primary-foreground" />
                    <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-border/60 bg-background font-mono text-[11px] font-bold text-primary">
                      {i + 1}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-xl font-bold">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>

        <Reveal className="mt-14 flex justify-center" delay={200}>
          <Button variant="hero" size="lg" asChild>
            <Link to="/courses">
              Start your first lesson <ArrowRight className="ml-1" />
            </Link>
          </Button>
        </Reveal>
      </div>
    </section>
  );
}