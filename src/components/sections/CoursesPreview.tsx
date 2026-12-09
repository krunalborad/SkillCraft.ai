import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CourseCard } from "@/components/site/CourseCard";
import { Reveal } from "@/components/site/Reveal";
import { courses, getCourse, type Course } from "@/lib/courses";

// Hand-picked starting points across web, DSA, data and AI
const FEATURED = [
  "python-from-zero",
  "web-foundations",
  "javascript-typescript-mastery",
  "mastering-data-structures",
  "applied-machine-learning",
  "generative-ai-and-llms",
];

function pickFeatured(): Course[] {
  const picked = FEATURED.map((s) => getCourse(s)).filter((c): c is Course => !!c);
  if (picked.length >= 6) return picked.slice(0, 6);
  const rest = courses.filter((c) => !picked.includes(c));
  return [...picked, ...rest].slice(0, 6);
}

export function CoursesPreview() {
  const featured = pickFeatured();

  return (
    <section className="relative py-24">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mb-12 flex flex-wrap items-end justify-between gap-6">
          <div>
            <span className="mb-3 inline-block font-mono text-xs uppercase tracking-widest text-primary">
              — Popular starting points —
            </span>
            <h2 className="max-w-xl font-display text-4xl font-bold tracking-tight md:text-5xl">
              Courses that <span className="text-gradient">don't waste your time</span>
            </h2>
            <p className="mt-3 max-w-xl text-muted-foreground">
              Short, focused video lessons with an AI tutor beside you. Pick one and be learning in two clicks.
            </p>
          </div>
          <Button variant="glow" asChild>
            <Link to="/courses">
              View all {courses.length} courses <ArrowRight />
            </Link>
          </Button>
        </Reveal>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {featured.map((c, i) => (
            <Reveal key={c.slug} delay={i * 70} className="h-full [&>*]:h-full">
              <CourseCard course={c} />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}