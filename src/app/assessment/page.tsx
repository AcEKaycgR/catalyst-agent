"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send, User, Bot, ChevronRight } from "lucide-react";
import gsap from "gsap";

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
  recommended_roadmaps: string[];
  resumeText: string;
  jdText: string;
  localATS: { score: number; matched: string[]; missing: string[] };
}

const DIFFICULTY = ["Easy", "Medium", "Hard"];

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
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const saved = localStorage.getItem("assessment_data");
    if (!saved) return void router.push("/");
    const parsed: AssessmentData = JSON.parse(saved);
    setData(parsed);

    const assessable = Object.keys(parsed.assessment_questions || {}).slice(0, 5);
    setSkills(assessable);

    if (assessable.length === 0) {
      router.push("/dashboard");
      return;
    }

    const firstSkill = assessable[0];
    const firstQs = parsed.assessment_questions[firstSkill] || [];
    const intro: Message = {
      role: "bot",
      content: `Hello! I'll assess your proficiency across ${assessable.length} skill${assessable.length > 1 ? "s" : ""} required for this role. Let's start with **${firstSkill}**.`,
    };
    const firstQ: Message = {
      role: "bot",
      content: `[${DIFFICULTY[0]}] ${firstQs[0]}`,
    };
    setMessages([intro, firstQ]);
  }, [router]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
    const lastMsg = scrollRef.current?.lastElementChild;
    if (lastMsg) {
      gsap.from(lastMsg, { y: 10, duration: 0.3, clearProps: "transform" });
    }
  }, [messages]);

  const currentSkill = skills[currentSkillIdx] || "";
  const currentQuestions = data?.assessment_questions[currentSkill] || [];
  const totalSkills = skills.length;

  const send = async () => {
    if (!input.trim() || submitting) return;
    const answer = input.trim();
    setInput("");

    setMessages((prev) => [...prev, { role: "user", content: answer }]);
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
            { role: "bot", content: `Great! Moving on to **${nextSkill}**.` },
            { role: "bot", content: `[${DIFFICULTY[0]}] ${nextQs[0]}` },
          ]);
        }, 600);
      } else {
        // All done — submit for evaluation
        setSubmitting(true);
        setMessages((prev) => [
          ...prev,
          { role: "bot", content: "Assessment complete! Generating your personalised learning plan..." },
        ]);

        try {
          const res = await fetch("/api/evaluate-answers", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              skillQAs: updatedAllAnswers,
              missingSkills: data?.missing_skills || [],
              adjacentSkills: data?.adjacent_skills || [],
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
      }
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
        <div className="text-right">
          <p className="section-label mb-1">
            Skill {currentSkillIdx + 1} / {totalSkills}
          </p>
          <div className="flex gap-1">
            {skills.map((s, i) => (
              <div
                key={s}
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
                  .replace(/\[(Easy|Medium|Hard)\]/g, "<span style='opacity:0.6;font-size:0.7rem;font-weight:700;text-transform:uppercase;letter-spacing:0.1em'>[$1]</span> "),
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
              Analysing responses and generating your roadmap...
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="border-t border-[var(--border)] bg-[var(--bg-card)] p-4">
        <div className="max-w-3xl mx-auto flex gap-3">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            disabled={submitting}
            placeholder="Type your answer and press Enter..."
            className="input-field flex-1 py-3 disabled:opacity-50"
          />
          <button
            onClick={send}
            disabled={submitting || !input.trim()}
            className="btn-primary px-5 py-3 flex items-center gap-2"
          >
            <Send size={15} />
          </button>
        </div>
      </div>
    </main>
  );
}
