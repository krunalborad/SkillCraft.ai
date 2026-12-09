import { Link } from "@tanstack/react-router";
import { Clock, Users, Star, ArrowUpRight, PlayCircle, Flame } from "lucide-react";
import type { Course } from "@/lib/courses";

const levelStyles: Record<string, string> = {
  Beginner: "border-success/30 bg-success/10 text-success",
  Intermediate: "border-warning/30 bg-warning/10 text-warning",
  Advanced: "border-accent/40 bg-accent/10 text-accent",
};

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function CourseCard({ course }: { course: Course }) {
  const isPopular = course.students >= 20000;
  const discount =
    course.price > 0 && course.originalPrice && course.originalPrice > course.price
      ? Math.round((1 - course.price / course.originalPrice) * 100)
      : 0;

  return (
    <Link
      to="/courses/$slug"
      params={{ slug: course.slug }}
      className={
        "group relative block overflow-hidden rounded-2xl bg-gradient-card border border-border/60 p-6 " +
        "transition-all duration-500 hover:border-primary/50 hover:shadow-glow hover:-translate-y-1 " +
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background " +
        "after:pointer-events-none after:absolute after:inset-0 after:-translate-x-full after:bg-gradient-to-r after:from-transparent after:via-white/[0.06] after:to-transparent after:transition-transform after:duration-1000 hover:after:translate-x-full"
      }
    >
      {/* Corner glow */}
      <div
        className={`absolute -top-20 -right-20 h-48 w-48 rounded-full bg-gradient-to-br ${course.gradient} blur-3xl opacity-60 transition-all duration-500 group-hover:opacity-100 group-hover:scale-110`}
      />

      {/* Bottom accent line that draws in on hover */}
      <div className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-gradient-primary transition-transform duration-500 group-hover:scale-x-100" />

      <div className="relative">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-primary">{course.category}</span>
            {isPopular && (
              <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-warning">
                <Flame className="h-3 w-3" /> Popular
              </span>
            )}
          </div>
          <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-border/60 text-muted-foreground transition-all duration-300 group-hover:border-transparent group-hover:bg-gradient-primary group-hover:text-primary-foreground group-hover:shadow-glow">
            <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:rotate-45" />
          </span>
        </div>

        <h3 className="font-display text-xl font-bold leading-tight mb-2 group-hover:text-gradient transition-all">
          {course.title}
        </h3>
        <p className="text-sm text-muted-foreground line-clamp-2 mb-5">{course.tagline}</p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground mb-5">
          <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{course.duration}</span>
          <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{(course.students / 1000).toFixed(1)}k</span>
          <span className="flex items-center gap-1.5"><Star className="h-3.5 w-3.5 fill-warning text-warning" />{course.rating}</span>
          <span
            className={`ml-auto rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
              levelStyles[course.level] ?? "border-border/60 bg-secondary text-muted-foreground"
            }`}
          >
            {course.level}
          </span>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-border/50">
          <div className="flex min-w-0 items-center gap-2.5 text-xs text-muted-foreground">
            <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-gradient-primary text-[10px] font-bold text-primary-foreground">
              {initials(course.instructor.name)}
            </span>
            <span className="truncate text-foreground font-medium">{course.instructor.name}</span>
          </div>
          <div className="flex-shrink-0 text-right">
            {course.price === 0 ? (
              <span className="inline-flex items-center gap-1 text-sm font-display font-bold text-success">
                <PlayCircle className="h-4 w-4" /> Free
              </span>
            ) : (
              <>
                {discount > 0 && (
                  <span className="mr-2 rounded-full bg-success/15 px-1.5 py-0.5 text-[10px] font-semibold text-success">
                    -{discount}%
                  </span>
                )}
                <span className="text-lg font-display font-bold text-primary">${course.price}</span>
                {course.originalPrice && (
                  <span className="text-xs text-muted-foreground line-through ml-1.5">${course.originalPrice}</span>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}