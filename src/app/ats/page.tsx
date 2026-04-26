"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2, XCircle, ArrowLeft, Loader2, Wand2,
  ChevronRight, AlertCircle, Lightbulb, ArrowRight,
} from "lucide-react";
import CatalystLogo from "@/components/CatalystLogo";
import { ThemeToggle } from "@/components/ThemeProvider";

interface ATSData {
  score: number;
  matched: string[];
  missing: string[];
  feedback?: string;
}

interface Suggestion {
  section: string;
  original: string;
  improved: string;
  keywords_added: string[];
}

interface ImprovementResult {
  suggestions: Suggestion[];
  overall_tips: string[];
}

function ScoreGauge({ score }: { score: number }) {
  const color = score >= 70 ? "var(--success)" : score >= 40 ? "var(--warning)" : "var(--danger)";
  const circumference = 2 * Math.PI * 52;
  const dash = (score / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-3">
      <svg width="140" height="140" viewBox="0 0 140 140">
        <circle cx="70" cy="70" r="52" fill="none" stroke="var(--border)" strokeWidth="10" />
        <circle
          cx="70" cy="70" r="52" fill="none"
          stroke={color} strokeWidth="10"
          strokeDasharray={`${dash} ${circumference}`}
          strokeLinecap="butt"
          transform="rotate(-90 70 70)"
          style={{ transition: "stroke-dasharray 1s ease" }}
        />
        <text x="70" y="65" textAnchor="middle" fontSize="28" fontWeight="900" fill={color}>{score}</text>
        <text x="70" y="83" textAnchor="middle" fontSize="11" fill="var(--text-muted)">ATS SCORE</text>
      </svg>
      <p className="text-xs text-[var(--text-muted)] text-center max-w-[160px]">
        {score >= 70 ? "Strong match — you'll pass most ATS filters." :
         score >= 40 ? "Moderate match — some keywords missing." :
         "Weak match — significant keyword gaps."}
      </p>
    </div>
  );
}

