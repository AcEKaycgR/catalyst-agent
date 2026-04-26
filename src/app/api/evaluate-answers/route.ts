import { NextResponse } from "next/server";
import { evaluateAndPlan } from "@/lib/gemini";
import { enrichPlanWithTopics } from "@/lib/roadmapMatcher";

export async function POST(req: Request) {
  try {
    const { skillQAs, missingSkills, adjacentSkills, conceptMap, roleLevel, jdText } =
      await req.json();

    if (!skillQAs || !Array.isArray(skillQAs)) {
      return NextResponse.json({ error: "Missing skillQAs" }, { status: 400 });
    }

    const evaluation = await evaluateAndPlan(
      skillQAs,
      missingSkills || [],
      adjacentSkills || [],
      conceptMap || {},
      roleLevel || "mid",
      jdText || ""
    );

    const enrichedPlan = enrichPlanWithTopics(evaluation.learning_plan || []);

    return NextResponse.json({
      ...evaluation,
      learning_plan: enrichedPlan,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[evaluate-answers] ERROR:", msg, e instanceof Error ? e.stack : "");
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
