import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { RotateCcw, Search, SearchX, X } from "lucide-react";
import { CourseCard } from "@/components/site/CourseCard";
import { courses } from "@/lib/courses";

export const Route = createFileRoute("/courses/")({
  head: () => ({
    meta: [
      { title: "All Courses — SkillCraft" },
      { name: "description", content: "Browse adaptive, AI-personalized courses on CS, web development, machine learning, system design, and product." },
      { property: "og:title", content: "All Courses — SkillCraft" },
      { property: "og:description", content: "Adaptive, AI-personalized courses for engineers, designers, and builders." },
    ],
  }),
  component: CoursesPage,
});

// Preferred order for the chips. Any category found in your courses
// but not listed here is added automatically at the end.
const preferredOrder = [
  "Algorithms",
  "Full-Stack",
  "Frontend",
  "Python",
  "Machine Learning",
  "Data Science",
  "System Design",
  "Cloud / AWS",
  "UI/UX Design",
  "Git & Workflow",
];

const levels = ["All levels", "Beginner", "Intermediate", "Advanced"] as const;

function CoursesPage() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [level, setLevel] = useState<(typeof levels)[number]>("All levels");

  // Build the chips from the real course data, so no course is ever hidden
  const categories = useMemo(() => {
    const present = Array.from(new Set(courses.map((c) => c.category)));
    const ordered = [
      ...preferredOrder.filter((c) => present.includes(c)),
      ...present.filter((c) => !preferredOrder.includes(c)),
    ];
    return ["All", ...ordered];
  }, []);

  const counts = useMemo(() => {
    const map: Record<string, number> = { All: courses.length };
    courses.forEach((c) => {
      map[c.category] = (map[c.category] ?? 0) + 1;
    });
    return map;
  }, []);

  const filtered = useMemo(() => {
    return courses.filter((c) => {
      const matchesCat = cat === "All" || c.category === cat;
      const matchesLevel = level === "All levels" || c.level === level;
      const matchesQ = !q || (c.title + c.tagline + c.tags.join(" ")).toLowerCase().includes(q.toLowerCase());
      return matchesCat && matchesLevel && matchesQ;
    });
  }, [q, cat, level]);

  const hasFilters = q !== "" || cat !== "All" || level !== "All levels";
  const resetFilters = () => {
    setQ("");
    setCat("All");
    setLevel("All levels");
  };

  return (
    <div className="relative">
      <section className="pt-16 pb-10">
        <div className="mx-auto max-w-7xl px-6">
          <span className="inline-block text-xs font-mono uppercase tracking-widest text-primary mb-4 animate-fade-up">
            — Course catalog —
          </span>
          <h1
            className="font-display text-5xl md:text-6xl font-bold tracking-tighter max-w-3xl animate-fade-up"
            style={{ animationDelay: "80ms" }}
          >
            Pick a path. <span className="text-gradient-animated">We'll personalize the rest.</span>
          </h1>
          <p
            className="mt-6 max-w-2xl text-lg text-muted-foreground animate-fade-up"
            style={{ animationDelay: "160ms" }}
          >
            {courses.length} courses, all adaptive, all project-based. Filter by what you want to build next.
          </p>

          <div className="mt-10 space-y-5 animate-fade-up" style={{ animationDelay: "240ms" }}>
            <div className="flex flex-col sm:flex-row gap-3 items-stretch">
              <div className="group relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground transition-colors group-focus-within:text-primary" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search courses, topics, instructors..."
                  className="w-full bg-input border border-border/60 rounded-xl pl-11 pr-10 py-3 text-sm transition-all focus:outline-none focus:border-primary/60 focus:ring-4 focus:ring-primary/10"
                />
                {q && (
                  <button
                    onClick={() => setQ("")}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="flex gap-1 p-1 rounded-xl border border-border/60 bg-input/50 overflow-x-auto">
                {levels.map((l) => (
                  <button
                    key={l}
                    onClick={() => setLevel(l)}
                    aria-pressed={level === l}
                    className={`px-3 py-2 rounded-lg text-xs font-medium transition-all duration-300 whitespace-nowrap ${
                      level === l
                        ? "bg-primary/15 text-primary shadow-sm"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <button
                  key={c}
                  onClick={() => setCat(c)}
                  aria-pressed={cat === c}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-all duration-300 hover:-translate-y-0.5 ${
                    cat === c
                      ? "border-primary/60 bg-primary/10 text-primary shadow-glow"
                      : "border-border/60 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  }`}
                >
                  {c}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono leading-none ${
                      cat === c ? "bg-primary/20 text-primary" : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {counts[c] ?? 0}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground" aria-live="polite">
              <span>
                Showing <span className="text-foreground font-medium">{filtered.length}</span> of {courses.length} courses
              </span>
              {hasFilters && (
                <button
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-full border border-border/60 px-2.5 py-1 text-primary transition-colors hover:border-primary/50 hover:bg-primary/10"
                >
                  <RotateCcw className="h-3 w-3" />
                  Clear filters
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="pb-24">
        <div className="mx-auto max-w-7xl px-6">
          {filtered.length === 0 ? (
            <div className="mx-auto max-w-md text-center py-20 animate-scale-in">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
                <SearchX className="h-6 w-6" />
              </div>
              <h2 className="mt-5 font-display text-xl font-bold">No courses match</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Try a different search or remove a filter to see more courses.
              </p>
              <button
                onClick={resetFilters}
                className="mt-6 inline-flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-medium text-primary transition-all hover:bg-primary/20 hover:-translate-y-0.5"
              >
                <RotateCcw className="h-4 w-4" />
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((c, i) => (
                <div
                  key={`${cat}-${level}-${i}-${c.slug}`}
                  className="animate-fade-up [&>*]:h-full"
                  style={{ animationDelay: `${Math.min(i, 12) * 60}ms` }}
                >
                  <CourseCard course={c} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}