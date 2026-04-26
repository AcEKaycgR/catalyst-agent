/**
 * AI provider: Groq (llama-3.3-70b-versatile)
 * Higher rate limits than Gemini free tier, better reasoning quality.
 * All functions use structured JSON output with detailed, actionable prompts.
 */
import Groq from "groq-sdk";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || "" });

// Primary model: best quality. Fallback: faster.
const MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-70b-versatile",
  "mixtral-8x7b-32768",
];

function cleanJSON(text: string): string {
  // Strip markdown fences, leading/trailing whitespace
  return text
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .replace(/^[^{[]*/, "") // strip any text before first { or [
    .replace(/[^}\]]*$/, "") // strip any text after last } or ]
    .trim();
}

async function generateWithRetry(systemPrompt: string, userPrompt: string): Promise<string> {
  let lastError: unknown;
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        console.log(`[groq] model=${model} attempt=${attempt + 1}`);
        const completion = await groq.chat.completions.create({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.4,
          max_tokens: 4096,
        });
        return completion.choices[0]?.message?.content || "";
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        const isRateLimit = msg.includes("429") || msg.includes("rate") || msg.includes("Rate");
        if (isRateLimit && attempt === 0) {
          console.log(`[groq] Rate limited on ${model}, waiting 8s...`);
          await new Promise(r => setTimeout(r, 8000));
        } else if (isRateLimit) {
          console.log(`[groq] Rate limited on ${model} again, trying next model...`);
          lastError = e;
          break;
        } else {
          lastError = e;
          break;
        }
      }
    }
  }
  const msg = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`All Groq models exhausted. Last: ${msg.substring(0, 200)}`);
}

// ─── Types ───────────────────────────────────────────────────────────────────

export interface AnalysisResult {
  required_skills: string[];
  candidate_skills: string[];
  missing_skills: string[];
  adjacent_skills: string[];
  assessment_questions: Record<string, string[]>;
  recommended_roadmaps: string[];
}

export interface EvaluationResult {
  evaluations: {
    skill: string;
    score: number;
    proficiency_level: "Beginner" | "Intermediate" | "Advanced";
    strengths: string[];
    gaps: string[];
    reasoning: string;
    specific_knowledge_gaps: string[];
    recommended_subtopics: string[];
  }[];
  overall_readiness: number;
  overall_summary: string;
  calibration_note: string;
  learning_plan: {
    skill: string;
    priority: "Critical" | "High" | "Medium";
    roadmap_id: string;
    topics: string[];
    resources: { title: string; url: string; type: "docs" | "course" | "article" | "video" }[];
    projects: { title: string; description: string; skills_practiced: string[] }[];
    time_estimate: string;
    adjacent_to: string;
    why_this_matters: string;
    quick_wins: string[];
  }[];
}

// ─── Resume + JD Analysis ────────────────────────────────────────────────────

export async function analyzeResumeAndJD(
  resumeText: string,
  jdText: string
): Promise<AnalysisResult> {
  const system = `You are a senior technical recruiter and skills gap analyst with 15 years of experience.
Your assessments are specific, technical, and deeply actionable — never generic or vague.
You always return ONLY valid JSON with no explanation or markdown.`;

  const user = `Analyze this resume and job description in depth.

RESUME:
${resumeText.substring(0, 4000)}

JOB DESCRIPTION:
${jdText.substring(0, 2500)}

Return a JSON object with EXACTLY this structure:
{
  "required_skills": ["skill1", "skill2"],
  "candidate_skills": ["skill1", "skill2"],
  "missing_skills": ["skill1"],
  "adjacent_skills": ["skill1"],
  "assessment_questions": {
    "SkillName": ["Easy question?", "Medium question?", "Hard question?"]
  },
  "recommended_roadmaps": ["frontend"]
}

STRICT RULES:
1. required_skills: ALL technical skills explicitly or implicitly required by the JD (be exhaustive — include frameworks, tools, concepts, methodologies)
2. candidate_skills: ALL skills evidenced in the resume with concrete examples or mentions
3. missing_skills: skills in required_skills NOT evidenced in the resume at all
4. adjacent_skills: 4-6 skills the candidate can REALISTICALLY learn in <8 weeks given their background (e.g. knows React → React Query, knows JS → TypeScript)
5. assessment_questions: pick TOP 5 most critical skills (prioritise ones required by JD + weak/missing in resume)
   - Easy: tests foundational concept knowledge (can answer from book study)
   - Medium: tests practical application (requires real project experience)
   - Hard: tests deep expertise / edge cases / architecture decisions relevant to the SPECIFIC JD ROLE
   - Questions must be specific to the JD context, not generic
6. recommended_roadmaps: ONLY from: frontend, backend, devops, react, nodejs, python, java, android, ai-engineer
7. Return ONLY the JSON object. No prose, no markdown fences.`;

  const text = cleanJSON(await generateWithRetry(system, user));
  try {
    return JSON.parse(text);
  } catch {
    console.error("[analyzeResumeAndJD] JSON parse failed:", text.substring(0, 200));
    return { required_skills: [], candidate_skills: [], missing_skills: [], adjacent_skills: [], assessment_questions: {}, recommended_roadmaps: [] };
  }
}

