import { NextResponse } from "next/server";
import { chatWithAdvisor } from "@/lib/gemini";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { message, context, history } = await req.json();
    if (!message) return NextResponse.json({ error: "Message required" }, { status: 400 });
    const reply = await chatWithAdvisor(message, context || {}, history || []);
    return NextResponse.json({ reply });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[chat] ERROR:", msg);
    return NextResponse.json({ error: msg.substring(0, 200) }, { status: 500 });
  }
}
