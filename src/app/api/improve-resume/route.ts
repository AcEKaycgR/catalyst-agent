import { NextResponse } from "next/server";
import { improveResume } from "@/lib/gemini";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { resumeText, jdText, missingKeywords } = await req.json();
    const result = await improveResume(resumeText || "", jdText || "", missingKeywords || []);
    return NextResponse.json(result);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[improve-resume] ERROR:", msg);
    return NextResponse.json({ error: msg.substring(0, 200) }, { status: 500 });
  }
}