// ─── Evaluation + Plan ───────────────────────────────────────────────────────

export async function evaluateAndPlan(
  skillQAs: { skill: string; questions: string[]; answers: string[] }[],
  missingSkills: string[],
  adjacentSkills: string[]
): Promise<EvaluationResult> {
  const qaSummary = skillQAs
    .map(s =>
      `=== ${s.skill} ===\n` +
      s.questions.map((q, i) =>
        `Q (${["Easy","Medium","Hard"][i] || "Hard"}): ${q}\nA: ${s.answers[i] || "(no answer)"}`
      ).join("\n")
    )
    .join("\n\n");

  const system = `You are a senior engineering interview panel evaluator with expertise in technical hiring.
You evaluate answers critically and specifically — identifying EXACTLY what the candidate knows and doesn't know.
You never give generic feedback. Your learning plans are concrete, sequenced, and role-specific.
You always return ONLY valid JSON with no explanation or markdown.`;

  const user = `Evaluate these technical interview answers and generate a detailed, personalised learning plan.

SKILL ASSESSMENT Q&A:
${qaSummary}

MISSING SKILLS (not on resume, required by JD): ${missingSkills.join(", ") || "none"}
ADJACENT SKILLS (realistic quick wins): ${adjacentSkills.join(", ") || "none"}

Return a JSON object with EXACTLY this structure:
{
  "evaluations": [
    {
      "skill": "React",
      "score": 7,
      "proficiency_level": "Intermediate",
      "strengths": ["Solid hooks understanding — correctly described useState/useEffect lifecycle", "Good component composition knowledge"],
      "gaps": ["React Query / server-state management", "Performance optimisation (memo, virtualisation)", "Concurrent features (Suspense, transitions)"],
      "reasoning": "Demonstrates solid React fundamentals with correct hook semantics, but answers reveal inexperience with production-scale patterns like data fetching strategies and render optimisation",
      "specific_knowledge_gaps": ["Does not know difference between stale-while-revalidate and cache invalidation", "Unfamiliar with React DevTools profiler workflow", "No mention of error boundaries"],
      "recommended_subtopics": ["TanStack Query data fetching", "React.memo and useMemo patterns", "Code splitting with React.lazy"]
    }
  ],
  "overall_readiness": 58,
  "overall_summary": "3-4 sentence summary of the candidate's technical profile, specific strengths, and the most critical gaps relative to the role",
  "calibration_note": "One sentence: how accurately the candidate knows their own skill level (e.g. 'You slightly underestimate your React skills but significantly overestimate your Node.js depth')",
  "learning_plan": [
    {
      "skill": "TypeScript",
      "priority": "Critical",
      "roadmap_id": "frontend",
      "topics": ["Type System & Inference", "Generics & Conditional Types", "Utility Types (Partial, Pick, Omit)", "TypeScript with React (typed props, hooks, events)", "strict mode & tsconfig"],
      "resources": [
        {"title": "TypeScript Official Handbook", "url": "https://www.typescriptlang.org/docs/handbook/", "type": "docs"},
        {"title": "Total TypeScript by Matt Pocock", "url": "https://www.totaltypescript.com/tutorials", "type": "course"},
        {"title": "Execute Program — TypeScript", "url": "https://www.executeprogram.com/courses/typescript", "type": "course"},
        {"title": "TypeScript Deep Dive (free book)", "url": "https://basarat.gitbook.io/typescript/", "type": "docs"}
      ],
      "projects": [
        {
          "title": "Type-safe API Client",
          "description": "Build a fully typed REST API client for a public API (e.g. GitHub or OpenWeather). Use generic types for request/response shapes, discriminated unions for error handling, and strict tsconfig. This mirrors TypeScript usage in the target role.",
          "skills_practiced": ["Generics", "Utility Types", "strict mode", "API integration"]
        }
      ],
      "time_estimate": "3 weeks",
      "adjacent_to": "JavaScript",
      "why_this_matters": "TypeScript is listed as a hard requirement in the JD and is used across the entire codebase. Without it, you cannot contribute to the existing code.",
      "quick_wins": ["Install ts-node and run TypeScript in 10 minutes", "Add TypeScript to an existing JS project with allowJs", "Type your first React component props in 30 minutes"]
    }
  ]
}

STRICT RULES:
1. score: 0-10 integer. Be critical: 0-3=cannot explain basics, 4-5=textbook knowledge only, 6-7=some practical experience, 8-9=strong practical depth, 10=expert
2. overall_readiness: 0-100 weighted readiness for THIS SPECIFIC ROLE
3. learning_plan: order by priority (Critical first). Focus on adjacent skills first, then missing, then weak assessed skills
4. resources: use REAL URLs (official docs, well-known platforms). Minimum 3 per skill.
5. projects: must be directly relevant to the JD role — not generic CRUD apps
6. roadmap_id: ONLY from: frontend, backend, devops, react, nodejs, python, java, android, ai-engineer
7. time_estimate: realistic weeks estimate (not days)
8. specific_knowledge_gaps: name EXACT concepts/APIs the candidate failed to demonstrate, not vague like "needs more practice"
9. Return ONLY the JSON object.`;

  const text = cleanJSON(await generateWithRetry(system, user));
  try {
    return JSON.parse(text);
  } catch {
    console.error("[evaluateAndPlan] JSON parse failed:", text.substring(0, 300));
    return { evaluations: [], overall_readiness: 0, overall_summary: "Evaluation failed.", calibration_note: "", learning_plan: [] };
  }
}

