"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import React from "react";
import {
  ArrowLeft, Loader2, ChevronDown, ChevronUp, Mic, ArrowRight, HelpCircle
} from "lucide-react";
import CatalystLogo from "@/components/CatalystLogo";
import { ThemeToggle } from "@/components/ThemeProvider";

interface Question {
  skill: string;
  question: string;
  difficulty: "Easy" | "Medium" | "Hard";
  key_points: string[];
  follow_up: string;
  why_asked?: string;
  suggested_answer?: string;
}

const DIFF_STYLE: Record<string, React.CSSProperties> = {
  Easy: { color: "var(--success)", borderColor: "var(--success)", background: "var(--success-bg)" },
  Medium: { color: "var(--warning)", borderColor: "var(--warning)", background: "var(--warning-bg)" },
  Hard: { color: "var(--danger)", borderColor: "var(--danger)", background: "var(--danger-bg)" },
};

export default function InterviewPage() {
  const router = useRouter();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [filter, setFilter] = useState<string>("All");
  const [generated, setGenerated] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("interview_prep");
    if (saved) {
      setQuestions(JSON.parse(saved));
      setGenerated(true);
    }
  }, []);

  const generate = async () => {
    const d = localStorage.getItem("assessment_data");
    const r = localStorage.getItem("assessment_results");
    if (!d || !r) return;

    const ad = JSON.parse(d);
    const ar = JSON.parse(r);

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/interview-prep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          evaluations: ar.evaluations || [],
          jdText: ad.jdText || "",
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      const newQs: Question[] = data.questions || [];
      setQuestions(prev => {
        // Keep old questions, append new ones that aren't already present (dedup by question text)
        const existingTexts = new Set(prev.map(q => q.question));
        const merged = [...prev, ...newQs.filter(q => !existingTexts.has(q.question))];
        localStorage.setItem("interview_prep", JSON.stringify(merged));
        return merged;
      });
      setGenerated(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to generate questions");
    } finally {
      setLoading(false);
    }
  };

  const skills = ["All", ...Array.from(new Set(questions.map(q => q.skill)))];
  const filtered = filter === "All" ? questions : questions.filter(q => q.skill === filter);

  return (
    <main className="min-h-screen bg-[var(--bg)]">
      <header className="border-b border-[var(--border)] bg-[var(--bg-card)] px-6 py-4 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => router.back()} className="btn-ghost py-1.5 px-3 flex items-center gap-1.5 text-xs">
              <ArrowLeft size={12} /> Back
            </button>
            <div>
              <p className="section-label mb-0 flex items-center gap-1.5">
                <CatalystLogo size={14} /> Interview Prep
              </p>
              <h1 className="text-lg font-black text-[var(--text)]">Role-Specific Interview Questions</h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => router.push("/chat")} className="btn-primary py-2 px-4 text-xs flex items-center gap-2">
              Ask AI Advisor <ArrowRight size={12} />
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto p-6 space-y-6">
        {/* Generate / regen */}
        <div className="card flex items-center justify-between">
          <div>
            <p className="font-bold text-[var(--text)] text-sm">
              {generated ? `${questions.length} questions generated targeting your gaps` : "Generate interview questions tailored to your skill gaps"}
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Questions are specific to the JD and your assessed weak areas — not generic.
            </p>
          </div>
          <button onClick={generate} disabled={loading} className="btn-primary flex items-center gap-2 py-2 px-4 text-sm shrink-0">
            {loading ? <><Loader2 size={13} className="animate-spin" /> Generating...</> :
             generated ? "↻ Regenerate" : <><Mic size={13} /> Generate Questions</>}
          </button>
        </div>

        {error && (
          <div className="p-3 border text-xs" style={{ borderColor: "var(--danger)", background: "var(--danger-bg)", color: "var(--danger)" }}>
            {error}
          </div>
        )}

        {/* Filters */}
        {questions.length > 0 && (
          <div className="flex gap-0 border border-[var(--border)] overflow-hidden w-fit">
            {skills.map(s => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`px-4 py-2 text-xs font-semibold border-r border-[var(--border)] last:border-0 transition-colors ${
                  filter === s ? "bg-[var(--accent)] text-white" : "bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Questions */}
        <div className="space-y-3">
          {filtered.map((q, i) => (
            <div key={i} className="border border-[var(--border)] bg-[var(--bg-card)]">
              <button
                className="w-full flex items-start gap-4 p-4 text-left"
                onClick={() => setExpanded(expanded === i ? null : i)}
              >
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[var(--text-muted)] font-mono text-xs w-5">{String(i + 1).padStart(2, "0")}</span>
                  <span className="tag border" style={DIFF_STYLE[q.difficulty] || {}}>{q.difficulty}</span>
                  <span className="tag">{q.skill}</span>
                </div>
                <p className="flex-1 text-sm font-medium text-[var(--text)] text-left leading-relaxed">{q.question}</p>
                {expanded === i ? <ChevronUp size={14} className="text-[var(--text-muted)] shrink-0 mt-0.5" /> : <ChevronDown size={14} className="text-[var(--text-muted)] shrink-0 mt-0.5" />}
              </button>

              {expanded === i && (
                <div className="border-t border-[var(--border)] p-4 bg-[var(--bg-muted)] space-y-4">
                  {/* Key points */}
                  <div>
                    <p className="section-label mb-2">What a strong answer covers</p>
                    <ul className="space-y-1.5">
                      {q.key_points.map((pt, j) => (
                        <li key={j} className="flex items-start gap-2 text-xs text-[var(--text)]">
                          <span style={{ color: "var(--accent)" }} className="shrink-0 mt-0.5">▸</span>
                          {pt}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {/* Follow-up */}
                  {q.follow_up && (
                    <div className="p-3 border border-[var(--border)] bg-[var(--bg-card)]">
                      <p className="section-label mb-1 flex items-center gap-1.5">⚡ Follow-up</p>
                      <p className="text-xs text-[var(--text-muted)]">{q.follow_up}</p>
                    </div>
                  )}
                  {/* Why asked */}
                  {q.why_asked && (
                    <div className="flex items-start gap-2 text-xs text-[var(--text-muted)]">
                      <HelpCircle size={11} className="shrink-0 mt-0.5" style={{ color: "var(--accent)" }} />
                      <span><strong className="text-[var(--text)]">Why interviewers ask this: </strong>{q.why_asked}</span>
                    </div>
                  )}
                  {/* Suggested answer */}
                  {q.suggested_answer && (
                    <div className="border border-[var(--border)] bg-[var(--bg-card)]">
                      <div className="px-3 py-1.5 bg-[var(--bg-muted)] border-b border-[var(--border)]">
                        <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--success)" }}>
                          ✓ Expected Answer
                        </p>
                      </div>
                      <p className="text-xs text-[var(--text)] leading-relaxed p-3">{q.suggested_answer}</p>
                    </div>
                  )}
                  {/* Practice with AI */}
                  <button
                    onClick={() => {
                      const prompt = `Let's practice this interview question: "${q.question}"`;
                      localStorage.setItem("chat_prefill", prompt);
                      router.push("/chat");
                    }}
                    className="btn-ghost text-xs py-1.5 px-3 flex items-center gap-2"
                  >
                    Practice this with AI Advisor →
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {!generated && !loading && (
          <div className="text-center py-16 text-[var(--text-muted)] text-sm">
            Click "Generate Questions" to get role-specific interview questions targeting your skill gaps.
          </div>
        )}
      </div>
    </main>
  );
}
