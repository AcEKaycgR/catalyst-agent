"use client";

import React, { useEffect, useState, useRef } from "react";
import dynamic from "next/dynamic";
import {
  ExternalLink, Calendar, BookOpen, Map, Briefcase,
  Download, ChevronRight, Loader2, TrendingUp, Target,
  MessageSquare, BarChart2, Mic, CheckSquare, Square, Clock,
  GitBranch, User2, ArrowRight, Menu, X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar } from "recharts";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import CatalystLogo from "@/components/CatalystLogo";
import { ThemeToggle } from "@/components/ThemeProvider";

const RoadmapViewer = dynamic(() => import("@/components/RoadmapViewer"), {
  ssr: false,
  loading: () => (
    <div className="h-[560px] flex items-center justify-center border border-[var(--border)] bg-[var(--bg-card)]">
      <Loader2 size={24} className="animate-spin text-[var(--text-muted)]" />
    </div>
  ),
});

interface ConceptMastery {
  concept: string;
  mastery: "known" | "partial" | "gap" | "not_assessed";
  evidence: string;
}

interface Evaluation {
  skill: string;
  score: number;
  proficiency_level: string;
  strengths: string[];
  gaps: string[];
  reasoning: string;
  specific_knowledge_gaps?: string[];
  recommended_subtopics?: string[];
  concept_mastery?: ConceptMastery[];
}

interface PlanItem {
  skill: string;
  priority: "Critical" | "High" | "Medium";
  roadmap_id: string;
  topics: string[];
  concept_sequence?: { concept: string; action: string; why: string }[];
  resources: { title: string; url: string; type?: string }[];
  projects: { title: string; description: string; skills_practiced?: string[] }[];
  time_estimate: string;
  adjacent_to: string;
  prerequisites?: string[];
  why_this_matters?: string;
  quick_wins?: string[];
}

interface AssessmentResults {
  evaluations: Evaluation[];
  overall_readiness: number;
  overall_summary: string;
  calibration_note?: string;
  mentor_debrief?: string;
  learning_plan: PlanItem[];
  recommended_jobs?: {
    title: string;
    why: string;
    match_percentage: number;
  }[];
}

interface AssessmentData {
  required_skills: string[];
  candidate_skills: string[];
  missing_skills: string[];
  adjacent_skills: string[];
  recommended_roadmaps: string[];
  role_level?: "intern" | "junior" | "mid" | "senior" | "lead";
  jdText?: string;
  localATS: { score: number; matched: string[]; missing: string[]; feedback?: string };
}

interface RemotiveJob {
  id: number;
  url: string;
  title: string;
  company_name: string;
  company_logo_url: string;
  tags: string[];
  job_type: string;
  salary: string;
}

gsap.registerPlugin(ScrollTrigger);

const PRIORITY_STYLE: Record<string, React.CSSProperties> = {
  Critical: { color: "var(--danger)", borderColor: "var(--danger)", background: "var(--danger-bg)" },
  High: { color: "var(--warning)", borderColor: "var(--warning)", background: "var(--warning-bg)" },
  Medium: { color: "var(--accent)", borderColor: "var(--accent)", background: "transparent" },
};

