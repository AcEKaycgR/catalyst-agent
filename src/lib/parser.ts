// resumix is CJS-compatible; resume-toolkit is ESM-only (dynamic import required)
import { Resumix } from "resumix";

export interface ATSScore {
  score: number;
  matched: string[];
  missing: string[];
}

export interface ParsedResume {
  rawText: string;
  skills: string[];
  experience: string[];
  education: string[];
  contact?: { name?: string; email?: string };
}

export async function parseResumePDF(
  buffer: Buffer
): Promise<ParsedResume | null> {
  try {
    const result = await Resumix.parse(buffer);
    const d = result.data;
    return {
      rawText: result.rawText || "",
      skills: d.skills?.map((s: { name: string }) => s.name).filter(Boolean) || [],
      experience:
        d.experience
          ?.map((e: { title?: string; company?: string }) =>
            [e.title, e.company].filter(Boolean).join(" at ")
          )
          .filter(Boolean) || [],
      education:
        d.education
          ?.map((e: { degree?: string; institution?: string }) =>
            [e.degree, e.institution].filter(Boolean).join(" at ")
          )
          .filter(Boolean) || [],
      contact: d.contact
        ? { name: d.contact.name, email: d.contact.email }
        : undefined,
    };
  } catch {
    return null;
  }
}

export async function calculateATSScore(
  resumeText: string,
  jdText: string
): Promise<ATSScore> {
  try {
    // ESM-only package — must use dynamic import at runtime
    const { scoreATS } = await import("@getkrafter/resume-toolkit");
    const result = scoreATS(resumeText, jdText);
    if (!result) return { score: 0, matched: [], missing: [] };

    const total = result.matched.length + result.missing.length;
    const score =
      total > 0 ? Math.round((result.matched.length / total) * 100) : 0;

    return {
      score,
      matched: result.matched,
      missing: result.missing,
    };
  } catch (e) {
    console.error("[calculateATSScore] error:", e);
    return { score: 0, matched: [], missing: [] };
  }
}
