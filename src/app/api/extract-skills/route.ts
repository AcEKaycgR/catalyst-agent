import { NextResponse } from "next/server";
import { analyzeResumeAndJD } from "@/lib/gemini";
import { parseResumePDF } from "@/lib/parser";

/**
 * Compute ATS score from Groq-extracted skill lists.
 * Uses normalised exact-string match so "React" doesn't accidentally match
 * "React Testing Library", and "Git" doesn't match "GitHub Actions".
 * Candidate list comes from Groq so it's already clean (no "(4 yrs)" noise).
 */
function computeATSFromSkills(
  required: string[],
  candidate: string[]
): { score: number; matched: string[]; missing: string[] } {
  if (!required.length) return { score: 0, matched: [], missing: [] };

  // Normalise: lowercase, strip punctuation/spaces for comparison
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

  const candidateNorms = candidate.map(norm);

  const matched: string[] = [];
  const missing: string[] = [];

  for (const req of required) {
    const reqNorm = norm(req);
    // Exact normalised match only — avoids React matching React Testing Library
    const hit = candidateNorms.some((c) => c === reqNorm);
    if (hit) matched.push(req);
    else missing.push(req);
  }

  const score = Math.round((matched.length / required.length) * 100);
  return { score, matched, missing };
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";

    let resumeText = "";
    let jdText = "";

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("resume") as File | null;
      jdText = (form.get("jd") as string) || "";

      if (file) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const parsed = await parseResumePDF(buffer);
        resumeText = parsed?.rawText || "";
        if (!resumeText) {
          const { default: pdfParse } = await import("pdf-parse");
          const result = await pdfParse(buffer);
          resumeText = result.text;
        }
      }
    } else {
      const body = await req.json();
      resumeText = body.resume || "";
      jdText = body.jd || "";
    }

    if (!resumeText || !jdText) {
      return NextResponse.json({ error: "Missing resume or JD" }, { status: 400 });
    }

    // Single Groq call — analysis includes both skill extraction & question generation
    const skills = await analyzeResumeAndJD(resumeText, jdText);

    // Derive ATS score from Groq's skill lists — far more accurate than bag-of-words
    const localATS = computeATSFromSkills(
      skills.required_skills,
      skills.candidate_skills
    );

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