export default function ATSPage() {
  const router = useRouter();
  const [ats, setAts] = useState<ATSData | null>(null);
  const [resumeText, setResumeText] = useState("");
  const [jdText, setJdText] = useState("");
  const [improvement, setImprovement] = useState<ImprovementResult | null>(null);
  const [improving, setImproving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = localStorage.getItem("assessment_data");
    if (!d) return;
    const parsed = JSON.parse(d);
    setAts(parsed.localATS || null);
    setResumeText(parsed.resumeText || "");
    setJdText(parsed.jdText || "");
  }, []);

  const runImprove = async () => {
    if (!ats || !resumeText || !jdText) return;
    setImproving(true);
    setError(null);
    try {
      const res = await fetch("/api/improve-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeText, jdText, missingKeywords: ats.missing }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setImprovement(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to generate suggestions");
    } finally {
      setImproving(false);
    }
  };

  if (!ats) {
    return (
      <div className="min-h-screen bg-[var(--bg)] flex items-center justify-center">
        <div className="text-center space-y-3">
          <p className="text-[var(--text-muted)] text-sm">No ATS data found. Complete an assessment first.</p>
          <button onClick={() => router.push("/")} className="btn-primary px-6 py-2 text-sm">
            Start Assessment
          </button>
        </div>
      </div>
    );
  }

  const total = ats.matched.length + ats.missing.length;
  const matchPct = total > 0 ? Math.round((ats.matched.length / total) * 100) : 0;

  return (
    <main className="min-h-screen bg-[var(--bg)]">
      {/* Header */}
      <header className="border-b border-[var(--border)] bg-[var(--bg-card)] px-6 py-4 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => router.back()} className="btn-ghost py-1.5 px-3 flex items-center gap-1.5 text-xs">
              <ArrowLeft size={12} /> Back
            </button>
            <div>
              <p className="section-label mb-0 flex items-center gap-1.5"><CatalystLogo size={14} /> ATS Analysis</p>
              <h1 className="text-lg font-black text-[var(--text)]">Resume–JD Keyword Breakdown</h1>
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

      <div className="max-w-5xl mx-auto p-6 space-y-8">

        {/* Score + Stats Row */}
        <div className="grid md:grid-cols-4 gap-4">
          <div className="md:col-span-1 card flex flex-col items-center justify-center py-6 gap-3">
            <ScoreGauge score={ats.score} />
            {ats.feedback && (
              <p className="text-[10px] text-[var(--text-muted)] text-center leading-relaxed px-2 italic">
                {ats.feedback}
              </p>
            )}
          </div>
          <div className="md:col-span-3 grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[
              { label: "Keywords Matched", value: ats.matched.length, color: "var(--success)" },
              { label: "Keywords Missing", value: ats.missing.length, color: "var(--danger)" },
              { label: "Total Keywords", value: total, color: "var(--accent)" },
              { label: "Match Rate", value: `${matchPct}%`, color: matchPct >= 70 ? "var(--success)" : "var(--warning)" },
              { label: "ATS Score", value: `${ats.score}%`, color: "var(--accent)" },
              { label: "Gaps to Close", value: ats.missing.length, color: "var(--warning)" },
            ].map(({ label, value, color }) => (
              <div key={label} className="card text-center py-4">
                <p className="text-2xl font-black" style={{ color }}>{value}</p>
                <p className="section-label mb-0 mt-1">{label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Keyword breakdown */}
        <div className="grid md:grid-cols-2 gap-6">
          {/* Matched */}
          <div className="card">
            <p className="section-label flex items-center gap-2 mb-4">
              <CheckCircle2 size={11} style={{ color: "var(--success)" }} /> Matched Keywords ({ats.matched.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {ats.matched.map((kw, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border"
                  style={{ borderColor: "var(--success)", color: "var(--success)", background: "var(--success-bg)" }}
                >
                  <CheckCircle2 size={9} /> {kw}
                </span>
              ))}
              {ats.matched.length === 0 && <p className="text-xs text-[var(--text-muted)]">No matching keywords found.</p>}
            </div>
          </div>

          {/* Missing */}
          <div className="card">
            <p className="section-label flex items-center gap-2 mb-4">
              <XCircle size={11} style={{ color: "var(--danger)" }} /> Missing Keywords ({ats.missing.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {ats.missing.map((kw, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border"
                  style={{ borderColor: "var(--danger)", color: "var(--danger)", background: "var(--danger-bg)" }}
                >
                  <XCircle size={9} /> {kw}
                </span>
              ))}
              {ats.missing.length === 0 && (
                <p className="text-xs" style={{ color: "var(--success)" }}>
                  🎉 No missing keywords — excellent match!
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Progress bar visual */}
        <div className="card">
          <p className="section-label mb-3">Keyword Coverage</p>
          <div className="space-y-2">
            <div className="h-4 bg-[var(--bg-muted)] border border-[var(--border)] overflow-hidden">
              <div
                className="h-full transition-all duration-1000"
                style={{ width: `${matchPct}%`, background: "var(--success)" }}
              />
            </div>
            <div className="flex justify-between text-xs text-[var(--text-muted)]">
              <span>{ats.matched.length} matched</span>
              <span>{ats.missing.length} missing</span>
            </div>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-3 leading-relaxed">
            ATS scanners typically filter out candidates below 60–70% keyword match.
            {ats.score < 70 && ` Adding ${Math.ceil(ats.missing.length * 0.4)} more keywords could push your score past 70%.`}
          </p>
        </div>

        {/* AI Improvement Suggestions */}
        <div className="card space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="section-label flex items-center gap-2 mb-1">
                <Wand2 size={11} style={{ color: "var(--accent)" }} /> AI Resume Optimizer
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Get specific bullet-point rewrites that naturally integrate missing keywords.
              </p>
            </div>
            <button
              onClick={runImprove}
              disabled={improving}
              className="btn-primary flex items-center gap-2 py-2 px-4 text-sm"
            >
              {improving ? <><Loader2 size={13} className="animate-spin" /> Analysing...</> : <><Wand2 size={13} /> Optimise Resume</>}
            </button>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 border text-xs" style={{ borderColor: "var(--danger)", background: "var(--danger-bg)", color: "var(--danger)" }}>
              <AlertCircle size={11} className="shrink-0 mt-0.5" /> {error}
            </div>
          )}

          {improvement && (
            <div className="space-y-6">
              {/* Overall tips */}
              {improvement.overall_tips.length > 0 && (
                <div className="p-4 border border-[var(--border)] bg-[var(--bg-muted)]">
                  <p className="section-label flex items-center gap-2 mb-3">
                    <Lightbulb size={10} /> General Tips
                  </p>
                  <ul className="space-y-2">
                    {improvement.overall_tips.map((tip, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-[var(--text)]">
                        <ChevronRight size={10} className="shrink-0 mt-0.5" style={{ color: "var(--accent)" }} />
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Bullet rewrites */}
              <div className="space-y-4">
                <p className="section-label">Specific Rewrites</p>
                {improvement.suggestions.map((s, i) => (
                  <div key={i} className="border border-[var(--border)]">
                    <div className="px-4 py-2 bg-[var(--bg-muted)] border-b border-[var(--border)] flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">{s.section}</span>
                      <div className="flex gap-1">
                        {s.keywords_added.map((kw, j) => (
                          <span key={j} className="tag tag-accent text-[9px]">{kw}</span>
                        ))}
                      </div>
                    </div>
                    <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--border)]">
                      <div className="p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: "var(--danger)" }}>Before</p>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">{s.original}</p>
                      </div>
                      <div className="p-4 bg-[var(--success-bg)]/20">
                        <p className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: "var(--success)" }}>After</p>
                        <p className="text-xs text-[var(--text)] leading-relaxed">{s.improved}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

      </div>
    </main>
  );
}