// ─── AI Chat Advisor ─────────────────────────────────────────────────────────

export async function chatWithAdvisor(
  message: string,
  context: {
    jdText?: string;
    candidateSkills?: string[];
    missingSkills?: string[];
    adjacentSkills?: string[];
    evaluations?: { skill: string; score: number; proficiency_level: string; gaps: string[]; specific_knowledge_gaps?: string[] }[];
    overallReadiness?: number;
    learningPlan?: { skill: string; priority: string; time_estimate: string; adjacent_to: string; why_this_matters?: string }[];
  },
  history: { role: "user" | "assistant"; content: string }[]
): Promise<string> {
  const system = `You are a direct, no-nonsense senior career advisor for software developers.
You have complete knowledge of this candidate's technical assessment. Be specific, practical, and honest.
Never waffle. Never give generic advice. Always reference their specific gaps and skills.
Format responses clearly: use line breaks and bullet points (•) when listing things. Max 5 sentences or 6 bullet points unless asked for more.`;

  const historyMsgs = history.slice(-8).map(h => ({
    role: h.role as "user" | "assistant",
    content: h.content,
  }));

  const contextBlock = `CANDIDATE CONTEXT:
• Job target: ${(context.jdText || "").substring(0, 300)}
• Current skills: ${(context.candidateSkills || []).join(", ")}
• Missing required skills: ${(context.missingSkills || []).join(", ")}
• Adjacent quick wins: ${(context.adjacentSkills || []).join(", ")}
• AI Readiness: ${context.overallReadiness || 0}%
• Skill scores: ${(context.evaluations || []).map(e => `${e.skill} ${e.score}/10`).join(", ")}
• Key gaps: ${(context.evaluations || []).flatMap(e => e.specific_knowledge_gaps || e.gaps || []).slice(0, 8).join(", ")}
• Study plan: ${(context.learningPlan || []).map(p => `${p.skill} (${p.time_estimate})`).join(" → ")}`;

  try {
    const completion = await groq.chat.completions.create({
      model: MODELS[0],
      messages: [
        { role: "system", content: `${system}\n\n${contextBlock}` },
        ...historyMsgs,
        { role: "user", content: message },
      ],
      temperature: 0.6,
      max_tokens: 512,
    });
    return completion.choices[0]?.message?.content || "Sorry, I couldn't generate a response.";
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(msg);
  }
}

