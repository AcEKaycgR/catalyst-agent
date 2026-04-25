"use client";

import { useEffect, useState, useRef } from "react";
import dynamic from "next/dynamic";
import {
  ExternalLink, Calendar, BookOpen, Map, Briefcase,
  Download, ChevronRight, Loader2, TrendingUp, Target, Sparkles,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, Radar } from "recharts";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const RoadmapViewer = dynamic(() => import("@/components/RoadmapViewer"), {
  ssr: false,
  loading: () => (
    <div className="h-[560px] flex items-center justify-center border border-[var(--border)] bg-[var(--bg-card)]">
      <Loader2 size={24} className="animate-spin text-[var(--text-muted)]" />
    </div>
  ),
});

interface Evaluation {
  skill: string;
  score: number;
  proficiency_level: string;
  strengths: string[];
  gaps: string[];
  reasoning: string;
}

interface PlanItem {
  skill: string;
  priority: "Critical" | "High" | "Medium";
  roadmap_id: string;
  topics: string[];
  resources: { title: string; url: string }[];
  projects: { title: string; description: string }[];
  time_estimate: string;
  adjacent_to: string;
}

interface AssessmentResults {
  evaluations: Evaluation[];
  overall_readiness: number;
  overall_summary: string;
  learning_plan: PlanItem[];
}