export default function Dashboard() {
  const [results, setResults] = useState<AssessmentResults | null>(null);
  const [assessmentData, setAssessmentData] = useState<AssessmentData | null>(null);
  const [jobs, setJobs] = useState<RemotiveJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [activeRoadmap, setActiveRoadmap] = useState<string | null>(null);
  const [completedTopics, setCompletedTopics] = useState<Set<string>>(new Set());
  const [activeSection, setActiveSection] = useState<string>("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const router = useRouter();

  const headerRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const r = localStorage.getItem("assessment_results");
    const d = localStorage.getItem("assessment_data");
    if (!r || !d) return;

    const parsedResults: AssessmentResults = JSON.parse(r);
    const parsedData: AssessmentData = JSON.parse(d);
    setResults(parsedResults);
    setAssessmentData(parsedData);

    if (parsedData.recommended_roadmaps?.[0]) {
      setActiveRoadmap(parsedData.recommended_roadmaps[0]);
    }

    // Load progress tracker
    const saved = localStorage.getItem("completed_topics");
    if (saved) setCompletedTopics(new Set(JSON.parse(saved)));

    // Use required_skills (what the JD demands) as primary search signal — more accurate than candidate skills
    const requiredSkills = parsedData.required_skills?.slice(0, 4) || parsedData.candidate_skills?.slice(0, 4) || [];
    const jobSearchSkills = requiredSkills.join(",");
    // Extract the job title from the first meaningful line of the JD
    const jdRole = (parsedData.jdText || "")
      .split("\n")
      .map((l: string) => l.trim())
      .find((l: string) => l.length > 5 && l.length < 80) || "";
    if (jobSearchSkills) {
      setJobsLoading(true);
      const params = new URLSearchParams({ skills: jobSearchSkills });
      if (jdRole) params.set("role", jdRole);
      if (parsedData.role_level) params.set("level", parsedData.role_level);
      fetch(`/api/jobs?${params.toString()}`)
        .then((r) => r.json())
        .then((d) => setJobs(d.jobs || []))
        .catch(() => {})
        .finally(() => setJobsLoading(false));
    }
  }, []);

  useEffect(() => {
    if (!results) return;
    // Only animate y-position on scroll — opacity stays at 1 so content is
    // always readable even if ScrollTrigger hasn't fired yet
    const sections = document.querySelectorAll(".reveal-section");
    sections.forEach((el) => {
      gsap.from(el, {
        y: 18,
        duration: 0.5,
        ease: "power2.out",
        clearProps: "transform",
        scrollTrigger: { trigger: el, start: "top 92%", toggleActions: "play none none none" },
      });
    });
    return () => ScrollTrigger.getAll().forEach((t) => t.kill());
  }, [results]);

  // Scroll-based sidebar tracker — deferred via rAF so it never blocks the browser scroll thread
  useEffect(() => {
    if (!results) return;
    const OFFSET = 110;
    let rafId = 0;
    let lastId = "";
    const handleScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const sections = document.querySelectorAll("[data-dash-section]");
        let currentId = "";
        sections.forEach((el) => {
          if (el.getBoundingClientRect().top <= OFFSET) currentId = el.id;
        });
        if (currentId && currentId !== lastId) {
          lastId = currentId;
          setActiveSection(currentId);
        }
      });
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => {
      window.removeEventListener("scroll", handleScroll);
      cancelAnimationFrame(rafId);
    };
  }, [results]);

  const toggleTopic = (key: string) => {
    setCompletedTopics(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      localStorage.setItem("completed_topics", JSON.stringify(Array.from(next)));
      return next;
    });
  };

  const handleExportPDF = async () => {
    if (!exportRef.current) return;
    const { default: html2canvas } = await import("html2canvas");
    const { default: jsPDF } = await import("jspdf");

    const element = exportRef.current;

    // Capture the FULL scrollable height — not just the visible viewport
    const canvas = await html2canvas(element, {
      scale: 1.5,
      useCORS: true,
      scrollY: -window.scrollY,
      windowWidth: element.scrollWidth,
      // Force full element height so nothing gets cut off
      height: element.scrollHeight,
    });

    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("p", "mm", "a4");
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    // Total rendered height in PDF mm units
    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    // Slice the canvas across as many A4 pages as needed
    let remainingHeight = imgHeight;
    let page = 0;

    while (remainingHeight > 0) {
      if (page > 0) pdf.addPage();
      // Shift the image upward by one page-height each time
      pdf.addImage(imgData, "PNG", 0, -(page * pageHeight), imgWidth, imgHeight);
      remainingHeight -= pageHeight;
      page++;
    }

    pdf.save("catalyst-learning-plan.pdf");
  };

  if (!results || !assessmentData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)]">
        <Loader2 size={32} className="animate-spin text-[var(--accent)]" />
      </div>
    );
  }

  const atsScore = assessmentData.localATS?.score || 0;
  const aiReadiness = results.overall_readiness;
  const chartData = results.evaluations.map((e) => ({ name: e.skill, score: e.score }));
  // Give 0 scores a tiny boost on the radar so the shape doesn't fully collapse, making dots visible
  const radarData = results.evaluations.map((e) => ({ skill: e.skill.length > 12 ? e.skill.slice(0, 12) + "…" : e.skill, score: e.score === 0 ? 5 : e.score * 10 }));
  const gapTopics = results.evaluations.flatMap((e) => e.gaps);
  const knownTopics = assessmentData.candidate_skills || [];
  // Deduplicate learning plan by skill name (case-insensitive)
  // Note: using reduce instead of new Map() because `Map` is shadowed by the lucide-react Map icon import
  const uniquePlan: PlanItem[] = results.learning_plan.reduce<PlanItem[]>((acc, item) => {
    const key = item.skill.toLowerCase().trim();
    if (!acc.some((p) => p.skill.toLowerCase().trim() === key)) acc.push(item);
    return acc;
  }, []);
  const strongSkills = results.evaluations.filter((e) => e.score >= 7);

  const sidebarItems = [
    { id: "sec-summary",  label: "Summary",        icon: <BarChart2 size={10} />,    show: !!results.overall_summary },
    { id: "sec-mentor",   label: "Mentor Debrief", icon: <User2 size={10} />,         show: !!results.mentor_debrief },
    { id: "sec-heatmap",  label: "Concept Map",    icon: <GitBranch size={10} />,     show: results.evaluations.some((e) => e.concept_mastery && e.concept_mastery.length > 0) },
    { id: "sec-timeline", label: "Timeline",       icon: <Clock size={10} />,         show: uniquePlan.length > 0 },
    { id: "sec-charts",   label: "Charts",         icon: <TrendingUp size={10} />,    show: true },
    { id: "sec-gaps",     label: "Skill Gaps",     icon: <Target size={10} />,        show: results.evaluations.some((e) => e.score < 7) },
    { id: "sec-strong",   label: "Strong Skills",  icon: <CheckSquare size={10} />,   show: strongSkills.length > 0 },
    { id: "sec-missing",  label: "Missing Skills", icon: <ArrowRight size={10} />,    show: !!(assessmentData.missing_skills?.length || assessmentData.adjacent_skills?.length) },
    { id: "sec-roadmap",  label: "Roadmap",        icon: <Map size={10} />,           show: !!activeRoadmap },
    { id: "sec-plan",     label: "Learning Plan",  icon: <BookOpen size={10} />,      show: uniquePlan.length > 0 },
    { id: "sec-ai-jobs",  label: "AI Job Roles",   icon: <Briefcase size={10} />,     show: !!(results.recommended_jobs && results.recommended_jobs.length > 0) },
    { id: "sec-live",     label: "Live Jobs",      icon: <Briefcase size={10} />,     show: true },
  ].filter((item) => item.show);

  return (
    <main className="min-h-screen bg-[var(--bg)]">
      {/* Header */}
      <header ref={headerRef} className="border-b border-[var(--border)] bg-[var(--bg-card)] px-6 py-5 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <CatalystLogo size={18} />
              <span className="section-label mb-0">CATALYST</span>
              {assessmentData.role_level && (
                <span className="text-[9px] font-black tracking-[0.15em] uppercase px-2 py-0.5 border"
                  style={{ borderColor: "var(--accent)", color: "var(--accent)" }}>
                  {assessmentData.role_level} role
                </span>
              )}
            </div>
            <h1 className="text-xl font-black text-[var(--text)]">Career Insight Dashboard</h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <button onClick={() => router.push("/ats")} className="btn-ghost flex items-center gap-1.5 py-2 px-3 text-xs">
              <BarChart2 size={12} /> ATS Detail
            </button>
            <button onClick={() => router.push("/interview")} className="btn-ghost flex items-center gap-1.5 py-2 px-3 text-xs">
              <Mic size={12} /> Interview Prep
            </button>
            <button onClick={() => router.push("/chat")} className="btn-ghost flex items-center gap-1.5 py-2 px-3 text-xs">
              <MessageSquare size={12} /> Ask AI
            </button>
            <div className="border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-2 text-center">
              <p className="section-label mb-0">ATS</p>
              <p className="text-xl font-black text-[var(--text)]">{atsScore}%</p>
            </div>
            <div className="border-2 border-[var(--accent)] bg-[var(--bg-muted)] px-3 py-2 text-center">
              <p className="section-label mb-0" style={{ color: "var(--accent)" }}>AI Ready</p>
              <p className="text-xl font-black" style={{ color: "var(--accent)" }}>{aiReadiness}%</p>
            </div>
            <button onClick={handleExportPDF} className="btn-ghost flex items-center gap-1.5 py-2 px-3 text-xs">
              <Download size={12} /> PDF
            </button>
            <ThemeToggle />
            <button
              onClick={() => setSidebarOpen(true)}
              className="xl:hidden btn-ghost p-2 flex items-center justify-center"
              aria-label="Open navigation"
            >
              <Menu size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile sidebar overlay — shown via hamburger on <xl screens */}
      {sidebarOpen && (
        <div className="xl:hidden fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setSidebarOpen(false)}
          />
          {/* Panel — slides in from the right, matching the hamburger button position */}
          <div className="relative w-64 bg-[var(--bg-card)] border-l border-[var(--border)] flex flex-col h-full overflow-y-auto z-10">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)] sticky top-0 bg-[var(--bg-card)]">
              <p className="text-[9px] font-black uppercase tracking-[0.15em] text-[var(--text-muted)]">Navigate</p>
              <button onClick={() => setSidebarOpen(false)} className="btn-ghost p-1">
                <X size={14} />
              </button>
            </div>
            <nav className="px-2 py-3 space-y-0.5">
              {sidebarItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 text-left px-3 py-2.5 text-xs transition-colors ${
                    activeSection === item.id
                      ? "bg-[var(--accent)] text-white font-semibold"
                      : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-muted)]"
                  }`}
                >
                  <span className="shrink-0 opacity-70">{item.icon}</span>
                  {item.label}
                </button>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* Page body: sidebar + scrollable content */}
      <div className="flex">

        {/* Left sidebar — hidden below xl */}
        <aside className="hidden xl:flex flex-col w-52 shrink-0 sticky top-[89px] self-start h-[calc(100vh-89px)] overflow-y-auto border-r border-[var(--border)] bg-[var(--bg-card)] z-10">
          <p className="px-4 pt-4 pb-2 text-[9px] font-black uppercase tracking-[0.15em] text-[var(--text-muted)]">Sections</p>
          <nav className="px-2 pb-4 space-y-0.5">
            {sidebarItems.map((item) => (
              <button
                key={item.id}
                onClick={() => document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                className={`w-full flex items-center gap-2 text-left px-3 py-2 text-xs transition-colors ${
                  activeSection === item.id
                    ? "bg-[var(--accent)] text-white font-semibold"
                    : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-muted)]"
                }`}
              >
                <span className="shrink-0 opacity-70">{item.icon}</span>
                {item.label}
              </button>
            ))}
          </nav>
        </aside>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          <div ref={exportRef} className="max-w-6xl mx-auto p-6 space-y-10">

        {/* Summary + Calibration */}
        {results.overall_summary && (
          <section id="sec-summary" data-dash-section className="reveal-section grid md:grid-cols-3 gap-4" style={{ scrollMarginTop: "96px" }}>
            <div className="md:col-span-2 border border-[var(--accent)] bg-[var(--bg-card)] p-6">
              <p className="section-label flex items-center gap-1.5 mb-2">
                <CatalystLogo size={12} /> AI Assessment Summary
              </p>
              <p className="text-[var(--text)] leading-relaxed text-sm">{results.overall_summary}</p>
            </div>
            {results.calibration_note && (
              <div className="card border-l-4" style={{ borderLeftColor: "var(--warning)" }}>
                <p className="section-label mb-2">Self-Calibration</p>
                <p className="text-xs text-[var(--text)] leading-relaxed">{results.calibration_note}</p>
                <div className="mt-3 space-y-1">
                  {results.evaluations.slice(0, 3).map((e, i) => (
                    <div key={i} className="flex items-center justify-between text-[10px]">
                      <span className="text-[var(--text-muted)]">{e.skill}</span>
                      <span className="font-bold" style={{ color: e.score >= 7 ? "var(--success)" : e.score >= 4 ? "var(--warning)" : "var(--danger)" }}>
                        {e.score}/10 · {e.proficiency_level}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Mentor Debrief */}
        {results.mentor_debrief && (
          <section id="sec-mentor" data-dash-section className="reveal-section border border-[var(--border)] bg-[var(--bg-card)] p-6" style={{ scrollMarginTop: "96px" }}>
            <p className="section-label flex items-center gap-2 mb-4">
              <User2 size={11} style={{ color: "var(--accent)" }} /> Senior Engineer&apos;s Debrief
            </p>
            <div className="flex gap-4">
              <div className="w-9 h-9 border-2 border-[var(--accent)] flex items-center justify-center shrink-0 text-[var(--accent)] font-black text-sm">
                SE
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-[var(--text)] mb-1">Post-Interview Feedback</p>
                <p className="text-xs text-[var(--text-muted)] mb-0.5">From your assessment panel — written directly to you</p>
                <div className="mt-3 p-4 border-l-4 bg-[var(--bg-muted)]" style={{ borderLeftColor: "var(--accent)" }}>
                  <p className="text-sm text-[var(--text)] leading-relaxed italic">&ldquo;{results.mentor_debrief}&rdquo;</p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Concept Mastery Heatmap */}
        {results.evaluations.some(e => e.concept_mastery && e.concept_mastery.length > 0) && (
          <section id="sec-heatmap" data-dash-section className="reveal-section" style={{ scrollMarginTop: "96px" }}>
            <p className="section-label flex items-center gap-2">
              <GitBranch size={11} /> Concept-Level Mastery Map
            </p>
            <p className="text-xs text-[var(--text-muted)] mb-4">
              Exactly which sub-concepts within each skill are strong, partial, or missing — based on your interview answers.
            </p>
            <div className="space-y-4">
              {results.evaluations
                .filter(e => e.concept_mastery && e.concept_mastery.length > 0)
                .map((e, ei) => (
                  <div key={ei} className="card">
                    <div className="flex items-center justify-between mb-3">
                      <p className="font-bold text-[var(--text)] text-sm">{e.skill}</p>
                      <div className="flex items-center gap-3 text-[10px] text-[var(--text-muted)]">
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 inline-block" style={{ background: "var(--success)" }} /> Known
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 inline-block" style={{ background: "var(--warning)" }} /> Partial
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 inline-block" style={{ background: "var(--danger)" }} /> Gap
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 inline-block border border-[var(--border)] bg-[var(--bg-muted)]" /> Not assessed
                        </span>
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {e.concept_mastery!.map((cm, ci) => {
                        const colors: Record<string, { bg: string; border: string; text: string }> = {
                          known:        { bg: "var(--success-bg)", border: "var(--success)", text: "var(--success)" },
                          partial:      { bg: "var(--warning-bg)", border: "var(--warning)", text: "var(--warning)" },
                          gap:          { bg: "var(--danger-bg)",  border: "var(--danger)",  text: "var(--danger)" },
                          not_assessed: { bg: "var(--bg-muted)",   border: "var(--border)",  text: "var(--text-muted)" },
                        };
                        const c = colors[cm.mastery] || colors.not_assessed;
                        const icon = { known: "✓", partial: "~", gap: "✗", not_assessed: "—" }[cm.mastery];
                        return (
                          <div
                            key={ci}
                            className="p-3 border"
                            style={{ borderColor: c.border, background: c.bg }}
                            title={cm.evidence}
                          >
                            <div className="flex items-start gap-2">
                              <span className="text-xs font-black shrink-0 mt-0.5" style={{ color: c.text }}>{icon}</span>
                              <div>
                                <p className="text-xs font-semibold text-[var(--text)] leading-tight">{cm.concept}</p>
                                <p className="text-[10px] text-[var(--text-muted)] mt-0.5 leading-relaxed">{cm.evidence}</p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-3 flex gap-2">
                      {[
                        { label: "known", count: e.concept_mastery!.filter(c => c.mastery === "known").length },
                        { label: "partial", count: e.concept_mastery!.filter(c => c.mastery === "partial").length },
                        { label: "gap", count: e.concept_mastery!.filter(c => c.mastery === "gap").length },
                      ].map(({ label, count }) => count > 0 && (
                        <span key={label} className="text-[10px] text-[var(--text-muted)]">
                          {count} {label}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          </section>
        )}

        {/* Study Timeline */}
        {uniquePlan.length > 0 && (() => {
          let weekCursor = 0;
          const items = uniquePlan.map(item => {
            const match = item.time_estimate.match(/(\d+)/);
            const weeks = match ? parseInt(match[1]) : 2;
            const start = weekCursor;
            weekCursor += weeks;
            return { ...item, startWeek: start, weeks };
          });
          const totalWeeks = weekCursor;
          const today = new Date();
          return (
            <section id="sec-timeline" data-dash-section className="reveal-section card" style={{ scrollMarginTop: "96px" }}>
              <div className="flex items-center justify-between mb-4">
                <p className="section-label flex items-center gap-2 mb-0">
                  <Clock size={11} /> Weekly Study Plan — {totalWeeks} weeks to job-ready
                </p>
                <span className="text-xs text-[var(--text-muted)]">Starting {today.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
              </div>
              <div className="space-y-3">
                {items.map((item, i) => {
                  const startDate = new Date(today); startDate.setDate(today.getDate() + item.startWeek * 7);
                  const endDate = new Date(today); endDate.setDate(today.getDate() + (item.startWeek + item.weeks) * 7);
                  const pct = (item.weeks / totalWeeks) * 100;
                  const offset = (item.startWeek / totalWeeks) * 100;
                  return (
                    <div key={i} className="flex items-center gap-4">
                      <div className="w-32 shrink-0">
                        <p className="text-xs font-bold text-[var(--text)] truncate">{item.skill}</p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          {startDate.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} –{" "}
                          {endDate.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                        </p>
                      </div>
                      <div className="flex-1 h-6 bg-[var(--bg-muted)] border border-[var(--border)] relative overflow-hidden">
                        <div
                          className="absolute top-0 h-full flex items-center px-2"
                          style={{
                            left: `${offset}%`,
                            width: `${pct}%`,
                            background: item.priority === "Critical" ? "var(--danger)" :
                                        item.priority === "High" ? "var(--warning)" : "var(--accent)",
                            opacity: 0.85,
                          }}
                        >
                          <span className="text-white text-[9px] font-bold truncate">{item.time_estimate}</span>
                        </div>
                      </div>
                      <span className="tag border shrink-0" style={PRIORITY_STYLE[item.priority] || {}}>{item.priority}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 pt-4 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>📅 Job-ready target: <strong className="text-[var(--text)]">{new Date(today.getTime() + totalWeeks * 7 * 86400000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</strong></span>
                <a
                  href={`https://calendar.google.com/calendar/render?action=TEMPLATE&text=Catalyst+Study+Plan&dates=${today.toISOString().replace(/[-:]/g,"").split(".")[0]}Z/${new Date(today.getTime()+totalWeeks*7*86400000).toISOString().replace(/[-:]/g,"").split(".")[0]}Z&details=Learning+plan+from+Catalyst+AI+Assessment`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 hover:text-[var(--accent)] transition-colors"
                >
                  <ExternalLink size={10} /> Add to Google Calendar
                </a>
              </div>
            </section>
          );
        })()}

        {/* Charts */}
        <section id="sec-charts" data-dash-section className="reveal-section grid lg:grid-cols-3 gap-6" style={{ scrollMarginTop: "96px" }}>
          <div className="lg:col-span-2 card">
            <p className="section-label flex items-center gap-2">
              <TrendingUp size={11} /> Skill Proficiency Matrix
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 10]} tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 0 }}
                    labelStyle={{ color: "var(--text)", fontWeight: 700 }}
                    itemStyle={{ color: "var(--accent)" }}
                  />
                  <Bar
                    dataKey="score"
                    fill="var(--accent)"
                    radius={0}
                    barSize={40}
                    minPointSize={4}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card">
            <p className="section-label flex items-center gap-2">
              <Target size={11} /> Proficiency Radar
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid stroke="var(--border)" />
                  <PolarAngleAxis dataKey="skill" tick={{ fill: "var(--text-muted)", fontSize: 10 }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar dataKey="score" fill="var(--accent)" fillOpacity={0.2} stroke="var(--accent)" strokeWidth={1.5} dot={{ r: 4, fill: "var(--accent)" }} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* Skill Gap Details */}
        <section id="sec-gaps" data-dash-section className="reveal-section" style={{ scrollMarginTop: "96px" }}>
          <p className="section-label flex items-center gap-2">
            <Map size={11} /> Critical Skill Gaps
          </p>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {results.evaluations.filter((e) => e.score < 7).map((e, i) => (
              <div key={i} className="card-muted border-l-4 space-y-3" style={{ borderLeftColor: e.score < 4 ? "var(--danger)" : "var(--warning)" }}>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-bold text-[var(--text)]">{e.skill}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="tag">{e.proficiency_level}</span>
                      <span className="text-xs font-black" style={{ color: e.score < 4 ? "var(--danger)" : e.score < 7 ? "var(--warning)" : "var(--success)" }}>
                        {e.score}/10
                      </span>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-[var(--text)] leading-relaxed">{e.reasoning}</p>
                {(e.specific_knowledge_gaps || e.gaps).length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">Specific gaps</p>
                    <ul className="space-y-1">
                      {(e.specific_knowledge_gaps || e.gaps).slice(0, 4).map((g, j) => (
                        <li key={j} className="flex items-start gap-1.5 text-xs text-[var(--text-muted)]">
                          <span style={{ color: "var(--danger)" }} className="shrink-0">✗</span> {g}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {e.strengths.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">Strengths</p>
                    <ul className="space-y-1">
                      {e.strengths.slice(0, 2).map((s, j) => (
                        <li key={j} className="flex items-start gap-1.5 text-xs text-[var(--text-muted)]">
                          <span style={{ color: "var(--success)" }} className="shrink-0">✓</span> {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Skills I'm Good At */}
        {strongSkills.length > 0 && (
          <section id="sec-strong" data-dash-section className="reveal-section" style={{ scrollMarginTop: "96px" }}>
            <p className="section-label flex items-center gap-2">
              <CheckSquare size={11} style={{ color: "var(--success)" }} /> Skills You&apos;re Strong At
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {strongSkills.map((e, i) => (
                <div key={i} className="card border-l-4 space-y-3" style={{ borderLeftColor: "var(--success)" }}>
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-bold text-[var(--text)]">{e.skill}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="tag" style={{ borderColor: "var(--success)", color: "var(--success)", background: "var(--success-bg)" }}>{e.proficiency_level}</span>
                        <span className="text-xs font-black" style={{ color: "var(--success)" }}>{e.score}/10</span>
                      </div>
                    </div>
                  </div>
                  {e.strengths.length > 0 && (
                    <ul className="space-y-1">
                      {e.strengths.slice(0, 3).map((s, j) => (
                        <li key={j} className="flex items-start gap-1.5 text-xs text-[var(--text-muted)]">
                          <span style={{ color: "var(--success)" }} className="shrink-0">✓</span> {s}
                        </li>
                      ))}
                    </ul>
                  )}
                  {e.reasoning && (
                    <p className="text-xs text-[var(--text)] leading-relaxed border-l-2 pl-2" style={{ borderLeftColor: "var(--success)" }}>
                      {e.reasoning.substring(0, 120)}{e.reasoning.length > 120 ? "…" : ""}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Missing & Adjacent Skills */}
        {(assessmentData.missing_skills?.length > 0 || assessmentData.adjacent_skills?.length > 0) && (
          <section id="sec-missing" data-dash-section className="reveal-section grid md:grid-cols-2 gap-6" style={{ scrollMarginTop: "96px" }}>
            {assessmentData.missing_skills?.length > 0 && (
              <div className="card">
                <p className="section-label">Missing Required Skills</p>
                <div className="flex flex-wrap gap-2">
                  {assessmentData.missing_skills.map((s, i) => (
                    <span key={i} className="tag" style={{ borderColor: "var(--danger)", color: "var(--danger)", background: "var(--danger-bg)" }}>{s}</span>
                  ))}
                </div>
              </div>
            )}
            {assessmentData.adjacent_skills?.length > 0 && (
              <div className="card">
                <p className="section-label">Adjacent Skills to Acquire Next</p>
                <div className="flex flex-wrap gap-2">
                  {assessmentData.adjacent_skills.map((s, i) => (
                    <span key={i} className="tag tag-accent">{s}</span>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Roadmap Visualization */}
        {activeRoadmap && (
          <section id="sec-roadmap" data-dash-section className="reveal-section" style={{ scrollMarginTop: "96px" }}>
            <div className="flex items-center justify-between mb-4">
              <p className="section-label mb-0 flex items-center gap-2">
                <Map size={11} /> Interactive Roadmap
              </p>
              <div className="flex gap-0 border border-[var(--border)] overflow-hidden">
                {assessmentData.recommended_roadmaps?.map((id) => (
                  <button
                    key={id}
                    onClick={() => setActiveRoadmap(id)}
                    className={`px-4 py-1.5 text-xs font-semibold transition-colors border-r border-[var(--border)] last:border-0 ${
                      activeRoadmap === id
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {id}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-[var(--text-muted)] mb-3 flex items-center gap-2">
              <ExternalLink size={10} style={{ color: "var(--accent)" }} />
              Click any topic node to open its curated resources on roadmap.sh
              <span className="flex items-center gap-1 ml-1">
                <span className="w-2.5 h-2.5 inline-block" style={{ background: "var(--success)" }} /> known
                <span className="w-2.5 h-2.5 inline-block ml-1" style={{ background: "var(--warning)" }} /> gap to fill
              </span>
            </p>
            <RoadmapViewer
              roadmapId={activeRoadmap}
              gapTopics={gapTopics}
              knownTopics={knownTopics}
            />
          </section>
        )}

        {/* Learning Plan */}
        <section id="sec-plan" data-dash-section className="reveal-section" style={{ scrollMarginTop: "96px" }}>
          <p className="section-label flex items-center gap-2 mb-6">
            <BookOpen size={11} /> Personalised Learning Plan
          </p>
          <div className="grid md:grid-cols-2 gap-6">
            {uniquePlan.map((item, i) => (
              <div key={i} className="card space-y-5 border-t-4" style={{
                borderTopColor:
                  item.priority === "Critical" ? "var(--danger)" :
                  item.priority === "High" ? "var(--warning)" : "var(--accent)"
              }}>
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--text)]">{item.skill}</h3>
                    {item.adjacent_to && (
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        Builds on: <strong className="text-[var(--text)]">{item.adjacent_to}</strong>
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="tag border" style={PRIORITY_STYLE[item.priority] || {}}>{item.priority}</span>
                    <div className="flex items-center gap-1 text-[var(--text-muted)] text-xs">
                      <Calendar size={10} /> {item.time_estimate}
                    </div>
                  </div>
                </div>
                {/* Prerequisites */}
                {item.prerequisites && item.prerequisites.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Prerequisites:</span>
                    {item.prerequisites.map((p, pi) => (
                      <React.Fragment key={pi}>
                        <span className="tag" style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}>{p}</span>
                        {pi < item.prerequisites!.length - 1 && (
                          <ArrowRight size={10} className="text-[var(--text-muted)]" />
                        )}
                      </React.Fragment>
                    ))}
                    <ArrowRight size={10} className="text-[var(--accent)]" />
                    <span className="tag" style={{ borderColor: "var(--accent)", color: "var(--accent)" }}>{item.skill}</span>
                  </div>
                )}

                {item.why_this_matters && (
                  <div className="p-2.5 border-l-2 bg-[var(--bg-muted)]" style={{ borderLeftColor: "var(--accent)" }}>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)] mb-0.5">Why this matters</p>
                    <p className="text-xs text-[var(--text-muted)]">{item.why_this_matters}</p>
                  </div>
                )}

                <div>
                  <p className="section-label">Core Topics</p>
                  <div className="flex flex-wrap gap-1.5">
                    {item.topics.map((t, j) => {
                      const key = `${item.skill}::${t}`;
                      const done = completedTopics.has(key);
                      return (
                        <button
                          key={j}
                          onClick={() => toggleTopic(key)}
                          className={`tag flex items-center gap-1 cursor-pointer transition-colors ${done ? "line-through opacity-50" : ""}`}
                          style={done ? { borderColor: "var(--success)", color: "var(--success)", background: "var(--success-bg)" } : {}}
                        >
                          {done ? <CheckSquare size={9} /> : <Square size={9} />} {t}
                        </button>
                      );
                    })}
                  </div>
                  {item.topics.length > 0 && (
                    <p className="text-[10px] text-[var(--text-muted)] mt-1.5">
                      {item.topics.filter(t => completedTopics.has(`${item.skill}::${t}`)).length}/{item.topics.length} completed
                    </p>
                  )}
                </div>

                {item.quick_wins && item.quick_wins.length > 0 && (
                  <div className="p-3 border border-[var(--border)] bg-[var(--bg-muted)]">
                    <p className="section-label mb-2">⚡ Quick Wins (start today)</p>
                    <ul className="space-y-1">
                      {item.quick_wins.map((qw, j) => (
                        <li key={j} className="flex items-start gap-2 text-xs text-[var(--text)]">
                          <span style={{ color: "var(--accent)" }} className="shrink-0 font-bold">{j + 1}.</span> {qw}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Concept Sequence — ordered learning path */}
                {item.concept_sequence && item.concept_sequence.length > 0 && (
                  <div>
                    <p className="section-label flex items-center gap-1.5">
                      <GitBranch size={9} /> Concept Learning Sequence
                    </p>
                    <div className="space-y-2">
                      {item.concept_sequence.map((cs, j) => (
                        <div key={j} className="border border-[var(--border)] p-3 flex items-start gap-3">
                          <div className="w-5 h-5 border border-[var(--accent)] flex items-center justify-center text-[10px] font-black text-[var(--accent)] shrink-0 mt-0.5">
                            {j + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-[var(--text)]">{cs.concept}</p>
                            <p className="text-xs text-[var(--text-muted)] mt-0.5">{cs.action}</p>
                            <p className="text-[10px] mt-1 italic" style={{ color: "var(--warning)" }}>
                              Why now: {cs.why}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="section-label">Resources</p>
                  <div className="space-y-2">
                    {item.resources.map((r, j) => (
                      <a
                        key={j}
                        href={r.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-2.5 border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--text-muted)] text-xs transition-colors group"
                      >
                        <span className="group-hover:text-[var(--accent)] flex items-center gap-2">
                          {r.type && <span className="tag text-[8px] py-0 px-1">{r.type}</span>}
                          {r.title}
                        </span>
                        <ExternalLink size={10} />
                      </a>
                    ))}
                  </div>
                </div>

                {item.projects.length > 0 && (
                  <div>
                    <p className="section-label">Build This</p>
                    {item.projects.map((p, j) => (
                      <div key={j} className="p-4 bg-[var(--bg-muted)] border border-[var(--border)] space-y-2">
                        <p className="font-semibold text-[var(--text)] text-sm flex items-center gap-2">
                          <ChevronRight size={12} className="text-[var(--accent)]" /> {p.title}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">{p.description}</p>
                        <div className="flex gap-2 flex-wrap pt-1">
                          <a
                            href={`https://roadmap.sh/${item.roadmap_id}`}
                            target="_blank" rel="noopener noreferrer"
                            className="text-[10px] flex items-center gap-1 text-[var(--accent)] hover:underline"
                          >
                            <ExternalLink size={9} /> View roadmap.sh/{item.roadmap_id}
                          </a>
                          <button
                            onClick={() => {
                              const prompt = `Help me plan how to build: "${p.title}". Context: ${p.description}`;
                              localStorage.setItem("chat_prefill", prompt);
                              router.push("/chat");
                            }}
                            className="text-[10px] flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
                          >
                            <MessageSquare size={9} /> Discuss with AI Advisor →
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Quick action bar */}
                <div className="flex gap-2 pt-1 border-t border-[var(--border)]">
                  <button
                    onClick={() => { router.push("/interview"); }}
                    className="text-[10px] flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
                  >
                    <Mic size={9} /> Interview prep
                  </button>
                  <button
                    onClick={() => {
                      localStorage.setItem("chat_prefill", `What's the fastest way to learn ${item.skill}?`);
                      router.push("/chat");
                    }}
                    className="text-[10px] flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
                  >
                    <MessageSquare size={9} /> Ask AI about {item.skill}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* AI Recommended Job Roles */}
        {results.recommended_jobs && results.recommended_jobs.length > 0 && (
          <section id="sec-ai-jobs" data-dash-section className="reveal-section" style={{ scrollMarginTop: "96px" }}>
            <p className="section-label flex items-center gap-2 mb-4">
              <Target size={11} /> AI Recommended Job Roles (Skill-Matched)
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {results.recommended_jobs.map((job, i) => (
                <div key={i} className="card ring-1 ring-[var(--accent)] ring-opacity-20 hover:ring-opacity-100 transition-all">
                  <div className="flex items-start justify-between mb-2">
                    <p className="font-semibold text-[var(--text)] text-sm">{job.title}</p>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-sm bg-[var(--accent)] text-white">{job.match_percentage}% Match</span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed italic border-l-2 pl-2" style={{ borderLeftColor: "var(--accent)" }}>&ldquo;{job.why}&rdquo;</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Live Jobs Section */}
        <section id="sec-live" data-dash-section className="reveal-section" style={{ scrollMarginTop: "96px" }}>
          <p className="section-label flex items-center gap-2 mb-4">
            <Briefcase size={11} /> Live Openings (Remotive)
          </p>
          {jobsLoading ? (
            <div className="flex items-center gap-3 p-6 border border-[var(--border)]">
              <Loader2 size={16} className="animate-spin text-[var(--text-muted)]" />
              <span className="text-sm text-[var(--text-muted)]">Fetching remote job listings...</span>
            </div>
          ) : jobs.length > 0 ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {jobs.map((job) => (
                <a
                  key={job.id}
                  href={job.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="card hover:border-[var(--accent)] transition-colors group"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <p className="font-semibold text-[var(--text)] text-sm group-hover:text-[var(--accent)] transition-colors leading-tight">{job.title}</p>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">{job.company_name}</p>
                    </div>
                    <ExternalLink size={12} className="text-[var(--text-muted)] group-hover:text-[var(--accent)] shrink-0 mt-0.5" />
                  </div>
                  {job.salary && <p className="text-xs font-semibold text-[var(--accent)] mb-2">{job.salary}</p>}
                  <div className="flex flex-wrap gap-1">
                    {job.tags?.slice(0, 4).map((t, i) => <span key={i} className="tag">{t}</span>)}
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <div className="p-6 border border-[var(--border)] text-sm text-[var(--text-muted)]">
              No matching remote jobs found. Try again later.
            </div>
          )}
        </section>

        {/* Footer CTA */}
        <section className="reveal-section border border-[var(--accent)] bg-[var(--bg-card)] p-8 text-center">
          <p className="section-label text-center">Full Ecosystem</p>
          <h3 className="text-2xl font-black text-[var(--text)] mb-2">Master the Complete Roadmap</h3>
          <p className="text-[var(--text-muted)] mb-6 text-sm">
            Dive into the full interactive roadmaps on roadmap.sh to see the big picture.
          </p>
          <div className="flex justify-center flex-wrap gap-3">
            {assessmentData.recommended_roadmaps?.map((id) => (
              <a
                key={id}
                href={`https://roadmap.sh/${id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary px-6 py-2 text-sm capitalize"
              >
                {id} Roadmap →
              </a>
            ))}
          </div>
        </section>
          </div>{/* end max-w-6xl */}
        </div>{/* end flex-1 */}
      </div>{/* end flex */}
    </main>
  );
}
