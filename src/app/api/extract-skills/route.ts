import { NextResponse } from "next/server";
import { analyzeResumeAndJD } from "@/lib/gemini";
import { calculateATSScore, parseResumePDF } from "@/lib/parser";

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

    const [skills, atsScore] = await Promise.all([
      analyzeResumeAndJD(resumeText, jdText),
      calculateATSScore(resumeText, jdText),
    ]);

    return NextResponse.json({
      ...skills,
      localATS: atsScore,
      resumeText,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    const stack = e instanceof Error ? e.stack : undefined;
    console.error("[extract-skills] ERROR:", msg, stack);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