interface AssessmentData {
  required_skills: string[];
  candidate_skills: string[];
  missing_skills: string[];
  adjacent_skills: string[];
  recommended_roadmaps: string[];
  localATS: { score: number; matched: string[]; missing: string[] };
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

const PRIORITY_COLOR: Record<string, string> = {
  Critical: "text-red-400 border-red-800 bg-red-950/40",
  High: "text-amber-400 border-amber-800 bg-amber-950/40",
  Medium: "text-blue-400 border-blue-800 bg-blue-950/40",
};

export default function Dashboard() {
  const [results, setResults] = useState<AssessmentResults | null>(null);
  const [assessmentData, setAssessmentData] = useState<AssessmentData | null>(null);
  const [jobs, setJobs] = useState<RemotiveJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [activeRoadmap, setActiveRoadmap] = useState<string | null>(null);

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

    const topSkills = parsedData.candidate_skills?.slice(0, 3).join(",");
    if (topSkills) {
      setJobsLoading(true);
      fetch(`/api/jobs?skills=${encodeURIComponent(topSkills)}`)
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

  const handleExportPDF = async () => {
    if (!exportRef.current) return;
    const { default: html2canvas } = await import("html2canvas");
    const { default: jsPDF } = await import("jspdf");
    const canvas = await html2canvas(exportRef.current, { scale: 1.5, useCORS: true });
    const pdf = new jsPDF("p", "mm", "a4");
    const imgData = canvas.toDataURL("image/png");
    const width = pdf.internal.pageSize.getWidth();
    const height = (canvas.height * width) / canvas.width;
    pdf.addImage(imgData, "PNG", 0, 0, width, height);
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
  const radarData = results.evaluations.map((e) => ({ skill: e.skill.length > 12 ? e.skill.slice(0, 12) + "…" : e.skill, score: e.score * 10 }));
  const gapTopics = results.evaluations.flatMap((e) => e.gaps);
  const knownTopics = assessmentData.candidate_skills || [];

  return (
    <main className="min-h-screen bg-[var(--bg)]">
      {/* Header */}
      <header ref={headerRef} className="border-b border-[var(--border)] bg-[var(--bg-card)] px-6 py-5 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Sparkles size={14} className="text-[var(--accent)]" />
              <span className="section-label mb-0">Catalyst</span>
            </div>
            <h1 className="text-xl font-black text-[var(--text)]">Career Insight Dashboard</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="border border-[var(--border)] bg-[var(--bg-muted)] px-4 py-2 text-center">
              <p className="section-label mb-0">ATS Score</p>
              <p className="text-2xl font-black text-[var(--text)]">{atsScore}%</p>
            </div>
            <div className="border-2 border-[var(--accent)] bg-[var(--bg-muted)] px-4 py-2 text-center">
              <p className="section-label mb-0" style={{ color: "var(--accent)" }}>AI Readiness</p>
              <p className="text-2xl font-black" style={{ color: "var(--accent)" }}>{aiReadiness}%</p>
            </div>
            <button onClick={handleExportPDF} className="btn-ghost flex items-center gap-2 py-2">
              <Download size={14} /> Export PDF
            </button>
          </div>
        </div>
      </header>

      <div ref={exportRef} className="max-w-7xl mx-auto p-6 space-y-10">

        {/* Summary */}
        {results.overall_summary && (
          <section className="reveal-section border border-[var(--accent)] bg-[var(--bg-card)] p-6">
            <p className="section-label">AI Assessment Summary</p>
            <p className="text-[var(--text)] leading-relaxed">{results.overall_summary}</p>
          </section>
        )}

        {/* Charts */}
        <section className="reveal-section grid lg:grid-cols-3 gap-6">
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
                  <Radar dataKey="score" fill="var(--accent)" fillOpacity={0.2} stroke="var(--accent)" strokeWidth={1.5} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* Skill Gap Details */}
        <section className="reveal-section">
          <p className="section-label flex items-center gap-2">
            <Map size={11} /> Critical Skill Gaps
          </p>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {results.evaluations.filter((e) => e.score < 7).map((e, i) => (
              <div key={i} className="card-muted border-l-4" style={{ borderLeftColor: e.score < 4 ? "var(--danger)" : "var(--warning)" }}>
                <div className="flex items-start justify-between mb-2">
                  <p className="font-bold text-[var(--text)]">{e.skill}</p>
                  <span className="tag">{e.proficiency_level}</span>
                </div>
                <p className="text-xs text-[var(--text-muted)] mb-3 leading-relaxed">{e.reasoning}</p>
                {e.gaps.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {e.gaps.map((g, j) => (
                      <span key={j} className="tag">{g}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Missing & Adjacent Skills */}
        {(assessmentData.missing_skills?.length > 0 || assessmentData.adjacent_skills?.length > 0) && (
          <section className="reveal-section grid md:grid-cols-2 gap-6">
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
          <section className="reveal-section">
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
            <RoadmapViewer
              roadmapId={activeRoadmap}
              gapTopics={gapTopics}
              knownTopics={knownTopics}
            />
          </section>
        )}

        {/* Learning Plan */}
        <section className="reveal-section">
          <p className="section-label flex items-center gap-2 mb-6">
            <BookOpen size={11} /> Personalised Learning Plan
          </p>
          <div className="grid md:grid-cols-2 gap-6">
            {results.learning_plan.map((item, i) => (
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
                    <span className={`tag ${PRIORITY_COLOR[item.priority] || ""}`}>{item.priority}</span>
                    <div className="flex items-center gap-1 text-[var(--text-muted)] text-xs">
                      <Calendar size={10} /> {item.time_estimate}
                    </div>
                  </div>
                </div>

                <div>
                  <p className="section-label">Core Topics</p>
                  <div className="flex flex-wrap gap-1.5">
                    {item.topics.map((t, j) => <span key={j} className="tag">{t}</span>)}
                  </div>
                </div>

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
                        <span className="group-hover:text-[var(--accent)]">{r.title}</span>
                        <ExternalLink size={10} />
                      </a>
                    ))}
                  </div>
                </div>

                {item.projects.length > 0 && (
                  <div>
                    <p className="section-label">Build This</p>
                    {item.projects.map((p, j) => (
                      <div key={j} className="p-4 bg-[var(--bg-muted)] border border-[var(--border)]">
                        <p className="font-semibold text-[var(--text)] text-sm flex items-center gap-2 mb-1">
                          <ChevronRight size={12} className="text-[var(--accent)]" /> {p.title}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">{p.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Jobs Section */}
        <section className="reveal-section">
          <p className="section-label flex items-center gap-2 mb-4">
            <Briefcase size={11} /> Jobs Matching Your Current Skills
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
      </div>
    </main>
  );
}
