"use client";

import { useState, useEffect, useRef } from "react";
import { Upload, FileText, ArrowRight, Loader2, X, CheckCircle2, AlertCircle, Link2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDropzone } from "react-dropzone";
import gsap from "gsap";
import CatalystLogo from "@/components/CatalystLogo";
import { ThemeToggle } from "@/components/ThemeProvider";

type Tab = "paste" | "upload";
type JdTab = "paste" | "url" | "upload";

interface ATSPreview {
  score: number;
  matched: string[];
  missing: string[];
}


export default function Home() {
  const [resumeTab, setResumeTab] = useState<Tab>("paste");
  const [jdTab, setJdTab] = useState<JdTab>("paste");
  const [resumeText, setResumeText] = useState("");
  const [jdText, setJdText] = useState("");
  const [jdUrl, setJdUrl] = useState("");
  const [jdUrlLoading, setJdUrlLoading] = useState(false);
  const [jdUrlError, setJdUrlError] = useState<string | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [jdPdfFile, setJdPdfFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [atsPreview, setAtsPreview] = useState<ATSPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const heroRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const stepsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    tl.from(heroRef.current, { y: 28, duration: 0.7, clearProps: "transform" })
      .from(formRef.current, { y: 20, duration: 0.65, clearProps: "transform" }, "-=0.45")
      .from(stepsRef.current?.children ?? [], { y: 14, stagger: 0.07, duration: 0.4, clearProps: "transform" }, "-=0.3");
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { "application/pdf": [".pdf"] },
    maxFiles: 1,
    onDrop: (files) => { if (files[0]) setPdfFile(files[0]); },
  });

  const { getRootProps: getJdRootProps, getInputProps: getJdInputProps, isDragActive: isJdDragActive } = useDropzone({
    accept: { "application/pdf": [".pdf"] },
    maxFiles: 1,
    onDrop: (files) => { if (files[0]) setJdPdfFile(files[0]); },
  });

  const fetchJdFromUrl = async () => {
    if (!jdUrl.trim()) return;
    setJdUrlLoading(true);
    setJdUrlError(null);
    try {
      const res = await fetch("/api/parse-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: jdUrl }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setJdText(data.text);
      setJdTab("paste"); // switch to paste view to show extracted text
    } catch (e) {
      setJdUrlError(e instanceof Error ? e.message : "Failed to fetch URL");
    } finally {
      setJdUrlLoading(false);
    }
  };

  const handleStart = async () => {
    const effectiveJd = jdText.trim();
    if (resumeTab === "paste" && !resumeText.trim()) return setError("Please paste your resume text.");
    if (resumeTab === "upload" && !pdfFile) return setError("Please upload a resume PDF.");
    if (jdTab === "paste" && !effectiveJd) return setError("Please paste the job description.");
    if (jdTab === "url" && !effectiveJd) return setError("Please fetch a JD from URL first.");
    if (jdTab === "upload" && !jdPdfFile) return setError("Please upload a job description PDF.");

    setLoading(true);
    setAtsPreview(null);
    setError(null);

    try {
      let body: FormData | string;
      const headers: Record<string, string> = {};

      const hasFileUpload = (resumeTab === "upload" && pdfFile) || (jdTab === "upload" && jdPdfFile);

      if (hasFileUpload) {
        const form = new FormData();
        if (resumeTab === "upload" && pdfFile) form.append("resume", pdfFile);
        else form.append("resume_text", resumeText);
        
        if (jdTab === "upload" && jdPdfFile) form.append("jd_file", jdPdfFile);
        else form.append("jd", effectiveJd);
        
        body = form;
      } else {
        body = JSON.stringify({ resume: resumeText, jd: effectiveJd });
        headers["Content-Type"] = "application/json";
      }

      const res = await fetch("/api/extract-skills", { method: "POST", body, headers });
      const data = await res.json();
      if (data.error) throw new Error(data.error);

      setAtsPreview(data.localATS);
      await new Promise(r => setTimeout(r, 800));

      localStorage.setItem("assessment_data", JSON.stringify({
        ...data,
        resumeText: resumeTab === "paste" ? resumeText : data.resumeText,
        jdText: effectiveJd,
      }));
      router.push("/assessment");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const isQuota = msg.includes("429") || msg.includes("quota") || msg.includes("Too Many Requests");
      setError(isQuota
        ? "API rate limit hit. Please wait ~30 seconds and try again."
        : `Error: ${msg.substring(0, 120)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[var(--bg)]">

      {/* Nav */}
      <nav className="border-b border-[var(--border)] bg-[var(--bg-card)] px-6 py-3 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-2.5">
          <CatalystLogo size={26} />
          <span className="font-black text-[var(--text)] text-lg tracking-tight">CATALYST</span>
        </div>
        <div className="flex items-center gap-5 text-[10px] font-bold tracking-[0.15em] uppercase text-[var(--text-muted)]">
          <span className="hidden md:block">AI Skill Agent</span>
          <span className="hidden md:block">roadmap.sh Ecosystem</span>
          <a href="https://roadmap.sh" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent)] transition-colors">roadmap.sh ↗</a>
          <ThemeToggle />
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-6 py-12 md:py-16">
        <div className="grid lg:grid-cols-11 gap-10 lg:gap-16 items-start">

          {/* Hero column */}
          <div ref={heroRef} className="lg:col-span-4 space-y-7">
            <div className="inline-flex items-center gap-2 border border-[var(--accent)] text-[var(--accent)] px-3 py-1 text-[10px] font-black tracking-[0.2em] uppercase">
              <CatalystLogo size={11} /> Catalyst · AI Career Agent
            </div>

            <h1 className="text-4xl md:text-5xl font-black text-[var(--text)] tracking-tight leading-[1.05]">
              Know your gap.<br />
              <span style={{ color: "var(--accent)" }}>Close it fast.</span>
            </h1>

            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Paste your resume and a JD (or paste a link). Catalyst scores your ATS match, runs a live conversational interview, then maps your exact gaps onto the official <strong className="text-[var(--text)]">roadmap.sh</strong> learning paths — with curated resources and role-specific projects.
            </p>

            {/* Step list */}
            <div ref={stepsRef} className="border border-[var(--border)] divide-y divide-[var(--border)]">
              {[
                { n: "01", t: "ATS Score", d: "Groq semantic match · partial credit for transferable skills · not just keyword overlap" },
                { n: "02", t: "Live Skills Quiz", d: "Min. 5 skills · cross-skill scenario questions · 0 AI calls during quiz" },
                { n: "03", t: "Gap Analysis", d: "Concept-level mastery · proficiency 0–10 · adjacent skill paths" },
                { n: "04", t: "Roadmap Plan", d: "Real roadmap.sh topics · curated resources · role-specific projects" },
                { n: "05", t: "Job Matches", d: "Live remote roles · category auto-inferred from your skill set" },
              ].map(({ n, t, d }) => (
                <div key={n} className="flex items-start gap-3 px-4 py-3">
                  <span className="text-[var(--accent)] font-mono text-[9px] font-black pt-0.5 w-4 shrink-0">{n}</span>
                  <div>
                    <p className="text-[var(--text)] text-xs font-bold">{t}</p>
                    <p className="text-[var(--text-muted)] text-[10px] mt-0.5">{d}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 gap-3">
              {[["60+", "Roadmaps"], ["6k+", "Topics"], ["2", "AI Phases"], ["100%", "Open Source"]].map(([n, l]) => (
                <div key={l} className="border border-[var(--border)] px-4 py-3 text-center">
                  <p className="text-xl font-black" style={{ color: "var(--accent)" }}>{n}</p>
                  <p className="text-[9px] text-[var(--text-muted)] uppercase tracking-widest font-bold mt-0.5">{l}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Form column */}
          <div ref={formRef} className="lg:col-span-7 border border-[var(--border)] bg-[var(--bg-card)]">

            {/* Section: Resume */}
            <div className="border-b border-[var(--border)]">
              <div className="px-5 pt-4 pb-1">
                <p className="section-label mb-2">Step 1 — Resume</p>
              </div>
              <div className="flex border-b border-[var(--border)]">
                {(["paste", "upload"] as Tab[]).map(t => (
                  <button key={t} onClick={() => { setResumeTab(t); setError(null); }}
                    className={`flex-1 py-2.5 px-4 text-[10px] font-bold tracking-wider uppercase transition-colors border-b-2 -mb-px ${resumeTab === t ? "border-[var(--accent)] text-[var(--accent)] bg-[var(--bg)]" : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"}`}>
                    {t === "paste" ? <span className="flex items-center justify-center gap-1.5"><FileText size={10} /> Paste Text</span>
                      : <span className="flex items-center justify-center gap-1.5"><Upload size={10} /> Upload PDF</span>}
                  </button>
                ))}
              </div>
              <div className="p-5">
                {resumeTab === "paste" ? (
                  <textarea className="input-field h-36 text-sm" placeholder="Paste your resume — work experience, skills, education..." value={resumeText} onChange={e => setResumeText(e.target.value)} />
                ) : (
                  pdfFile ? (
                    <div className="flex items-center justify-between p-3 border border-[var(--accent)] bg-[var(--bg-muted)]">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-[var(--accent)]" />
                        <span className="text-sm font-medium text-[var(--text)]">{pdfFile.name}</span>
                        <span className="text-xs text-[var(--text-muted)]">{(pdfFile.size / 1024).toFixed(0)} KB</span>
                      </div>
                      <button onClick={() => setPdfFile(null)} className="text-[var(--text-muted)] hover:text-[var(--danger)]"><X size={14} /></button>
                    </div>
                  ) : (
                    <div {...getRootProps()} className={`border-2 border-dashed border-[var(--border)] p-8 text-center cursor-pointer transition-colors ${isDragActive ? "border-[var(--accent)] bg-[var(--bg-muted)]" : "hover:border-[var(--accent)]"}`}>
                      <input {...getInputProps()} />
                      <Upload size={20} className="mx-auto mb-2 text-[var(--text-muted)]" />
                      <p className="text-sm text-[var(--text-muted)]">{isDragActive ? "Drop PDF here" : "Drag & drop resume PDF, or click to browse"}</p>
                    </div>
                  )
                )}
              </div>
            </div>

            {/* Section: Job Description */}
            <div className="border-b border-[var(--border)]">
              <div className="px-5 pt-4 pb-1">
                <p className="section-label mb-2">Step 2 — Job Description</p>
              </div>
              <div className="flex border-b border-[var(--border)]">
                {(["paste", "url", "upload"] as JdTab[]).map(t => (
                  <button key={t} onClick={() => { setJdTab(t); setJdUrlError(null); setError(null); }}
                    className={`flex-1 py-2.5 px-4 text-[10px] font-bold tracking-wider uppercase transition-colors border-b-2 -mb-px ${jdTab === t ? "border-[var(--accent)] text-[var(--accent)] bg-[var(--bg)]" : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"}`}>
                    {t === "paste" ? <span className="flex items-center justify-center gap-1.5"><FileText size={10} /> Paste JD</span>
                      : t === "url" ? <span className="flex items-center justify-center gap-1.5"><Link2 size={10} /> From URL</span>
                      : <span className="flex items-center justify-center gap-1.5"><Upload size={10} /> Upload PDF</span>}
                  </button>
                ))}
              </div>
              <div className="p-5 space-y-3">
                {jdTab === "url" ? (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="url"
                        className="input-field flex-1 py-2.5 text-sm"
                        placeholder="https://jobs.lever.co/company/job-id"
                        value={jdUrl}
                        onChange={e => setJdUrl(e.target.value)}
                        onKeyDown={e => e.key === "Enter" && fetchJdFromUrl()}
                      />
                      <button
                        onClick={fetchJdFromUrl}
                        disabled={jdUrlLoading || !jdUrl.trim()}
                        className="btn-primary px-4 py-2.5 flex items-center gap-2 text-sm whitespace-nowrap disabled:opacity-50"
                      >
                        {jdUrlLoading ? <Loader2 size={13} className="animate-spin" /> : <><Link2 size={13} /> Fetch</>}
                      </button>
                    </div>
                    {jdUrlError && (
                      <div className="flex items-start gap-2 p-2.5 border text-xs" style={{ borderColor: "var(--warning)", background: "var(--warning-bg)", color: "var(--warning)" }}>
                        <AlertCircle size={11} className="shrink-0 mt-0.5" /> {jdUrlError}
                      </div>
                    )}
                    {jdText && !jdUrlError && (
                      <div className="flex items-center gap-2 text-xs" style={{ color: "var(--success)" }}>
                        <CheckCircle2 size={11} /> JD extracted successfully — {jdText.length} characters
                      </div>
                    )}
                    <p className="text-[10px] text-[var(--text-muted)]">Supports LinkedIn, Lever, Greenhouse, Workday, and most job board URLs.</p>
                  </div>
                ) : jdTab === "upload" ? (
                  jdPdfFile ? (
                    <div className="flex items-center justify-between p-3 border border-[var(--accent)] bg-[var(--bg-muted)]">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-[var(--accent)]" />
                        <span className="text-sm font-medium text-[var(--text)]">{jdPdfFile.name}</span>
                        <span className="text-xs text-[var(--text-muted)]">{(jdPdfFile.size / 1024).toFixed(0)} KB</span>
                      </div>
                      <button onClick={() => setJdPdfFile(null)} className="text-[var(--text-muted)] hover:text-[var(--danger)]"><X size={14} /></button>
                    </div>
                  ) : (
                    <div {...getJdRootProps()} className={`border-2 border-dashed border-[var(--border)] p-8 text-center cursor-pointer transition-colors ${isJdDragActive ? "border-[var(--accent)] bg-[var(--bg-muted)]" : "hover:border-[var(--accent)]"}`}>
                      <input {...getJdInputProps()} />
                      <Upload size={20} className="mx-auto mb-2 text-[var(--text-muted)]" />
                      <p className="text-sm text-[var(--text-muted)]">{isJdDragActive ? "Drop JD PDF here" : "Drag & drop job description PDF, or click to browse"}</p>
                    </div>
                  )
                ) : (
                  <textarea
                    className="input-field h-32 text-sm"
                    placeholder="Paste the job description — skills, requirements, responsibilities..."
                    value={jdText}
                    onChange={e => setJdText(e.target.value)}
                  />
                )}
              </div>
            </div>

            {/* Section: ATS Preview + Submit */}
            <div className="p-5 space-y-4">
              {atsPreview && (
                <div className="border border-[var(--border)] bg-[var(--bg-muted)] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="section-label mb-0.5">ATS Score</p>
                      <p className="text-xs text-[var(--text-muted)]">{atsPreview.matched.length} matched · {atsPreview.missing.length} missing</p>
                    </div>
                    <span className="text-3xl font-black" style={{ color: atsPreview.score >= 70 ? "var(--success)" : atsPreview.score >= 40 ? "var(--warning)" : "var(--danger)" }}>
                      {atsPreview.score}%
                    </span>
                  </div>
                  {atsPreview.missing.length > 0 && (
                    <p className="text-xs text-[var(--text-muted)]">
                      <AlertCircle size={10} className="inline mr-1" style={{ color: "var(--warning)" }} />
                      Missing: <strong className="text-[var(--text)]">{atsPreview.missing.slice(0, 7).join(", ")}</strong>
                      {atsPreview.missing.length > 7 && ` +${atsPreview.missing.length - 7} more`}
                    </p>
                  )}
                  <p className="text-[10px] font-semibold" style={{ color: "var(--accent)" }}>✓ Proceeding to AI assessment...</p>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 p-3 border text-xs" style={{ borderColor: "var(--danger)", background: "var(--danger-bg)", color: "var(--danger)" }}>
                  <AlertCircle size={12} className="shrink-0 mt-0.5" /> {error}
                </div>
              )}

              <button onClick={handleStart} disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2.5 py-4 text-sm tracking-wide font-bold">
                {loading ? <><Loader2 size={16} className="animate-spin" /> Analysing profile...</>
                  : <>Initialize Assessment Agent <ArrowRight size={16} /></>}
              </button>

              <p className="text-center text-[var(--text-muted)] text-[10px]">
                Resume processed locally · 2 AI calls total · Nothing stored server-side
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
