import { NextResponse } from "next/server";
import { generateInterviewPrep } from "@/lib/gemini";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { evaluations, jdText } = await req.json();
    const result = await generateInterviewPrep(evaluations || [], jdText || "");
    return NextResponse.json(result);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[interview-prep] ERROR:", msg);
    return NextResponse.json({ error: msg.substring(0, 200) }, { status: 500 });
  }
}
