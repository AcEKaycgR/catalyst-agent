"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Send, Bot, User, Loader2 } from "lucide-react";
import CatalystLogo from "@/components/CatalystLogo";
import { ThemeToggle } from "@/components/ThemeProvider";

interface Message { role: "user" | "assistant"; content: string }

const SUGGESTED = [
  "Which skill should I learn first?",
  "How long until I'm job-ready?",
  "What free resources do you recommend?",
  "Should I learn TypeScript or Node.js first?",
  "Give me a 30-day study plan",
  "What projects will impress interviewers?",
  "How do I prepare for technical interviews?",
  "What's the fastest path to this role?",
];

export default function ChatPage() {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [context, setContext] = useState<Record<string, unknown>>({});
  const [ready, setReady] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const d = localStorage.getItem("assessment_data");
    const r = localStorage.getItem("assessment_results");
    if (!d) return;

    const ad = JSON.parse(d);
    const ar = r ? JSON.parse(r) : {};

    const ctx = {
      jdText: ad.jdText || "",
      candidateSkills: ad.candidate_skills || [],
      missingSkills: ad.missing_skills || [],
      adjacentSkills: ad.adjacent_skills || [],
      evaluations: ar.evaluations || [],
      overallReadiness: ar.overall_readiness || 0,
      learningPlan: (ar.learning_plan || []).map((p: { skill: string; priority: string; time_estimate: string; adjacent_to: string }) => ({
        skill: p.skill, priority: p.priority, time_estimate: p.time_estimate, adjacent_to: p.adjacent_to,
      })),
    };
    setContext(ctx);
    setReady(true);

    // Check for pre-filled message (from interview prep or learning plan)
    const prefill = localStorage.getItem("chat_prefill");
    if (prefill) {
      localStorage.removeItem("chat_prefill");
      setInput(prefill);
    }

    // Load saved chat history
    const saved = localStorage.getItem("chat_history");
    if (saved) {
      setMessages(JSON.parse(saved));
    } else {
      // Welcome message
      const skills = (ad.missing_skills || []).slice(0, 3).join(", ");
      setMessages([{
        role: "assistant",
        content: `Hi! I'm your AI career advisor. I've reviewed your full assessment — your readiness score is **${ar.overall_readiness || "N/A"}%** and your key gaps are **${skills || "being analysed"}**.\n\nAsk me anything: learning strategy, resources, timelines, or how to approach specific interviews. What would you like to know?`,
      }]);
    }
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
    // Persist chat history
    if (messages.length > 0) {
      localStorage.setItem("chat_history", JSON.stringify(messages.slice(-30)));
    }
  }, [messages]);

  const send = async (text?: string) => {
    const msg = (text || input).trim();
    if (!msg || loading) return;
    setInput("");

    const userMsg: Message = { role: "user", content: msg };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msg,
          context,
          history: updated.slice(-8).map(m => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setMessages(prev => [...prev, { role: "assistant", content: data.reply }]);
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : "Request failed";
      const isQuota = errMsg.includes("quota") || errMsg.includes("429");
      setMessages(prev => [...prev, {
        role: "assistant",
        content: isQuota
          ? "⚠️ API quota hit — please wait ~60 seconds and ask again."
          : `⚠️ Error: ${errMsg.substring(0, 100)}`,
      }]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const clearHistory = () => {
    localStorage.removeItem("chat_history");
    setMessages([]);
  };

  return (
    <main className="min-h-screen bg-[var(--bg)] flex flex-col">
      {/* Header */}
      <header className="border-b border-[var(--border)] bg-[var(--bg-card)] px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <button onClick={() => router.back()} className="btn-ghost py-1.5 px-3 flex items-center gap-1.5 text-xs">
            <ArrowLeft size={12} /> Back
          </button>
          <div>
            <p className="section-label mb-0 flex items-center gap-1.5">
              <CatalystLogo size={14} /> AI Career Advisor
            </p>
            <h1 className="text-base font-black text-[var(--text)]">Ask me about your skill gaps</h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={clearHistory} className="btn-ghost py-1.5 px-3 text-xs text-[var(--text-muted)]">
            Clear history
          </button>
          <ThemeToggle />
        </div>
      </header>

      {/* Suggested prompts — shown when no user messages yet */}
      {messages.filter(m => m.role === "user").length === 0 && ready && (
        <div className="border-b border-[var(--border)] bg-[var(--bg-muted)] px-6 py-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)] mb-2">Suggested questions</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED.map((q, i) => (
              <button
                key={i}
                onClick={() => send(q)}
                className="text-[11px] px-3 py-1.5 border border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors bg-[var(--bg-card)]"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-5 max-w-3xl w-full mx-auto">
        {messages.map((m, i) => (
          <div key={i} className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            {m.role === "assistant" && (
              <div className="w-8 h-8 border border-[var(--accent)] flex items-center justify-center shrink-0 mt-0.5">
                <Bot size={14} className="text-[var(--accent)]" />
              </div>
            )}
            <div
              className={`max-w-[80%] px-4 py-3 text-sm leading-relaxed ${
                m.role === "user"
                  ? "bg-[var(--accent)] text-white"
                  : "bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text)]"
              }`}
              dangerouslySetInnerHTML={{
                __html: m.content
                  .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
                  .replace(/\n/g, "<br/>")
                  .replace(/^• /gm, "• ")
                  .replace(/^\d+\. /gm, (match) => `<span style="color:var(--accent);font-weight:700">${match}</span>`),
              }}
            />
            {m.role === "user" && (
              <div className="w-8 h-8 bg-[var(--accent)] flex items-center justify-center shrink-0 mt-0.5">
                <User size={14} className="text-white" />
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 border border-[var(--accent)] flex items-center justify-center">
              <Loader2 size={14} className="animate-spin text-[var(--accent)]" />
            </div>
            <div className="px-4 py-3 bg-[var(--bg-card)] border border-[var(--border)] text-sm text-[var(--text-muted)]">
              <span className="inline-flex gap-1">
                <span className="animate-bounce" style={{ animationDelay: "0ms" }}>●</span>
                <span className="animate-bounce" style={{ animationDelay: "150ms" }}>●</span>
                <span className="animate-bounce" style={{ animationDelay: "300ms" }}>●</span>
              </span>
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
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === "Enter" && send()}
            disabled={loading || !ready}
            placeholder={ready ? "Ask about your skill gaps, learning plan, resources..." : "Loading your assessment context..."}
            className="input-field flex-1 py-3 disabled:opacity-50"
          />
          <button
            onClick={() => send()}
            disabled={loading || !input.trim() || !ready}
            className="btn-primary px-5 py-3 flex items-center gap-2 disabled:opacity-50"
          >
            <Send size={15} />
          </button>
        </div>
        <p className="text-center text-[10px] text-[var(--text-muted)] mt-2">
          Context-aware advisor · knows your full assessment · history saved locally
        </p>
      </div>
    </main>
  );
}
