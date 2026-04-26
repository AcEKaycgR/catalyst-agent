"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send, User, Bot, ChevronRight, HelpCircle, AlertCircle } from "lucide-react";
import gsap from "gsap";
import { ThemeToggle } from "@/components/ThemeProvider";

interface Message {
  role: "user" | "bot";
  content: string;
}

interface AssessmentData {
  required_skills: string[];
  candidate_skills: string[];
  missing_skills: string[];
  adjacent_skills: string[];
  assessment_questions: Record<string, string[]>;
  question_context?: Record<string, { concept: string; aspect: string }[]>;
  concept_map?: Record<string, string[]>;
  recommended_roadmaps: string[];
  role_level?: "intern" | "junior" | "mid" | "senior" | "lead";
  resumeText: string;
  jdText: string;
  localATS: { score: number; matched: string[]; missing: string[]; feedback?: string };
}

const DIFFICULTY = ["Easy", "Medium", "Hard"];
const DIFF_COLOR = ["var(--success)", "var(--warning)", "var(--danger)"];

export default function Assessment() {
  const [data, setData] = useState<AssessmentData | null>(null);
  const [skills, setSkills] = useState<string[]>([]);
  const [currentSkillIdx, setCurrentSkillIdx] = useState(0);
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [allAnswers, setAllAnswers] = useState<{ skill: string; questions: string[]; answers: string[] }[]>([]);
  const [currentAnswers, setCurrentAnswers] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [shortAnswerWarning, setShortAnswerWarning] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const saved = localStorage.getItem("assessment_data");
    if (!saved) return void router.push("/");
    const parsed: AssessmentData = JSON.parse(saved);
    setData(parsed);

    const assessable = Object.keys(parsed.assessment_questions || {});
    setSkills(assessable);

    if (assessable.length === 0) {
      router.push("/dashboard");
      return;
    }

    const firstSkill = assessable[0];
    const firstQs = parsed.assessment_questions[firstSkill] || [];
    const intro: Message = {
      role: "bot",
      content: `Hello! I'll assess your proficiency across **${assessable.length} skill${assessable.length > 1 ? "s" : ""}** required for this role. For each skill I'll ask 3 questions — Easy, Medium, and Hard — to calibrate exactly where your knowledge is strong and where gaps exist.\n\nLet's start with **${firstSkill}**.`,
    };
    const firstQ: Message = {
      role: "bot",
      content: `[${DIFFICULTY[0]}] ${firstQs[0]}`,
    };
    setMessages([intro, firstQ]);
  }, [router]);

  useEffect(() => {
    const scrollToBottom = () => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };
    
    // Smooth scroll into view after tiny delay (to let GSAP register)
    const t1 = setTimeout(scrollToBottom, 50);
    const t2 = setTimeout(scrollToBottom, 200); // Safety fallback

    const lastMsg = scrollRef.current?.lastElementChild?.previousElementSibling; // skip the dummy ref div
    if (lastMsg) {
       gsap.fromTo(lastMsg, { y: 15, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: "power2.out", clearProps: "all" });
    }
    
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [messages, submitting, showHint]);

  // Reset hint/warning when question changes
  useEffect(() => {
    setShowHint(false);
    setShortAnswerWarning(false);
  }, [currentQIdx, currentSkillIdx]);

  const currentSkill = skills[currentSkillIdx] || "";
  const currentQuestions = data?.assessment_questions[currentSkill] || [];
  const currentContext = data?.question_context?.[currentSkill]?.[currentQIdx];
  const currentConcepts = data?.concept_map?.[currentSkill] || [];
  const totalSkills = skills.length;

  const advanceQuestion = (answer: string, updatedAllAnswers?: typeof allAnswers) => {
    const newAnswers = [...currentAnswers, answer];
    setCurrentAnswers(newAnswers);
    const nextQIdx = currentQIdx + 1;

    if (nextQIdx < currentQuestions.length) {
      setCurrentQIdx(nextQIdx);
      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            role: "bot",
            content: `[${DIFFICULTY[nextQIdx] || "Hard"}] ${currentQuestions[nextQIdx]}`,
          },
        ]);
      }, 400);
    } else {
      // Skill complete
      const allAns = updatedAllAnswers || [
        ...allAnswers,
        { skill: currentSkill, questions: currentQuestions, answers: newAnswers },
      ];
      if (!updatedAllAnswers) {
        // Not yet set externally (normal send path)
      }
      const nextSkillIdx = currentSkillIdx + 1;
      if (nextSkillIdx < totalSkills) {
        const nextSkill = skills[nextSkillIdx];
        const nextQs = data?.assessment_questions[nextSkill] || [];
        setCurrentSkillIdx(nextSkillIdx);
        setCurrentQIdx(0);
        setCurrentAnswers([]);
        setTimeout(() => {
          setMessages((prev) => [
            ...prev,
            { role: "bot", content: `Great! Moving on to **${nextSkill}**.` },
            { role: "bot", content: `[${DIFFICULTY[0]}] ${nextQs[0]}` },
          ]);
        }, 600);
      } else {
        // All done — submit for evaluation
        submitForEvaluation(allAns);
      }
    }
  };

  const send = async () => {
    if (!input.trim() || submitting) return;
    const answer = input.trim();

    // Warn if very short but allow sending
    if (answer.length < 20) {
      setShortAnswerWarning(true);
      // Still allow sending — it's a real answer, just short
    } else {
      setShortAnswerWarning(false);
    }

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: answer }]);

    const newAnswers = [...currentAnswers, answer];
    const nextQIdx = currentQIdx + 1;

    if (nextQIdx < currentQuestions.length) {
      setCurrentAnswers(newAnswers);
      setCurrentQIdx(nextQIdx);
      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          { role: "bot", content: `[${DIFFICULTY[nextQIdx] || "Hard"}] ${currentQuestions[nextQIdx]}` },
        ]);
      }, 400);
    } else {
      const updatedAllAnswers = [
        ...allAnswers,
        { skill: currentSkill, questions: currentQuestions, answers: newAnswers },
      ];
      setAllAnswers(updatedAllAnswers);

      const nextSkillIdx = currentSkillIdx + 1;
      if (nextSkillIdx < totalSkills) {
        const nextSkill = skills[nextSkillIdx];
        const nextQs = data?.assessment_questions[nextSkill] || [];
        setCurrentSkillIdx(nextSkillIdx);
        setCurrentQIdx(0);
        setCurrentAnswers([]);
        setTimeout(() => {
          setMessages((prev) => [
            ...prev,
            { role: "bot", content: `✓ ${currentSkill} assessment complete. Moving on to **${nextSkill}**.` },
            { role: "bot", content: `[${DIFFICULTY[0]}] ${nextQs[0]}` },
          ]);
        }, 600);
      } else {
        submitForEvaluation(updatedAllAnswers);
      }
    }
  };

  const handleDontKnow = () => {
    const placeholderAnswer = "[Not answered — candidate indicated no knowledge of this topic]";
    setInput("");
    setMessages((prev) => [
      ...prev,
      { role: "user", content: "I don't know this well enough to answer." },
    ]);

    const newAnswers = [...currentAnswers, placeholderAnswer];
    const nextQIdx = currentQIdx + 1;

    if (nextQIdx < currentQuestions.length) {
      setCurrentAnswers(newAnswers);
      setCurrentQIdx(nextQIdx);
      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          { role: "bot", content: `That's noted — recorded as a knowledge gap. Next: [${DIFFICULTY[nextQIdx] || "Hard"}] ${currentQuestions[nextQIdx]}` },
        ]);
      }, 400);
    } else {
      const updatedAllAnswers = [
        ...allAnswers,
        { skill: currentSkill, questions: currentQuestions, answers: newAnswers },
      ];
      setAllAnswers(updatedAllAnswers);

      const nextSkillIdx = currentSkillIdx + 1;
      if (nextSkillIdx < totalSkills) {
        const nextSkill = skills[nextSkillIdx];
        const nextQs = data?.assessment_questions[nextSkill] || [];
        setCurrentSkillIdx(nextSkillIdx);
        setCurrentQIdx(0);
        setCurrentAnswers([]);
        setTimeout(() => {
          setMessages((prev) => [
            ...prev,
            { role: "bot", content: `✓ ${currentSkill} done. Moving to **${nextSkill}**.` },
            { role: "bot", content: `[${DIFFICULTY[0]}] ${nextQs[0]}` },
          ]);
        }, 600);
      } else {
        submitForEvaluation(updatedAllAnswers);
      }
    }
  };

  const submitForEvaluation = async (answersToSubmit: typeof allAnswers) => {
    setSubmitting(true);
    setMessages((prev) => [
      ...prev,
      { role: "bot", content: "Assessment complete! Analysing your responses across all skills and generating your personalised roadmap..." },
    ]);
    try {
      const res = await fetch("/api/evaluate-answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skillQAs: answersToSubmit,
          missingSkills: data?.missing_skills || [],
          adjacentSkills: data?.adjacent_skills || [],
          conceptMap: data?.concept_map || {},
          roleLevel: data?.role_level || "mid",
          jdText: data?.jdText || "",
        }),
      });
      const results = await res.json();
      localStorage.setItem("assessment_results", JSON.stringify(results));
      router.push("/dashboard");
    } catch (err) {
      console.error("evaluate-answers failed:", err);
      setSubmitting(false);
      setMessages((prev) => [
        ...prev,
        { role: "bot", content: "⚠️ Failed to generate plan. Please refresh and try again." },
      ]);
    }
  };

  if (!data) return null;

  const progressPct = ((currentSkillIdx + (currentQIdx / Math.max(currentQuestions.length, 1))) / Math.max(totalSkills, 1)) * 100;

  return (
    <main className="min-h-screen bg-[var(--bg)] flex flex-col">
      {/* Header */}
      <header className="border-b border-[var(--border)] bg-[var(--bg-card)] px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div>
          <p className="section-label mb-0">Skill Assessment</p>
          <h2 className="font-bold text-[var(--text)] text-lg">
            {currentSkill}
            <span className="text-[var(--text-muted)] font-normal text-sm ml-2">
              — Q{currentQIdx + 1} of {currentQuestions.length}
            </span>
          </h2>
        </div>
        <div className="flex items-center gap-4 text-right">
          <div>
            <p className="section-label mb-1">
              Skill {currentSkillIdx + 1} / {totalSkills}
            </p>
          <div className="flex gap-1">
            {skills.map((s, i) => (
              <div
                key={s}
                title={s}
                className={`h-1.5 w-12 transition-colors ${
                  i < currentSkillIdx
                    ? "bg-[var(--accent)]"
                    : i === currentSkillIdx
                    ? "bg-[var(--accent)] opacity-60"
                    : "bg-[var(--border)]"
                }`}
              />
            ))}
          </div>
        </div>
        <ThemeToggle />
      </div>
    </header>

      {/* Progress bar */}
      <div className="h-0.5 bg-[var(--border)]">
        <div
          className="h-full bg-[var(--accent)] transition-all duration-500"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Skill pills */}
      <div className="flex gap-0 border-b border-[var(--border)] bg-[var(--bg-muted)] overflow-x-auto">
        {skills.map((s, i) => (
          <div
            key={s}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold border-r border-[var(--border)] whitespace-nowrap ${
              i === currentSkillIdx
                ? "bg-[var(--bg-card)] text-[var(--accent)] border-b-2 border-b-[var(--accent)] -mb-px"
                : i < currentSkillIdx
                ? "text-[var(--text-muted)]"
                : "text-[var(--text-muted)] opacity-50"
            }`}
          >
            {i < currentSkillIdx && <span className="text-[var(--accent)]">✓</span>}
            {i === currentSkillIdx && <ChevronRight size={10} className="text-[var(--accent)]" />}
            {s}
          </div>
        ))}
      </div>

      {/* Question context banner */}
      {currentContext && !submitting && (
        <div className="border-b border-[var(--border)] bg-[var(--bg-muted)] px-6 py-2 flex items-center justify-between">
          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
            <span className="font-bold uppercase tracking-wider" style={{ color: DIFF_COLOR[currentQIdx] || "var(--accent)" }}>
              {DIFFICULTY[currentQIdx]}
            </span>
            <span>·</span>
            <span>Testing: <strong className="text-[var(--text)]">{currentContext.concept}</strong></span>
            <span className="hidden md:block">— {currentContext.aspect}</span>
          </div>
          <button
            onClick={() => setShowHint(!showHint)}
            className="flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
          >
            <HelpCircle size={11} /> {showHint ? "Hide hint" : "Need help?"}
          </button>
        </div>
      )}

      {/* Hint panel */}
      {showHint && currentConcepts.length > 0 && (
        <div className="border-b border-[var(--border)] bg-[var(--bg-muted)] px-6 py-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)] mb-2">
            Key concepts for {currentSkill}
          </p>
          <div className="flex flex-wrap gap-2">
            {currentConcepts.map((c, i) => (
              <span key={i} className="tag" style={i === 0 && currentContext?.concept.toLowerCase().includes(c.toLowerCase().split(" ")[0]) ? { borderColor: "var(--accent)", color: "var(--accent)" } : {}}>
                {c}
              </span>
            ))}
          </div>
          <p className="text-[10px] text-[var(--text-muted)] mt-2 italic">
            Try to address the concept in bold above. Even a partial answer is better than silence — the AI will assess exactly what you know.
          </p>
        </div>
      )}

      {/* Messages */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-6 space-y-5 max-w-3xl w-full mx-auto"
      >
        {messages.map((m, i) => (
          <div key={i} className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            {m.role === "bot" && (
              <div className="w-7 h-7 border border-[var(--accent)] flex items-center justify-center shrink-0 mt-0.5">
                <Bot size={13} className="text-[var(--accent)]" />
              </div>
            )}
            <div
              className={`max-w-[78%] px-4 py-3 text-sm leading-relaxed ${
                m.role === "user"
                  ? "bg-[var(--accent)] text-white"
                  : "bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text)]"
              }`}
              dangerouslySetInnerHTML={{
                __html: m.content
                  .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
                  .replace(/\[(Easy|Medium|Hard)\]/g, (_, d) =>
                    `<span style='opacity:0.7;font-size:0.65rem;font-weight:800;text-transform:uppercase;letter-spacing:0.12em;color:${DIFF_COLOR[DIFFICULTY.indexOf(d)] || "inherit"}'>[${d}]</span> `
                  )
                  .replace(/\n/g, "<br/>"),
              }}
            />
            {m.role === "user" && (
              <div className="w-7 h-7 bg-[var(--accent)] flex items-center justify-center shrink-0 mt-0.5">
                <User size={13} className="text-white" />
              </div>
            )}
          </div>
        ))}
        {submitting && (
          <div className="flex justify-start gap-3">
            <div className="w-7 h-7 border border-[var(--accent)] flex items-center justify-center">
              <Loader2 size={13} className="animate-spin text-[var(--accent)]" />
            </div>
            <div className="px-4 py-3 bg-[var(--bg-card)] border border-[var(--border)] text-sm text-[var(--text-muted)]">
              <span className="inline-flex gap-1">
                <span className="animate-bounce" style={{ animationDelay: "0ms" }}>●</span>
                <span className="animate-bounce" style={{ animationDelay: "150ms" }}>●</span>
                <span className="animate-bounce" style={{ animationDelay: "300ms" }}>●</span>
              </span>
              <span className="ml-2">Analysing responses across all skills...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} className="h-4" />
      </div>

      {/* Short answer warning */}
      {shortAnswerWarning && !submitting && (
        <div className="border-t border-[var(--border)] bg-[var(--bg-muted)] px-6 py-2">
          <p className="flex items-center gap-2 text-xs" style={{ color: "var(--warning)" }}>
            <AlertCircle size={11} />
            Short answer detected — this will be recorded as a partial or gap. Add more detail if you know more.
          </p>
        </div>
      )}

      {/* Input */}
      <div className="border-t border-[var(--border)] bg-[var(--bg-card)] p-4">
        <div className="max-w-3xl mx-auto space-y-2">
          <div className="flex gap-3">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => { setInput(e.target.value); if (shortAnswerWarning) setShortAnswerWarning(false); }}
              onKeyDown={(e) => e.key === "Enter" && send()}
              disabled={submitting}
              placeholder="Type your answer and press Enter..."
              className="input-field flex-1 py-3 disabled:opacity-50"
            />
            <button
              onClick={send}
              disabled={submitting || !input.trim()}
              className="btn-primary px-5 py-3 flex items-center gap-2 disabled:opacity-50"
            >
              <Send size={15} />
            </button>
          </div>
          {!submitting && (
            <div className="flex items-center justify-between">
              <button
                onClick={handleDontKnow}
                disabled={submitting}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors flex items-center gap-1"
              >
                <AlertCircle size={10} /> I don&apos;t know this — skip and record as gap
              </button>
              <p className="text-[10px] text-[var(--text-muted)]">
                {currentQIdx + 1}/{currentQuestions.length} questions · Skill {currentSkillIdx + 1}/{totalSkills}
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
