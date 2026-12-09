export type Round = "technical" | "behavioural" | "system-design" | "hr" | "resume";

export type RoundConfig = {
  id: Round;
  title: string;
  description: string;
  /** Label for the second field */
  selectLabel: string;
  /** Options for the dropdown. Empty means no dropdown (resume round). */
  options: string[];
  /** Resume round shows a text area instead of a dropdown */
  needsResumeText?: boolean;
};

export const rounds: RoundConfig[] = [
  {
    id: "technical",
    title: "Technical",
    description: "Core CS, coding, and role fundamentals",
    selectLabel: "Role",
    options: [
      "Frontend Engineer",
      "Backend Engineer",
      "Full-Stack Engineer",
      "Data Analyst",
      "Machine Learning Engineer",
      "DevOps Engineer",
      "Product Designer",
      "QA Engineer",
    ],
  },
  {
    id: "behavioural",
    title: "Behavioural",
    description: "STAR stories, teamwork, conflict",
    selectLabel: "Experience level",
    options: ["Student / Fresher", "Early career (1–3 yrs)", "Mid-level (3–6 yrs)", "Senior / Team lead"],
  },
  {
    id: "system-design",
    title: "System Design",
    description: "Architecture, scale, trade-offs",
    selectLabel: "Target level",
    options: ["Junior (0–2 yrs)", "Mid-level (3–5 yrs)", "Senior (5+ yrs)", "Staff / Architect"],
  },
  {
    id: "hr",
    title: "HR Screening",
    description: "Motivation, salary, culture fit",
    selectLabel: "Candidate type",
    options: ["Fresher", "Experienced professional", "Career switcher", "Returning after a break"],
  },
  {
    id: "resume",
    title: "Resume Deep-Dive",
    description: "Projects and past work grilling",
    selectLabel: "Resume or projects",
    options: [],
    needsResumeText: true,
  },
];

export function getRound(id: Round) {
  return rounds.find((r) => r.id === id) ?? rounds[0];
}

type PromptInput = {
  round: Round;
  /** Role, level or candidate type, depending on the round */
  selection: string;
  company?: string;
  count: number;
  resumeText?: string;
};

const focus: Record<Round, string> = {
  technical:
    "Ask technical questions: core CS fundamentals, coding concepts and practical problems for this role. Mix easy, medium and hard.",
  behavioural:
    "Ask ONLY behavioural questions that need a STAR-style answer (teamwork, conflict, failure, ownership, deadlines, feedback, leadership). Do NOT ask coding or technical questions.",
  "system-design":
    "Ask ONLY system design questions (design a system, scale it, data storage, caching, trade-offs, failure handling). Match the difficulty to the target level. Do NOT ask basic coding questions.",
  hr:
    "Ask ONLY HR screening questions (why this company, career goals, strengths and weaknesses, salary expectations, notice period, relocation, culture fit, gaps). Do NOT ask technical questions.",
  resume:
    "Ask probing questions based ONLY on the resume text provided: dig into specific projects, technologies, claims and results, and ask follow-ups a real interviewer would. Do NOT invent projects that are not in the resume.",
};

export function buildInterviewPrompt({ round, selection, company, count, resumeText }: PromptInput) {
  const cfg = getRound(round);
  const lines = [
    `You are an experienced interviewer running a "${cfg.title}" interview round.`,
    focus[round],
    round === "resume"
      ? `Resume / projects:\n"""\n${(resumeText ?? "").slice(0, 6000)}\n"""`
      : `${cfg.selectLabel}: ${selection}.`,
    company ? `Target company style: ${company}.` : "",
    `Generate exactly ${count} questions. Every question must clearly belong to the "${cfg.title}" round.`,
    `For each question include a short "idealAnswer" (what a strong answer covers, 2–3 sentences) and one "followUp".`,
    `Return JSON only: {"questions":[{"question":"","idealAnswer":"","followUp":""}]}`,
  ];
  return lines.filter(Boolean).join("\n");
}