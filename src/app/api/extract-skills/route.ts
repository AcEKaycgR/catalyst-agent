import { NextResponse } from "next/server";
import { analyzeResumeAndJD } from "@/lib/gemini";
import { parseResumePDF } from "@/lib/parser";

/**
 * Fallback ATS score if Groq doesn't return ats_score.
 * Uses exact normalised string equality — no substring matching.
 */
function computeATSFallback(
  required: string[],
  candidate: string[]
): { score: number; matched: string[]; missing: string[] } {
  if (!required.length) return { score: 0, matched: [], missing: [] };
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const candidateNorms = candidate.map(norm);
  const matched: string[] = [];
  const missing: string[] = [];
  for (const req of required) {
    candidateNorms.some((c) => c === norm(req))
      ? matched.push(req)
      : missing.push(req);
  }
  return {
    score: Math.round((matched.length / required.length) * 100),
    matched,
    missing,
  };
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";

    let resumeText = "";
    let jdText = "";

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("resume") as File | string | null;
      const jdContent = form.get("jd");
      const jdFile = form.get("jd_file") as File | null;
      
      jdText = typeof jdContent === "string" ? jdContent : "";

      if (file && typeof file !== "string") {
        const buffer = Buffer.from(await file.arrayBuffer());
        const parsed = await parseResumePDF(buffer);
        resumeText = parsed?.rawText || "";
        if (!resumeText) {
          const { default: pdfParse } = await import("pdf-parse");
          const result = await pdfParse(buffer);
          resumeText = result.text;
        }
      } else if (typeof file === "string") {
        resumeText = file;
      }

      if (jdFile) {
        const buffer = Buffer.from(await jdFile.arrayBuffer());
        const { default: pdfParse } = await import("pdf-parse");
        const result = await pdfParse(buffer);
        jdText = result.text;
      }
    } else {
      const body = await req.json();
      resumeText = body.resume || "";
      jdText = body.jd || "";
    }

    if (!resumeText || !jdText) {
      return NextResponse.json({ error: "Missing resume or JD" }, { status: 400 });
    }

    // Single Groq call — includes semantic ATS scoring + skill analysis + questions
    const skills = await analyzeResumeAndJD(resumeText, jdText);

    // Use Groq's semantic ATS score (much smarter than keyword matching).
    // Fall back to local computation if Groq omits the field.
    const localATS =
      typeof skills.ats_score === "number" && skills.ats_score > 0
        ? {
            score: skills.ats_score,
            matched: skills.ats_matched || [],
            missing: skills.ats_missing || [],
            feedback: skills.ats_feedback || "",
          }
        : {
            ...computeATSFallback(skills.required_skills, skills.candidate_skills),
            feedback: "",
          };

    return NextResponse.json({
      ...skills,
      localATS,
      resumeText,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    const stack = e instanceof Error ? e.stack : undefined;
    console.error("[extract-skills] ERROR:", msg, stack);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
