import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Loader2, FileText, Sparkles, Copy, Gauge, ListChecks, Upload, Check, X, ArrowRight, TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { writeResumeSummary, improveBullets, scoreResume } from "@/lib/career.functions";
import type { ResumeScore } from "@/lib/career.functions";
import { extractResumeText, ACCEPTED, MAX_FILE_MB } from "@/lib/resume-file";

export const Route = createFileRoute("/resume")({
  head: () => ({
    meta: [
      { title: "AI Resume Builder — SkillCraft" },
      {
        name: "description",
        content: "Write ATS-friendly resume summaries, rewrite bullet points with measurable impact, and score your resume against any job description.",
      },
      { property: "og:title", content: "AI Resume Builder — SkillCraft" },
      { property: "og:description", content: "Summaries, impact bullets and an instant ATS score for your resume." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResumePage,
});

const TABS = [
  { id: "summary", label: "Summary writer", icon: Sparkles },
  { id: "bullets", label: "Impact bullets", icon: ListChecks },
  { id: "score", label: "ATS score", icon: Gauge },
] as const;

type TabId = (typeof TABS)[number]["id"];

const TONES = ["confident", "concise", "creative", "formal"];
const LEVELS = ["student or fresher", "junior (0-2 years)", "mid-level (3-6 years)", "senior (7+ years)", "career changer"];
const ROLES = [
  "Frontend Engineer",
  "Backend Engineer",
  "Full-Stack Engineer",
  "Data Analyst",
  "Machine Learning Engineer",
  "DevOps Engineer",
  "Product Designer",
  "QA Engineer",
];

// These match the limits enforced on the server.
const LIMITS = { skills: 400, experience: 1500, bullets: 4000, bulletLines: 8, resume: 12000, jd: 4000 };

const DRAFT_KEY = "skillcraft:resume:draft:v1";
const SCORE_HISTORY_KEY = "skillcraft:resume:scores:v1";

type ScoreEntry = { score: number; at: string };

/* ----------------------------- helpers ----------------------------- */

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard");
  } catch {
    toast.error("Couldn't copy. Select the text and copy it manually.");
  }
}

/** Replaces email addresses and phone numbers before the text is sent to the AI. */
function redactContact(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/\+?\d[\d ().-]{7,}\d/g, (m) => {
      const digits = m.replace(/\D/g, "").length;
      return digits >= 9 && digits <= 15 ? "[phone]" : m;
    });
}

function loadScoreHistory(): ScoreEntry[] {
  try {
    const raw = localStorage.getItem(SCORE_HISTORY_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((e) => typeof e?.score === "number" && typeof e?.at === "string") : [];
  } catch {
    return [];
  }
}

function saveScoreHistory(list: ScoreEntry[]) {
  try {
    localStorage.setItem(SCORE_HISTORY_KEY, JSON.stringify(list.slice(-10)));
  } catch {
    /* storage may be unavailable */
  }
}

/* ---------------------------- small parts ---------------------------- */

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
        active
          ? "border-primary bg-primary/10 text-foreground"
          : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function Counter({ value, max }: { value: number; max: number }) {
  return (
    <span className={`text-xs ${value > max ? "text-red-400" : "text-muted-foreground"}`}>
      {value.toLocaleString()}/{max.toLocaleString()}
    </span>
  );
}

/** Highlights [placeholders] such as [X%] so the user knows to fill in real numbers. */
function WithPlaceholders({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\[[^\]]{1,30}\])/g).map((part, i) =>
        /^\[[^\]]{1,30}\]$/.test(part) ? (
          <span key={i} className="rounded bg-warning/15 px-1 text-warning">{part}</span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

function RoleField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <Input
        id={id}
        className="mt-2"
        maxLength={80}
        placeholder="e.g. Frontend Engineer, or type your own"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="mt-2 flex flex-wrap gap-2">
        {ROLES.map((r) => (
          <Chip key={r} active={value === r} onClick={() => onChange(r)}>
            {r}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const color = score >= 75 ? "text-green-400" : score >= 55 ? "text-yellow-400" : "text-red-400";
  return (
    <div className="relative h-36 w-36 flex-shrink-0" role="img" aria-label={`Score ${score} out of 100`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-muted" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          className={`${color} stroke-current transition-all duration-700`}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - score / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-4xl font-bold">{score}</span>
        <span className="text-xs text-muted-foreground">out of 100</span>
      </div>
    </div>
  );
}

/* ------------------------------- page ------------------------------- */

function ResumePage() {
  const summaryFn = useServerFn(writeResumeSummary);
  const bulletsFn = useServerFn(improveBullets);
  const scoreFn = useServerFn(scoreResume);

  const [tab, setTab] = useState<TabId>("summary");
  const [busy, setBusy] = useState<TabId | null>(null);

  // shared by summary + bullets
  const [role, setRole] = useState(ROLES[0]);

  // summary
  const [tone, setTone] = useState(TONES[0]);
  const [level, setLevel] = useState("");
  const [skills, setSkills] = useState("");
  const [experience, setExperience] = useState("");
  const [summaries, setSummaries] = useState<string[]>([]);

  // bullets
  const [rawBullets, setRawBullets] = useState("");
  const [bullets, setBullets] = useState<{ original: string; improved: string }[]>([]);

  // score
  const [resume, setResume] = useState("");
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [scoreRole, setScoreRole] = useState("");
  const [jd, setJd] = useState("");
  const [hideContact, setHideContact] = useState(true);
  const [score, setScore] = useState<ResumeScore | null>(null);
  const [previous, setPrevious] = useState<ScoreEntry | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // Restore drafts (resume and job text are intentionally not saved)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Record<string, unknown>;
      if (typeof d.role === "string") setRole(d.role);
      if (typeof d.tone === "string") setTone(d.tone);
      if (typeof d.level === "string") setLevel(d.level);
      if (typeof d.skills === "string") setSkills(d.skills);
      if (typeof d.experience === "string") setExperience(d.experience);
      if (typeof d.rawBullets === "string") setRawBullets(d.rawBullets);
    } catch {
      /* ignore corrupt draft */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ role, tone, level, skills, experience, rawBullets }));
    } catch {
      /* ignore */
    }
  }, [role, tone, level, skills, experience, rawBullets]);

  useEffect(() => {
    if (score) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [score]);

  const run = async (id: TabId, fn: () => Promise<void>) => {
    setBusy(id);
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  };

  const loadFile = async (f: File) => {
    setParsing(true);
    try {
      const text = await extractResumeText(f);
      setResume(text);
      setFileName(f.name);
      setScore(null);
      toast.success("Resume loaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't read that file");
    } finally {
      setParsing(false);
    }
  };

  const onSummary = () =>
    run("summary", async () => {
      const r = await summaryFn({ data: { role: role.trim(), skills, experience, tone, level: level || undefined } });
      setSummaries(r.summaries);
    });

  const onBullets = () =>
    run("bullets", async () => {
      const r = await bulletsFn({ data: { role: role.trim(), text: rawBullets } });
      setBullets(r.bullets);
    });

  const onScore = () =>
    run("score", async () => {
      const text = hideContact ? redactContact(resume) : resume;
      const r = await scoreFn({
        data: { resume: text, jobDescription: jd.trim() || undefined, role: scoreRole.trim() || undefined },
      });
      const history = loadScoreHistory();
      setPrevious(history[history.length - 1] ?? null);
      saveScoreHistory([...history, { score: r.score, at: new Date().toISOString() }]);
      setScore(r);
    });

  const bulletLineCount = rawBullets.split(/\r?\n/).filter((l) => l.trim()).length;
  const resumeWords = resume.trim() ? resume.trim().split(/\s+/).length : 0;
  const hasPlaceholders = bullets.some((b) => /\[[^\]]+\]/.test(b.improved));
  const delta = score && previous ? score.score - previous.score : null;

  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-primary shadow-glow">
          <FileText className="h-5 w-5 text-primary-foreground" />
        </div>
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">AI Resume Builder</h1>
          <p className="text-sm text-muted-foreground">
            Three tools: write a summary, turn duties into impact bullets, and score your resume like an ATS would.
          </p>
        </div>
      </div>

      <div role="tablist" aria-label="Resume tools" className="mt-8 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === t.id
                ? "border-primary bg-primary/10 text-foreground"
                : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
            }`}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
          </button>
        ))}
      </div>

      {/* ------------------------- Summary ------------------------- */}
      {tab === "summary" && (
        <div role="tabpanel" className="mt-8 space-y-6">
          <div className="rounded-2xl border border-border/60 p-6 space-y-5">
            <RoleField id="summary-role" label="Target role" value={role} onChange={setRole} />

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <span className="text-sm font-medium">Tone</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {TONES.map((t) => (
                    <Chip key={t} active={tone === t} onClick={() => setTone(t)}>
                      {t}
                    </Chip>
                  ))}
                </div>
              </div>
              <div>
                <span className="text-sm font-medium">Experience level (optional)</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {LEVELS.map((l) => (
                    <Chip key={l} active={level === l} onClick={() => setLevel(level === l ? "" : l)}>
                      {l}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="skills" className="text-sm font-medium">Key skills</label>
                <Counter value={skills.length} max={LIMITS.skills} />
              </div>
              <Input
                id="skills"
                className="mt-2"
                maxLength={LIMITS.skills}
                placeholder="React, TypeScript, Node.js, PostgreSQL, AWS"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
              />
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="experience" className="text-sm font-medium">Experience so far</label>
                <Counter value={experience.length} max={LIMITS.experience} />
              </div>
              <Textarea
                id="experience"
                className="mt-2 min-h-28"
                maxLength={LIMITS.experience}
                placeholder="Final-year CS student, 2 internships, built a booking app used by 3,000 people..."
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
              />
            </div>

            <Button variant="hero" disabled={busy === "summary" || !role.trim() || !skills.trim()} onClick={onSummary}>
              {busy === "summary" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {summaries.length ? "Regenerate 3 summaries" : "Generate 3 summaries"}
            </Button>
          </div>

          {summaries.length > 0 && (
            <div className="space-y-4" aria-live="polite">
              {summaries.some((s) => /\[[^\]]+\]/.test(s)) && (
                <p className="text-xs text-muted-foreground">
                  Replace the highlighted [brackets] with your real numbers. Never keep a figure that isn't true.
                </p>
              )}
              {summaries.map((s, i) => (
                <div key={i} className="rounded-2xl border border-border/60 p-5">
                  <div className="flex items-start justify-between gap-4">
                    <p className="text-sm leading-relaxed"><WithPlaceholders text={s} /></p>
                    <Button variant="ghost" size="sm" aria-label={`Copy summary ${i + 1}`} onClick={() => copy(s)}>
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* -------------------------- Bullets -------------------------- */}
      {tab === "bullets" && (
        <div role="tabpanel" className="mt-8 space-y-6">
          <div className="rounded-2xl border border-border/60 p-6 space-y-5">
            <RoleField id="bullets-role" label="Target role" value={role} onChange={setRole} />

            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="raw-bullets" className="text-sm font-medium">
                  Your current bullet points or duties (one per line)
                </label>
                <span className={`text-xs ${bulletLineCount > LIMITS.bulletLines ? "text-warning" : "text-muted-foreground"}`}>
                  {bulletLineCount}/{LIMITS.bulletLines} lines
                </span>
              </div>
              <Textarea
                id="raw-bullets"
                className="mt-2 min-h-40"
                placeholder={"Worked on the frontend team\nFixed bugs in the checkout page\nHelped with testing"}
                value={rawBullets}
                onChange={(e) => setRawBullets(e.target.value)}
              />
              {bulletLineCount > LIMITS.bulletLines && (
                <p className="mt-2 text-xs text-warning">
                  Only the first {LIMITS.bulletLines} lines will be rewritten. Run the tool again for the rest.
                </p>
              )}
            </div>

            <Button variant="hero" disabled={busy === "bullets" || !role.trim() || !rawBullets.trim()} onClick={onBullets}>
              {busy === "bullets" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListChecks className="h-4 w-4" />}
              Rewrite with impact
            </Button>
          </div>

          {bullets.length > 0 && (
            <div className="rounded-2xl border border-border/60 p-6" aria-live="polite">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold">Improved bullets</h3>
                <Button variant="ghost" size="sm" onClick={() => copy(bullets.map((b) => `• ${b.improved}`).join("\n"))}>
                  <Copy className="h-4 w-4" /> Copy all
                </Button>
              </div>
              {hasPlaceholders && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Replace the highlighted [brackets] with your real numbers. We never invent figures for you.
                </p>
              )}
              <ul className="mt-4 space-y-4">
                {bullets.map((b, i) => {
                  const unchanged = b.improved === b.original;
                  return (
                    <li key={i} className="rounded-xl border border-border/60 p-4">
                      <p className="text-xs uppercase tracking-widest text-muted-foreground">Before</p>
                      <p className="mt-1 text-sm text-muted-foreground">{b.original}</p>
                      <div className="mt-3 flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs uppercase tracking-widest text-primary">After</p>
                          {unchanged ? (
                            <p className="mt-1 text-sm text-muted-foreground">
                              No improvement suggested. Add more detail (what you did, with what, and the result) and try again.
                            </p>
                          ) : (
                            <p className="mt-1 text-sm leading-relaxed"><WithPlaceholders text={b.improved} /></p>
                          )}
                        </div>
                        {!unchanged && (
                          <Button variant="ghost" size="sm" aria-label={`Copy improved bullet ${i + 1}`} onClick={() => copy(b.improved)}>
                            <Copy className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* --------------------------- Score --------------------------- */}
      {tab === "score" && (
        <div role="tabpanel" className="mt-8 space-y-6">
          <div className="rounded-2xl border border-border/60 p-6 space-y-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Upload your resume</span>
                {(fileName || resume) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setResume("");
                      setFileName("");
                      setScore(null);
                    }}
                  >
                    Clear
                  </Button>
                )}
              </div>
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) void loadFile(f);
                }}
                className={`mt-2 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center transition-colors focus-within:ring-2 focus-within:ring-primary/60 ${
                  dragging ? "border-primary bg-primary/10" : "border-border hover:border-primary/60"
                }`}
              >
                <input
                  type="file"
                  accept={ACCEPTED}
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void loadFile(f);
                    e.target.value = "";
                  }}
                />
                {parsing ? (
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                ) : (
                  <Upload className="h-6 w-6 text-primary" />
                )}
                <p className="text-sm font-medium">
                  {parsing ? "Reading your file..." : fileName || "Drop your resume here or click to browse"}
                </p>
                <p className="text-xs text-muted-foreground">
                  PDF, DOCX or TXT, up to {MAX_FILE_MB} MB. Your file is read in your browser. Only the text is sent to
                  the AI for analysis, and SkillCraft doesn't store it.
                </p>
              </label>
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="resume-text" className="text-sm font-medium">
                  Resume text {resumeWords ? `(${resumeWords} words)` : "— or paste it here"}
                </label>
                <Counter value={resume.length} max={LIMITS.resume} />
              </div>
              <Textarea
                id="resume-text"
                className="mt-2 min-h-48"
                placeholder="Paste the full text of your resume here..."
                value={resume}
                onChange={(e) => setResume(e.target.value)}
              />
              {resume.length > LIMITS.resume && (
                <p className="mt-2 text-xs text-warning">
                  Only the first {LIMITS.resume.toLocaleString()} characters will be scored.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="score-role" className="text-sm font-medium">Target role (optional)</label>
              <Input
                id="score-role"
                className="mt-2"
                maxLength={80}
                placeholder="e.g. Data Analyst. Helps pick the right keywords when there's no job description."
                value={scoreRole}
                onChange={(e) => setScoreRole(e.target.value)}
              />
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="jd" className="text-sm font-medium">Job description (optional)</label>
                <Counter value={jd.length} max={LIMITS.jd} />
              </div>
              <Textarea
                id="jd"
                className="mt-2 min-h-32"
                placeholder="Paste the job posting to check keyword match..."
                value={jd}
                onChange={(e) => setJd(e.target.value)}
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={hideContact}
                onChange={(e) => setHideContact(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]"
              />
              <span>
                <span className="font-medium">Hide my email and phone number from the AI</span>
                <span className="block text-xs text-muted-foreground">
                  Recommended. We still check that contact details are present on your resume.
                </span>
              </span>
            </label>

            <Button variant="hero" disabled={busy === "score" || resume.trim().length < 50} onClick={onScore}>
              {busy === "score" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gauge className="h-4 w-4" />}
              {busy === "score" ? "Scoring..." : "Score my resume"}
            </Button>
          </div>

          <div ref={resultRef} className="scroll-mt-24" />

          {score && (
            <div className="space-y-6" aria-live="polite">
              {/* Overall */}
              <div className="flex flex-col items-center gap-6 rounded-2xl border border-border/60 p-6 sm:flex-row">
                <ScoreRing score={score.score} />
                <div className="text-center sm:text-left">
                  <p className="font-medium leading-relaxed">{score.verdict}</p>
                  {delta !== null && previous && (
                    <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                      <TrendingUp className="h-3.5 w-3.5 text-primary" />
                      {delta === 0
                        ? "Same as your last check"
                        : `${delta > 0 ? "+" : ""}${delta} since your last check`}{" "}
                      ({new Date(previous.at).toLocaleDateString()})
                    </p>
                  )}
                </div>
              </div>

              {/* Breakdown */}
              <div className="rounded-2xl border border-border/60 p-6">
                <h3 className="font-display font-semibold">Score breakdown</h3>
                <ul className="mt-4 space-y-5">
                  {score.categories.map((c) => {
                    const pct = Math.round((c.score / c.max) * 100);
                    const bar = pct >= 70 ? "bg-green-400" : pct >= 45 ? "bg-yellow-400" : "bg-red-400";
                    return (
                      <li key={c.id}>
                        <div className="flex items-baseline justify-between text-sm">
                          <span className="font-medium">{c.label}</span>
                          <span className="text-muted-foreground">{c.score}/{c.max}</span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                          <div className={`h-full ${bar} transition-all duration-700`} style={{ width: `${pct}%` }} />
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground">{c.note}</p>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Checks */}
              <div className="rounded-2xl border border-border/60 p-6">
                <h3 className="font-display font-semibold">Quick checks</h3>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {score.checks.map((c) => (
                    <li key={c.label} className="flex items-start gap-2 text-sm">
                      {c.ok ? (
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-400" aria-label="Passed" />
                      ) : (
                        <X className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-label="Needs attention" />
                      )}
                      <span>
                        <span className="font-medium">{c.label}</span>
                        <span className="text-muted-foreground"> · {c.detail}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Keywords */}
              {(score.matchedKeywords.length > 0 || score.missingKeywords.length > 0) && (
                <div className="rounded-2xl border border-border/60 p-6">
                  <h3 className="font-display font-semibold">Keywords</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {score.keywordSource === "job"
                      ? "Taken from the job description you pasted."
                      : "Typical for this role. Paste a job description for a sharper match."}
                  </p>

                  {score.matchedKeywords.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs uppercase tracking-widest text-muted-foreground">Found in your resume</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {score.matchedKeywords.map((k) => (
                          <span key={k} className="inline-flex items-center gap-1 rounded-full border border-green-500/40 px-3 py-1 text-xs text-green-400">
                            <Check className="h-3 w-3" /> {k}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {score.missingKeywords.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs uppercase tracking-widest text-muted-foreground">Missing</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {score.missingKeywords.map((k) => (
                          <span key={k} className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                            {k}
                          </span>
                        ))}
                      </div>
                      <p className="mt-3 text-xs text-muted-foreground">
                        Add a keyword only if it's true for you. Don't list skills you don't have.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Strengths + fixes */}
              <div className="grid gap-6 md:grid-cols-2">
                <div className="rounded-2xl border border-border/60 p-6">
                  <h3 className="font-display font-semibold">What works</h3>
                  <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                    {score.strengths.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl border border-border/60 p-6">
                  <h3 className="font-display font-semibold">Fix these</h3>
                  <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                    {score.fixes.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Next step */}
              <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-primary/30 p-6 sm:flex-row sm:items-center">
                <div>
                  <p className="font-display font-semibold">Next step: strengthen your bullets</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Paste your weakest bullets into the Impact bullets tool and rewrite them with results.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="hero"
                  onClick={() => {
                    setTab("bullets");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  Rewrite my bullets <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}