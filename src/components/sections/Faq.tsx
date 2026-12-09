import { Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { courses } from "@/lib/courses";

const faqs = [
  {
    q: "Is SkillCraft free?",
    a: (
      <>
        Every course in the catalog is free to watch. See the{" "}
        <Link to="/pricing" className="text-primary underline underline-offset-2">
          pricing page
        </Link>{" "}
        for the latest details.
      </>
    ),
  },
  {
    q: "Do I need an account?",
    a: "You can watch lessons without one and your progress is kept in your browser. A free account unlocks the AI tutor, XP, streaks, saved chats, certificates and progress that follows you across devices.",
  },
  {
    q: "How does the AI tutor personalize its help?",
    a: "When you're signed in, the tutor can use your XP and recent quiz results to revisit topics you struggled with. It has six modes: ask anything, explain, debug code, study plan, interview prep and quiz me.",
  },
  {
    q: "How do certificates work?",
    a: "Finish every lesson in a course and its certificate unlocks automatically. A lesson counts as complete when you watch most of the video, or when you mark it yourself.",
  },
  {
    q: "Can the AI be wrong?",
    a: "Yes. The tutor and code reviewer are very useful, but they can make mistakes. Double-check anything critical against official documentation.",
  },
  {
    q: "What can I learn here?",
    a: `${courses.length} courses across web development, data, AI and machine learning, cloud, security, mobile, DevOps and computer science fundamentals, plus quizzes, Code Lab, mock interviews and resume tools.`,
  },
];

export function Faq() {
  return (
    <section className="relative py-24">
      <div className="mx-auto max-w-3xl px-6">
        <Reveal className="mb-12 text-center">
          <span className="mb-3 inline-block font-mono text-xs uppercase tracking-widest text-primary">— FAQ —</span>
          <h2 className="font-display text-4xl font-bold tracking-tight md:text-5xl">
            Questions, <span className="text-gradient">answered</span>
          </h2>
        </Reveal>

        <Reveal className="space-y-3" delay={80}>
          {faqs.map((f) => (
            <details
              key={f.q}
              className="group overflow-hidden rounded-xl border border-border/60 bg-gradient-card [&[open]_.chev]:rotate-180"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 font-display font-semibold">
                {f.q}
                <ChevronDown className="chev h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform" />
              </summary>
              <div className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground">{f.a}</div>
            </details>
          ))}
        </Reveal>
      </div>
    </section>
  );
}