// ─── Resume Optimizer ────────────────────────────────────────────────────────

export async function improveResume(
  resumeText: string,
  jdText: string,
  missingKeywords: string[]
): Promise<{
  suggestions: { section: string; original: string; improved: string; keywords_added: string[] }[];
  overall_tips: string[];
}> {
  const system = `You are an expert ATS resume optimizer and technical recruiter.
You write specific, natural-sounding resume rewrites — not keyword-stuffed.
You always return ONLY valid JSON.`;

  const user = `Optimize this resume to better match the job description by naturally integrating missing keywords.

RESUME:
${resumeText.substring(0, 2500)}

JOB DESCRIPTION:
${jdText.substring(0, 1500)}

MISSING KEYWORDS TO INTEGRATE: ${missingKeywords.join(", ")}

Provide 5-6 specific bullet point rewrites that naturally integrate the missing keywords. Also give 3 general tips.

Return ONLY valid JSON:
{
  "suggestions": [
    {
      "section": "Work Experience — [Company Name] / Skills Section / etc.",
      "original": "exact text from their resume (or 'Missing — suggest adding' if not present)",
      "improved": "rewritten version that sounds natural AND includes keywords. Keep the same approximate length.",
      "keywords_added": ["keyword1", "keyword2"]
    }
  ],
  "overall_tips": [
    "Specific, actionable tip referencing the actual JD",
    "tip2",
    "tip3"
  ]
}`;

  const text = cleanJSON(await generateWithRetry(system, user));
  try {
    return JSON.parse(text);
  } catch {
    return { suggestions: [], overall_tips: [] };
  }
}

// ─── Interview Prep ───────────────────────────────────────────────────────────

export async function generateInterviewPrep(
  evaluations: { skill: string; score: number; gaps: string[]; specific_knowledge_gaps?: string[] }[],
  jdText: string
): Promise<{
  questions: {
    skill: string;
    question: string;
    difficulty: "Easy" | "Medium" | "Hard";
    key_points: string[];
    follow_up: string;
    why_asked: string;
  }[];
}> {
  const gapSummary = evaluations
    .filter(e => e.score < 8)
    .map(e => `${e.skill} (score: ${e.score}/10)\n  Gaps: ${[...(e.specific_knowledge_gaps || []), ...(e.gaps || [])].join(", ")}`)
    .join("\n");

  const system = `You are a senior technical interviewer at a top tech company.
Your questions are sharp, specific, and directly probe the candidate's identified weaknesses.
You always return ONLY valid JSON.`;

  const user = `Generate targeted technical interview questions for a candidate with these specific gaps.

JOB DESCRIPTION:
${jdText.substring(0, 1200)}

CANDIDATE'S SPECIFIC GAPS:
${gapSummary}

Generate 10 questions — mix difficulties, focus on the specific gaps listed above. Each question should directly probe a real gap.

Return ONLY valid JSON:
{
  "questions": [
    {
      "skill": "TypeScript",
      "question": "You have a generic function that should return the same type it receives, but also accept an optional transformer. How would you type this in TypeScript?",
      "difficulty": "Hard",
      "key_points": [
        "Should mention generic type parameter T",
        "Should handle the optional transformer with a conditional type or overloads",
        "Bonus: mention ReturnType<typeof fn> utility type"
      ],
      "follow_up": "What happens if the transformer changes the return type? How would you handle that?",
      "why_asked": "Directly tests the generic types gap identified in their assessment"
    }
  ]
}`;

  const text = cleanJSON(await generateWithRetry(system, user));
  try {
    return JSON.parse(text);
  } catch {
    return { questions: [] };
  }
}
