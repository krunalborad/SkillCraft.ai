import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Loader2,
  Mic,
  MicOff,
  Volume2,
  Square,
  ArrowRight,
  RefreshCw,
  Lightbulb,
  Trophy,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  generateInterviewQuestions,
  evaluateInterview,
  type InterviewQuestion,
  type InterviewFeedback,
} from "@/lib/career.functions";

export const Route = createFileRoute("/mock-interview")({
  head: () => ({
    meta: [
      { title: "AI Mock Interview — SkillCraft" },
      {
        name: "description",
        content: "Practise technical, behavioural, HR and system design interviews with an AI interviewer that scores every answer.",
      },
      { property: "og:title", content: "AI Mock Interview — SkillCraft" },
      { property: "og:description", content: "Realistic interview rounds with instant scoring and model answers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MockInterviewPage,
});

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

const SYSTEM_DESIGN_ROLES = [
  "Backend Engineer",
  "Full-Stack Engineer",
  "Frontend Engineer",
  "Machine Learning Engineer",
  "DevOps Engineer",
];

const BEHAVIOURAL_FOCUS = [
  "General (a mix of everything)",
  "Leadership and ownership",
  "Handling failure and feedback",
  "Deadlines and pressure",
  "Working with stakeholders",
];

const HR_CANDIDATE_TYPES = [
  "Fresher",
  "Experienced professional",
  "Career switcher",
  "Returning after a career break",
];

type RoundDef = {
  id: string;
  label: string;
  desc: string;
  fieldLabel: string;
  options: string[];
  /** Text added before the selected value when it is sent to the AI */
  prefix: string;
  /** The resume round shows a text box instead of a dropdown */
  resume?: boolean;
};

const ROUNDS: RoundDef[] = [
  {
    id: "technical",
    label: "Technical",
    desc: "Core CS, coding, and role fundamentals",
    fieldLabel: "Role",
    options: ROLES,
    prefix: "",
  },
  {
    id: "behavioural",
    label: "Behavioural",
    desc: "STAR stories, teamwork, conflict",
    fieldLabel: "Focus area",
    options: BEHAVIOURAL_FOCUS,
    prefix: "Behavioural interview, focus: ",
  },
  {
    id: "system design",
    label: "System Design",
    desc: "Architecture, scale, trade-offs",
    fieldLabel: "Role",
    options: SYSTEM_DESIGN_ROLES,
    prefix: "System design interview for: ",
  },
  {
    id: "hr screening",
    label: "HR Screening",
    desc: "Motivation, salary, culture fit",
    fieldLabel: "Candidate type",
    options: HR_CANDIDATE_TYPES,
    prefix: "HR screening for a candidate who is a ",
  },
  {
    id: "resume deep-dive",
    label: "Resume Deep-Dive",
    desc: "Projects and past work grilling",
    fieldLabel: "Paste your resume or projects",
    options: [],
    prefix: "Resume deep-dive",
    resume: true,
  },
];

const LEVELS = ["fresher", "intermediate", "senior"] as const;

// The browser's built-in speech APIs — free, no key, no server round trip.
// Chrome/Edge expose SpeechRecognition under a webkit-prefixed name.
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

function speakBrowser(text: string, onStart: () => void, onEnd: () => void) {
  if (typeof window === "undefined" || !window.speechSynthesis) {
    toast.error("Voice isn't supported in this browser — try Chrome or Edge.");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1;
  utterance.pitch = 1;
  utterance.onstart = onStart;
  utterance.onend = onEnd;
  utterance.onerror = onEnd;
  window.speechSynthesis.speak(utterance);
}

function stopSpeakingBrowser() {
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

// After this many restarts in a row with no speech recognised, give up
// (protects against an endless loop on a network or microphone problem).
const MAX_EMPTY_RESTARTS = 6;

function MockInterviewPage() {
  const genFn = useServerFn(generateInterviewQuestions);
  const evalFn = useServerFn(evaluateInterview);

  const [round, setRound] = useState<string>(ROUNDS[0].id);
  // The dropdown value for the current round (a role, a focus area, or a candidate type)
  const [focus, setFocus] = useState<string>(ROUNDS[0].options[0]);
  const [resumeText, setResumeText] = useState("");
  const [company, setCompany] = useState("");
  const [difficulty, setDifficulty] = useState<string>("intermediate");
  const [count, setCount] = useState(5);
  const [voiceMode, setVoiceMode] = useState(true);

  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [current, setCurrent] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [loading, setLoading] = useState(false);
  const [scoring, setScoring] = useState(false);
  const [feedback, setFeedback] = useState<InterviewFeedback | null>(null);

  const [speaking, setSpeaking] = useState(false);
  const [recording, setRecording] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Voice-recording state kept in refs so the speech callbacks always see fresh values.
  const shouldListenRef = useRef(false); // true until the user taps stop
  const baseRef = useRef(""); // text already in the box when recording started
  const committedRef = useRef(""); // finalised speech from this recording
  const emptyRestartsRef = useRef(0);
  const currentRef = useRef(0);
  currentRef.current = current;

  const roundDef = ROUNDS.find((r) => r.id === round) ?? ROUNDS[0];

  // What we send to the AI as the "role": it always carries the round's context.
  const roleLabel = roundDef.resume ? roundDef.prefix : `${roundDef.prefix}${focus}`;
  // Short text for the header while the interview is running.
  const shortLabel = roundDef.resume ? "Your resume" : focus;

  const selectRound = (id: string) => {
    const next = ROUNDS.find((r) => r.id === id) ?? ROUNDS[0];
    setRound(next.id);
    // Reset the dropdown so a value from another round is never sent by mistake.
    setFocus(next.options[0] ?? "");
  };

  const ask = (text: string) => {
    speakBrowser(
      text,
      () => setSpeaking(true),
      () => setSpeaking(false)
    );
  };

  // Read each question aloud when it appears in voice mode.
  useEffect(() => {
    if (!voiceMode || feedback || questions.length === 0) return;
    const q = questions[current]?.question;
    if (q) ask(q);
    return () => stopSpeakingBrowser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, questions, voiceMode, feedback]);

  useEffect(() => () => stopSpeakingBrowser(), []);

  /* ---------------- Voice answering ---------------- */

  // Writes base text + finalised speech + the live (interim) words into the answer box.
  const writeAnswer = (interim: string) => {
    const idx = currentRef.current;
    const text = [baseRef.current, committedRef.current, interim]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(" ");
    setAnswers((prev) => {
      const next = [...prev];
      next[idx] = text;
      return next;
    });
  };

  const stopRecording = () => {
    shouldListenRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {
      /* already stopped */
    }
    setRecording(false);
  };

  const startRecognition = () => {
    const SpeechRecognitionCtor = getSpeechRecognition();
    if (!SpeechRecognitionCtor) return;

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "en-US";
    // Keep listening through pauses, and show words while you speak.
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: any) => {
      emptyRestartsRef.current = 0;
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const piece: string = result[0]?.transcript ?? "";
        if (result.isFinal) {
          committedRef.current = `${committedRef.current} ${piece}`.trim();
        } else {
          interim += piece;
        }
      }
      writeAnswer(interim);
    };

    recognition.onerror = (event: any) => {
      const code = event?.error;
      if (code === "not-allowed" || code === "service-not-allowed") {
        toast.error("Microphone access is blocked. Allow it in the browser address bar and try again.");
        stopRecording();
      } else if (code === "audio-capture") {
        toast.error("No microphone was found. Check that one is connected.");
        stopRecording();
      }
      // "no-speech", "aborted" and "network" end the session; onend restarts it.
    };

    recognition.onend = () => {
      // The browser can end a session on its own (long silence, time limit).
      // If the user hasn't tapped stop, start listening again.
      if (!shouldListenRef.current) {
        setRecording(false);
        return;
      }
      emptyRestartsRef.current += 1;
      if (emptyRestartsRef.current > MAX_EMPTY_RESTARTS) {
        toast.error("The microphone stopped responding. Tap the mic to try again.");
        stopRecording();
        return;
      }
      setTimeout(() => {
        if (!shouldListenRef.current) return;
        try {
          startRecognition();
        } catch {
          stopRecording();
        }
      }, 250);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const toggleRecording = () => {
    if (recording) {
      stopRecording();
      return;
    }

    if (!getSpeechRecognition()) {
      toast.error("Voice input isn't supported in this browser — try Chrome or Edge.");
      return;
    }

    stopSpeakingBrowser();
    setSpeaking(false);

    baseRef.current = answers[current] ?? "";
    committedRef.current = "";
    emptyRestartsRef.current = 0;
    shouldListenRef.current = true;
    setRecording(true);
    try {
      startRecognition();
    } catch {
      stopRecording();
    }
  };

  // Turn the mic off when the question changes, and when leaving the page.
  useEffect(() => {
    stopRecording();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  useEffect(() => () => stopRecording(), []);

  /* ---------------- Interview flow ---------------- */

  const start = async () => {
    if (roundDef.resume && resumeText.trim().length < 80) {
      toast.error("Paste your resume or a few project details first (at least a few lines).");
      return;
    }

    setLoading(true);
    setFeedback(null);
    try {
      const payload = {
        role: roleLabel,
        round,
        difficulty,
        count,
        company,
        resumeText: roundDef.resume ? resumeText.trim() : undefined,
      };
      const res = await genFn({ data: payload });
      setQuestions(res.questions);
      setAnswers(new Array(res.questions.length).fill(""));
      setCurrent(0);
      setShowHint(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start the interview");
    } finally {
      setLoading(false);
    }
  };

  const finish = async () => {
    stopSpeakingBrowser();
    stopRecording();
    setScoring(true);
    try {
      const payload = {
        role: roleLabel,
        round,
        answers: questions.map((q, i) => ({ question: q.question, answer: answers[i] ?? "" })),
        resumeText: roundDef.resume ? resumeText.trim() : undefined,
      };
      const res = await evalFn({ data: payload });
      setFeedback(res);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not score the interview");
    } finally {
      setScoring(false);
    }
  };

  const reset = () => {
    stopSpeakingBrowser();
    stopRecording();
    setQuestions([]);
    setAnswers([]);
    setFeedback(null);
    setCurrent(0);
  };

  return (
    <div className="relative">
      <div className="absolute -top-40 left-0 h-[36rem] w-[36rem] rounded-full bg-gradient-to-br from-primary/40 to-accent/40 blur-[120px] opacity-30 pointer-events-none" />
      <section className="relative mx-auto max-w-4xl px-6 py-16">
        <span className="text-xs font-mono uppercase tracking-widest text-primary">— Mock Interview —</span>
        <h1 className="mt-2 font-display text-4xl md:text-5xl font-bold tracking-tighter">
          Rehearse the round that <span className="text-gradient">actually decides it</span>
        </h1>
        <p className="mt-3 text-muted-foreground max-w-2xl">
          Pick a round and tell us about you. SkillCraft plays the interviewer, then scores every answer with a model response you can learn from.
        </p>

        {/* Setup */}
        {questions.length === 0 && !feedback && (
          <div className="mt-10 rounded-2xl bg-gradient-card border border-border/60 p-6 shadow-elegant space-y-6">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-3">Interview round</p>
              <div className="grid sm:grid-cols-2 gap-3">
                {ROUNDS.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => selectRound(r.id)}
                    className={`text-left rounded-xl border p-4 transition-colors ${
                      round === r.id ? "border-primary bg-primary/10" : "border-border/60 hover:border-primary/40"
                    }`}
                  >
                    <span className="font-medium">{r.label}</span>
                    <span className="block text-xs text-muted-foreground mt-1">{r.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Round-specific field(s). The key makes it animate again when the round changes. */}
            <div key={round} className="grid sm:grid-cols-2 gap-4 animate-fade-up">
              {roundDef.resume ? (
                <div className="sm:col-span-2">
                  <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">
                    {roundDef.fieldLabel}
                  </p>
                  <Textarea
                    value={resumeText}
                    onChange={(e) => setResumeText(e.target.value)}
                    maxLength={6000}
                    placeholder="Paste your resume text, or describe 2–3 projects: what you built, the tech stack, your role and the results…"
                    className="min-h-40"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    {resumeText.length}/6000 · The interviewer will only ask about what you write here.
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">
                    {roundDef.fieldLabel}
                  </p>
                  <select
                    value={focus}
                    onChange={(e) => setFocus(e.target.value)}
                    className="w-full rounded-lg border border-border/60 bg-background px-3 py-2 text-sm"
                  >
                    {roundDef.options.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {!roundDef.resume && (
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">Target company (optional)</p>
                  <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Google, Zoho, a startup" />
                </div>
              )}
              {roundDef.resume && (
                <div className="sm:col-span-2">
                  <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">Target company (optional)</p>
                  <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Google, Zoho, a startup" />
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">Experience level</p>
                <div className="flex gap-2">
                  {LEVELS.map((l) => (
                    <button
                      key={l}
                      onClick={() => setDifficulty(l)}
                      className={`flex-1 rounded-lg border px-3 py-2 text-sm capitalize transition-colors ${
                        difficulty === l ? "border-primary bg-primary/10" : "border-border/60 hover:border-primary/40"
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">Questions</p>
                <div className="flex gap-2">
                  {[3, 5, 8].map((c) => (
                    <button
                      key={c}
                      onClick={() => setCount(c)}
                      className={`flex-1 rounded-lg border px-3 py-2 text-sm transition-colors ${
                        count === c ? "border-primary bg-primary/10" : "border-border/60 hover:border-primary/40"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              onClick={() => setVoiceMode(!voiceMode)}
              className={`w-full text-left rounded-xl border p-4 transition-colors ${
                voiceMode ? "border-primary bg-primary/10" : "border-border/60 hover:border-primary/40"
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                {voiceMode ? <Volume2 className="h-4 w-4 text-primary" /> : <MicOff className="h-4 w-4" />}
                Voice interview {voiceMode ? "on" : "off"}
              </span>
              <span className="block text-xs text-muted-foreground mt-1">
                The interviewer reads each question aloud and you answer by speaking — your voice is written out as text and scored.
              </span>
            </button>

            <Button variant="hero" size="lg" onClick={start} disabled={loading} className="w-full">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
              {loading ? "Preparing your interviewer…" : "Start interview"}
            </Button>
          </div>
        )}

        {/* Interview */}
        {questions.length > 0 && !feedback && (
          <div className="mt-10 rounded-2xl bg-gradient-card border border-border/60 p-6 shadow-elegant">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-mono uppercase tracking-wider">
                Question {current + 1} of {questions.length}
              </span>
              <span className="capitalize">{round} · {shortLabel}</span>
            </div>
            <div className="mt-3 h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-gradient-primary transition-all"
                style={{ width: `${((current + 1) / questions.length) * 100}%` }}
              />
            </div>

            <h2 className="mt-6 font-display text-xl md:text-2xl font-semibold leading-snug">{questions[current].question}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <p className="text-xs text-primary font-mono uppercase tracking-wider">{questions[current].focus}</p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => (speaking ? (stopSpeakingBrowser(), setSpeaking(false)) : ask(questions[current].question))}
              >
                {speaking ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                {speaking ? "Stop" : "Hear question"}
              </Button>
            </div>

            <div className="mt-5 rounded-xl border border-border/60 bg-background/40 p-4 flex flex-wrap items-center gap-4">
              <button
                onClick={toggleRecording}
                aria-label={recording ? "Stop recording" : "Start recording"}
                className={`relative flex h-14 w-14 items-center justify-center rounded-full border transition-colors ${
                  recording ? "border-primary bg-primary/20" : "border-border/60 hover:border-primary/50"
                }`}
              >
                {recording && <span className="absolute inset-0 rounded-full bg-primary/30 animate-ping" />}
                {recording ? <Square className="h-5 w-5 text-primary" /> : <Mic className="h-5 w-5" />}
              </button>
              <div className="text-sm">
                <p className="font-medium">{recording ? "Listening… speak your answer" : "Answer with your voice"}</p>
                <p className="text-xs text-muted-foreground">
                  {recording
                    ? "Take your time, pauses are fine. Tap the square when you're done."
                    : "Tap the mic, speak naturally, and it becomes text below."}
                </p>
              </div>
            </div>

            <Textarea
              value={answers[current] ?? ""}
              onChange={(e) => {
                const value = e.target.value;
                // If you type while the mic is on, keep what you typed as the new starting text.
                baseRef.current = value;
                committedRef.current = "";
                const next = [...answers];
                next[current] = value;
                setAnswers(next);
              }}
              placeholder="Your spoken answer appears here — you can edit or type instead…"
              className="mt-4 min-h-40"
            />

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button variant="ghost" size="sm" onClick={() => setShowHint(!showHint)}>
                <Lightbulb className="h-4 w-4" /> {showHint ? "Hide hint" : "Show hint"}
              </Button>
              <span className="text-xs text-muted-foreground">{(answers[current] ?? "").split(/\s+/).filter(Boolean).length} words</span>
            </div>
            {showHint && (
              <p className="mt-3 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm text-muted-foreground">
                {questions[current].hint}
              </p>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                variant="ghost"
                disabled={current === 0}
                onClick={() => {
                  setCurrent(current - 1);
                  setShowHint(false);
                }}
              >
                Previous
              </Button>
              {current < questions.length - 1 ? (
                <Button
                  variant="hero"
                  onClick={() => {
                    setCurrent(current + 1);
                    setShowHint(false);
                  }}
                >
                  Next question <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button variant="hero" onClick={finish} disabled={scoring}>
                  {scoring ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trophy className="h-4 w-4" />}
                  {scoring ? "Scoring…" : "Finish & get feedback"}
                </Button>
              )}
              <Button variant="ghost" onClick={reset}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {/* Feedback */}
        {feedback && (
          <div className="mt-10 space-y-6">
            <div className="rounded-2xl bg-gradient-card border border-border/60 p-6 shadow-elegant text-center">
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Overall score</p>
              <p className="mt-2 font-display text-6xl font-bold text-gradient">{feedback.overallScore}</p>
              <p className="mt-2 font-medium">{feedback.verdict}</p>
              <p className="mt-3 text-sm text-muted-foreground max-w-xl mx-auto">{feedback.summary}</p>
              <Button variant="hero" className="mt-6" onClick={reset}>
                <RefreshCw className="h-4 w-4" /> Run another interview
              </Button>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-border/60 p-6">
                <h3 className="font-display font-semibold mb-3">What worked</h3>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  {feedback.strengths.map((s, i) => (
                    <li key={i} className="flex gap-2">
                      <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" /> {s}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-border/60 p-6">
                <h3 className="font-display font-semibold mb-3">Work on this</h3>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  {feedback.improvements.map((s, i) => (
                    <li key={i} className="flex gap-2">
                      <Lightbulb className="h-4 w-4 text-accent shrink-0 mt-0.5" /> {s}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-4">
              {feedback.perQuestion.map((q, i) => (
                <div key={i} className="rounded-2xl border border-border/60 p-6">
                  <div className="flex items-start justify-between gap-4">
                    <p className="font-medium">{q.question}</p>
                    <span className="shrink-0 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-mono">
                      {q.score}/10
                    </span>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">{q.feedback}</p>
                  <p className="mt-3 text-xs font-mono uppercase tracking-wider text-primary">Model answer</p>
                  <p className="mt-1 text-sm text-muted-foreground whitespace-pre-wrap">{q.modelAnswer}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}