import { Link } from "@tanstack/react-router";
import { ArrowRight, Briefcase, CheckCircle2, GraduationCap, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/site/Reveal";

const personas = [
  {
    icon: GraduationCap,
    title: "Students & beginners",
    tagline: "Start from zero, build real skills",
    points: [
      "Python, web and JavaScript fundamentals",
      "Ask the tutor to explain anything like you're 12",
      "Quizzes to check what actually stuck",
    ],
    to: "/courses",
    cta: "Browse beginner courses",
  },
  {
    icon: Briefcase,
    title: "Career switchers",
    tagline: "Get job-ready, faster",
    points: [
      "A learning path built around your target role",
      "Mock interviews with feedback",
      "Resume scoring and sharper bullet points",
    ],
    to: "/learning-path",
    cta: "Build my learning path",
  },
  {
    icon: Rocket,
    title: "Working developers",
    tagline: "Level up and fill the gaps",
    points: [
      "System design, cloud, Docker and Kubernetes",
      "Code reviews and challenges in Code Lab",
      "Short lessons that fit around your day",
    ],
    to: "/playground",
    cta: "Try Code Lab",
  },
] as const;

export function WhoItsFor() {
  return (
    <section className="relative py-24">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mb-16 text-center">
          <span className="mb-3 inline-block font-mono text-xs uppercase tracking-widest text-primary">— Who it's for —</span>
          <h2 className="mx-auto max-w-2xl font-display text-4xl font-bold tracking-tight md:text-5xl">
            Built for <span className="text-gradient">wherever you're starting</span>
          </h2>
        </Reveal>

        <div className="grid gap-6 md:grid-cols-3">
          {personas.map((p, i) => (
            <Reveal key={p.title} delay={i * 80} className="[&>*]:h-full">
              <div className="flex flex-col rounded-2xl border border-border/60 bg-gradient-card p-7">
                <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-primary shadow-glow">
                  <p.icon className="h-5 w-5 text-primary-foreground" />
                </div>
                <h3 className="font-display text-xl font-bold">{p.title}</h3>
                <p className="mt-1 text-sm text-primary">{p.tagline}</p>
                <ul className="mt-5 flex-1 space-y-3">
                  {p.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-success" />
                      {pt}
                    </li>
                  ))}
                </ul>
                <Button variant="glow" size="sm" className="mt-6 self-start" asChild>
                  <Link to={p.to}>
                    {p.cta} <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}