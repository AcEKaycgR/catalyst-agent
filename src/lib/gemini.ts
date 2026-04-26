/**
 * AI provider: Groq
 * Model chain is ordered by free-plan TPM (tokens per minute) headroom first,
 * then quality. Key free-plan limits:
 *   llama-4-scout-17b-16e-instruct : 30K TPM  ← PRIMARY  (best throughput)
 *   llama-3.3-70b-versatile        : 12K TPM  ← FALLBACK 1
 *   openai/gpt-oss-120b            :  8K TPM  ← FALLBACK 2 (best quality, low TPM)
 *   qwen/qwen3-32b                 :  6K TPM  ← FALLBACK 3 (emits <think> tags)
 *   llama-3.1-8b-instant           :  6K TPM  ← LAST RESORT
 */
import Groq from "groq-sdk";
import { getAllRoadmapIds } from "./roadmapMatcher";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || "" });

const MODELS = [
  "meta-llama/llama-4-scout-17b-16e-instruct", // 30K TPM — PRIMARY
  "llama-3.3-70b-versatile",                    // 12K TPM — FALLBACK
];

// Chat chain: prioritise responsiveness over max quality
const CHAT_MODELS = [
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "llama-3.3-70b-versatile",
];

function cleanJSON(text: string): string {
  return text
    // Strip Qwen3 / reasoning model thinking blocks
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    // Strip markdown fences
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    // Strip any text before first { or [
    .replace(/^[^{[]*/, "")
    // Strip any text after last } or ]
    .replace(/[^}\]]*$/, "")
    .trim();
}

async function generateWithRetry(
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 8192
): Promise<string> {
  let lastError: unknown;
  for (const model of MODELS) {
    // Cap output tokens to stay within free-plan TPM budgets and model context limits.
    // Setting max\_tokens too high (like 8192 or 16384) causes '413 Request Too Large' errors on Groq.
    const modelMaxTokens = Math.min(maxTokens, 4096);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        console.log(`[groq] model=${model} attempt=${attempt + 1} max_tokens=${modelMaxTokens}`);
        const completion = await groq.chat.completions.create({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.4,
          max_tokens: modelMaxTokens,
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
  /** Detected seniority level — drives question depth */
  role_level: "intern" | "junior" | "mid" | "senior" | "lead";
  /** Semantic ATS score 0-100 (AI-evaluated, not keyword-only) */
  ats_score: number;
  ats_matched: string[];
  ats_missing: string[];
  ats_feedback: string;
  /** For each assessed skill: the specific sub-concepts being tested */
  concept_map: Record<string, string[]>;
  /** For each assessed skill: 3 progressively harder questions + the concept each targets */
  assessment_questions: Record<string, string[]>;
  /** Per-skill question metadata: what concept + aspect each question probes */
  question_context: Record<string, { concept: string; aspect: string }[]>;
  recommended_roadmaps: string[];
}

export type MasteryLevel = "known" | "partial" | "gap" | "not_assessed";

export interface ConceptMastery {
  concept: string;
  mastery: MasteryLevel;
  evidence: string; // short phrase explaining why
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
    /** Concept-level mastery breakdown — the core of deep gap analysis */
    concept_mastery: ConceptMastery[];
  }[];
  overall_readiness: number;
  overall_summary: string;
  calibration_note: string;
  /** Personal written feedback styled like a senior engineer's post-interview debrief */
  mentor_debrief: string;
  learning_plan: {
    skill: string;
    priority: "Critical" | "High" | "Medium";
    roadmap_id: string;
    topics: string[];
    /** Concept-specific action items: exactly what to study and in what order */
    concept_sequence: { concept: string; action: string; why: string }[];
    resources: { title: string; url: string; type: "docs" | "course" | "article" | "video" }[];
    projects: { title: string; description: string; skills_practiced: string[] }[];
    time_estimate: string;
    adjacent_to: string;
    /** Skills that must be solid before tackling this one */
    prerequisites: string[];
    why_this_matters: string;
    quick_wins: string[];
  }[];
  /** Specific job recommendations based on their evaluated skill level */
  recommended_jobs: {
    title: string;
    match_percentage: number;
    why: string;
  }[];
}

// ─── Resume + JD Analysis ────────────────────────────────────────────────────

export async function analyzeResumeAndJD(
  resumeText: string,
  jdText: string
): Promise<AnalysisResult> {
  const roadmapsAvailable = getAllRoadmapIds().join(", ");

  const system = `You are a principal engineer + senior technical recruiter conducting a structured hiring assessment.
You deeply read both the resume AND job description, detect the seniority level, and generate interview questions that would actually separate strong candidates from weak ones at that level.

CRITICAL INSTRUCTION FOR QUESTIONS:
Instead of asking basic isolated conceptual questions for a single skill, you MUST generate complex, real-world scenario questions that COMBINE multiple required skills together. Evaluate how the candidate integrates interrelated knowledge (e.g., combining frontend state management with API fetching, caching, and error handling). Even though the output JSON groups questions under a primary 'SkillName', the questions themselves MUST involve cross-domain scenarios testing interdependent skills. Formulate 3 difficulty levels (Easy, Medium, Hard) that reflect these realistic, integrated work situations.

For interns/juniors: probe fundamentals, cross-skill logical reasoning, and learning capacity.
For mid/senior: probe full-stack or cross-domain production experience, trade-off thinking, debugging interrelated systems.
For senior/lead: probe system design, interdependent architectural decisions, team/process thinking.
You ALWAYS return ONLY valid JSON. Never markdown fences. Never prose.`;

  const user = `Deeply analyse this resume and job description. You must:
1. Detect the role seniority level
2. Score the ATS match SEMANTICALLY
3. Identify ALL of the CRITICAL OR RELEVANT skills required by THIS Job Description (do not arbitrarily limit the number of skills, list all major technical skills required).
4. Generate an integrated concept-level assessment plan with interdependent scenario questions calibrated to the seniority level

RESUME:
${resumeText.substring(0, 4000)}

JOB DESCRIPTION:
${jdText.substring(0, 2500)}

Return a JSON object with EXACTLY this structure:
{
  "required_skills": ["TypeScript", "React", "Node.js"],
  "candidate_skills": ["JavaScript", "React", "REST APIs"],
  "missing_skills": ["TypeScript", "GraphQL"],
  "adjacent_skills": ["TypeScript", "React Query", "Vitest"],
  "role_level": "senior",
  "ats_score": 42,
  "ats_matched": ["React", "REST APIs", "Git"],
  "ats_missing": ["TypeScript", "GraphQL", "TanStack Query"],
  "ats_feedback": "Strong React foundation but missing the TypeScript and modern data-fetching stack this role requires. JavaScript experience transfers directly — TypeScript is the fastest gap to close.",
  "concept_map": {
    "TypeScript": ["type inference & widening", "generics & constraints", "mapped/conditional types", "utility types (Partial/Pick/Omit/Record)", "strict mode & tsconfig", "module augmentation & declaration files"],
    "React": ["reconciliation & virtual DOM", "hooks lifecycle & stale closure traps", "server vs client state mental model", "performance (React.memo/useCallback/virtualization)", "concurrent features & Suspense", "error boundaries & fallback UI"]
  },
  "assessment_questions": {
    "TypeScript": [
      "You're adding TypeScript to an existing JavaScript React codebase. The team insists on allowJs:true to avoid a big-bang rewrite. Walk me through your migration strategy — what do you type first, and how do you prevent the 'any spreading' problem?",
      "You have a generic fetch utility: fetchData<T>(url). A teammate points out that if the server returns a 404, TypeScript still types the result as T. How do you model this with discriminated unions or Result types to make error states type-safe?",
      "The JD specifies strict mode TypeScript. Describe three specific tsconfig flags that strict enables, explain what each catches, and give one real example where each flag would have prevented a runtime bug."
    ]
  },
  "question_context": {
    "TypeScript": [
      {"concept": "incremental migration strategy", "aspect": "practical TS adoption in real codebases without rewriting everything"},
      {"concept": "error modelling with discriminated unions", "aspect": "making failure states explicit and type-safe"},
      {"concept": "strict mode configuration", "aspect": "understanding what strict actually does — not just enabling it blindly"}
    ]
  },
  "recommended_roadmaps": ["frontend", "react"]
}

STRICT RULES:
1. required_skills: ALL skills explicitly or implicitly required — frameworks, tools, patterns, methodologies, soft skills if technical
2. candidate_skills: ALL skills evidenced in resume — extracted from skills section, job titles, project descriptions, tools mentioned
3. missing_skills: required_skills NOT evidenced in resume
4. adjacent_skills: 4-6 skills the candidate can realistically learn in <8 weeks given their specific background — must be related to what they already know
5. role_level: detect from JD title + responsibilities. "intern" = student/trainee, "junior" = 0-2yr, "mid" = 2-5yr, "senior" = 5+yr or explicit "Senior", "lead" = tech lead/staff/principal
6. ats_score: 0-100 SEMANTIC score — award points for:
   - Exact skill matches (full credit)
   - Transferable skills (partial credit: e.g. JavaScript counts toward TypeScript, SQL counts toward database skills)
   - Related tools (partial: Redux Toolkit counts toward state management, even if TanStack Query is asked)
   - Do NOT penalise heavily for missing buzzwords if transferable skills exist
7. ats_matched/ats_missing: based on required_skills vs candidate_skills, but use semantic judgement for partials
8. ats_feedback: 1-2 actionable sentences. Name the strongest match and the single most important gap. Tone: direct but encouraging.
9. concept_map: for EACH of the 5 assessed skills (must match keys in assessment_questions exactly), list 5-7 SPECIFIC sub-concepts that THIS ROLE cares about
   - Not "React basics" → "hooks lifecycle & stale closure traps in a dashboard with 100+ components"
   - For intern/junior: include "fundamentals" and "first-principles reasoning" concepts
   - For senior/lead: include "architectural decision-making" and "team/codebase impact" concepts
10. assessment_questions: MUST include EXACTLY 5 skills (never fewer — if the JD has ≥5 required skills, take the top 5 most critical; if fewer than 5 required skills exist, fill remaining slots with the most relevant adjacent/candidate skills). 3 questions per skill, CALIBRATED BY ROLE LEVEL. Each question MUST weave in context from at least one other related required skill (e.g. a React question should mention how it interacts with TypeScript types or API data fetching). This cross-skill context is mandatory:
    INTERN/JUNIOR — questions should:
    - Test first-principles understanding (can they reason from fundamentals, not just memorise docs?)
    - Include 1 question that requires thinking aloud about a problem they haven't seen before
    - Avoid demanding production war stories they wouldn't have yet
    - Easy: "Explain X concept in your own words and give one example from a project you've built"
    - Medium: "Given this small code snippet with a bug, walk me through how you'd debug it"
    - Hard: "If you had to build [simplified version of JD feature], how would you approach it? What would you research first?"
    MID-LEVEL — questions should:
    - Test practical experience with the specific tools in the JD
    - Medium: scenario-based ("Your team's React app is slow on initial load — what's your debugging process?")
    - Hard: trade-off questions ("When would you choose X over Y? What made you choose it in a past project?")
    SENIOR/LEAD — questions should:
    - Test architectural decisions and trade-offs at scale
    - Include system design reasoning: "How would you design the data layer for [JD feature]?"
    - Include team/process impact: "How would you introduce [technology] to a team that's never used it?"
    - Hard: requires knowing what NOT to do and why
    ALL LEVELS:
    - Questions must name specific technologies, patterns, or scenarios from THIS JD
    - Never ask "What is X?" — always ask "How would you...", "Explain why...", "Given [scenario]..."
11. question_context: for each question, state the concept it targets and the SPECIFIC cognitive skill being tested
12. recommended_roadmaps: 1-3 MOST RELEVANT roadmaps EXACTLY chosen from this list (do not invent names): [${roadmapsAvailable}]
13. Return ONLY the JSON object — no markdown, no explanation, no prose`;

  // Need more tokens for concept_map + question_context + full question set
  while (true) {
    try {
      const text = cleanJSON(await generateWithRetry(system, user, 10240));
      const result = JSON.parse(text);
      // Ensure question_context exists even if Groq omits it
      if (!result.question_context) result.question_context = {};
      if (!result.concept_map) result.concept_map = {};
      return result;
    } catch (e) {
      console.error("[analyzeResumeAndJD] Failed or JSON parse failed. Retrying in 15 seconds...");
      await new Promise(r => setTimeout(r, 15000));
    }
  }
}

// ─── Evaluation + Plan (Chunked Tasks) ───────────────────────────────────────────────────────

async function evaluateSingleSkill(
  qa: { skill: string; questions: string[]; answers: string[] },
  concepts: string[],
  roleLevel: string,
  jdText: string
) {
  const qaSummary = `=== ${qa.skill} ===\\n  Sub-concepts: ${concepts.join(", ")}\\n` +
    qa.questions.map((q, i) => `Q (${["Easy","Medium","Hard"][i] || "Hard"}): ${q}\\nA: ${qa.answers[i] || "SKIP/UNKNOWN"}`).join("\\n");

  const system = `You are a hiring evaluator giving precise feedback. Return ONLY JSON. If the user answered "SKIP" or "I don't know" or gave a blank answer, give them a score of 0, state they skipped it, and mark all tested concepts as gaps. NEVER throw JSON parse errors.`;
  
  const user = `Evaluate this specific skill assessment for a ${roleLevel} role.
JD Context: ${jdText.substring(0, 1000)}

ASSESSMENT:
${qaSummary}

Return a JSON object with this exact structure:
{
  "skill": "${qa.skill}",
  "score": 6,
  "proficiency_level": "Intermediate",
  "strengths": ["string"],
  "gaps": ["string"],
  "reasoning": "string",
  "specific_knowledge_gaps": ["string"],
  "recommended_subtopics": ["string"],
  "concept_mastery": [
    {"concept": "string", "mastery": "known|partial|gap|not_assessed", "evidence": "string"}
  ]
}
If they skipped answers, score=0, mastery="gap", evidence="Skipped by candidate".`;

  while (true) {
    try {
      const text = cleanJSON(await generateWithRetry(system, user, 4096));
      return JSON.parse(text);
    } catch (e) {
      console.error(`[evaluateSingleSkill] Failed for ${qa.skill}. Retrying in 15s...`);
      await new Promise(r => setTimeout(r, 15000));
    }
  }
}

async function generateOverallSummary(
  evaluations: any[],
  missingSkills: string[],
  adjacentSkills: string[],
  roleLevel: string,
  jdText: string
) {
  const evalSummary = evaluations.map(e => `${e.skill}: ${e.score}/10 - Gaps: ${(e.gaps || []).join(", ")}`).join("\\n");
  const system = `You are a principal tech recruiter. Summarize the candidate's skills and recommend jobs based on their current actual level. The 'overall_summary' and 'mentor_debrief' MUST be highly detailed, comprehensive, and multi-paragraph (at least 3 paragraphs each), providing extremely deep insight and specific examples. Return ONLY valid JSON.`;
  const user = `Target Role: ${roleLevel}\nJD: ${jdText.substring(0, 1000)}\n\nEvaluations:\n${evalSummary}\nMissing: ${missingSkills.join(", ")}\nAdjacent: ${adjacentSkills.join(", ")}\n
Return exactly this JSON:
{
  "overall_readiness": 50,
  "overall_summary": "string",
  "calibration_note": "string",
  "mentor_debrief": "string",
  "recommended_jobs": [
    { "title": "Junior Frontend Developer", "match_percentage": 85, "why": "Matches their verified React basics despite missing Senior TS skills." }
  ]
}`;

  while (true) {
    try {
      const text = cleanJSON(await generateWithRetry(system, user, 4096));
      return JSON.parse(text);
    } catch (e) {
      console.error("[generateOverallSummary] Failed. Retrying in 15s...");
      await new Promise(r => setTimeout(r, 15000));
    }
  }
}

async function generateLearningPlanForSkill(
  item: { skill: string; reason: string },
  evaluations: any[],
  roleLevel: string,
  jdText: string,
  roadmapsAvailable: string
) {
  const evalMatch = evaluations.find(e => e.skill === item.skill);
  const gapContext = evalMatch ? `Identified Gaps: ${(evalMatch.specific_knowledge_gaps || []).join(", ")}` : "Status: Missing from JD entirely or an adjacent quick win.";
  const system = `You are a career mentor. Generate a highly detailed, personalized learning plan for one specific skill based on the candidate's actual gaps/needs. Return ONLY JSON.`;

  const user = `Create a learning plan for: ${item.skill}
Reason: ${item.reason}
Context: ${gapContext}
JD Context: ${jdText.substring(0, 800)}

AVAILABLE ROADMAP IDs (use EXACT id from this list — pick the MOST SPECIFIC match, e.g. prefer "aws" over "backend", "ai-engineer" over "backend", "react" over "frontend"):
${roadmapsAvailable}

Return exactly this JSON:
{
  "skill": "${item.skill}",
  "priority": "High",
  "roadmap_id": "exact id from the available list above — most specific match wins",
  "topics": ["string"],
  "concept_sequence": [{"concept": "string", "action": "string", "why": "string"}],
  "resources": [{"title": "string", "url": "string", "type": "docs|course|article|video"}],
  "projects": [{"title": "string", "description": "string", "skills_practiced": ["string"]}],
  "time_estimate": "string",
  "adjacent_to": "string",
  "prerequisites": ["string"],
  "why_this_matters": "string",
  "quick_wins": ["string"]
}`;

  while (true) {
    try {
      const text = cleanJSON(await generateWithRetry(system, user, 4096));
      return JSON.parse(text);
    } catch (e) {
      console.error(`[generateLearningPlanForSkill] Failed for ${item.skill}. Retrying in 15s...`);
      await new Promise(r => setTimeout(r, 15000));
    }
  }
}

export async function evaluateAndPlan(
  skillQAs: { skill: string; questions: string[]; answers: string[] }[],
  missingSkills: string[],
  adjacentSkills: string[],
  conceptMap: Record<string, string[]> = {},
  roleLevel: string = "mid",
  jdText: string = ""
): Promise<EvaluationResult> {
  // Phase A: Evaluate each skill
  const rawEvaluations = await Promise.all(
    skillQAs.map(qa => evaluateSingleSkill(qa, conceptMap[qa.skill] || [], roleLevel, jdText))
  );
  const validEvaluations = rawEvaluations.filter(e => e !== null);

  // Phase B: Overall Summary & Recommended Jobs
  const summaryCall = await generateOverallSummary(validEvaluations, missingSkills, adjacentSkills, roleLevel, jdText);

  // Phase C: Learning Plans
  const roadmapsAvailable = getAllRoadmapIds().join(", ");
  const skillsNeedingPlan = [
    ...missingSkills.map(skill => ({ skill, reason: "Missing from JD" })),
    ...adjacentSkills.map(skill => ({ skill, reason: "Adjacent quick win" })),
    ...validEvaluations.filter(e => e.score < 8).map(e => ({ skill: e.skill, reason: `Assessed score: ${e.score}/10` }))
  ];

  // Deduplicate by skill name (case-insensitive)
  const uniqueSkillsNeedingPlan = Array.from(
    new Map(skillsNeedingPlan.map(item => [item.skill.toLowerCase().trim(), item])).values()
  );
  const topPlansToGenerate = uniqueSkillsNeedingPlan.slice(0, 7);

  const rawPlans = await Promise.all(
    topPlansToGenerate.map(p => generateLearningPlanForSkill(p, validEvaluations, roleLevel, jdText, roadmapsAvailable))
  );
  const validPlans = rawPlans.filter(p => p !== null);

  return {
    evaluations: validEvaluations,
    overall_readiness: summaryCall.overall_readiness || 0,
    overall_summary: summaryCall.overall_summary || "Evaluation complete.",
    calibration_note: summaryCall.calibration_note || "",
    mentor_debrief: summaryCall.mentor_debrief || "",
    recommended_jobs: summaryCall.recommended_jobs || [],
    learning_plan: validPlans
  };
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

  let lastErr: unknown;
  for (const model of CHAT_MODELS) {
    try {
      const completion = await groq.chat.completions.create({
        model,
        messages: [
          { role: "system", content: `${system}\n\n${contextBlock}` },
          ...historyMsgs,
          { role: "user", content: message },
        ],
        temperature: 0.6,
        max_tokens: 512,
      });
      const content = completion.choices[0]?.message?.content || "";
      // Strip think tags from reasoning models if present
      return content.replace(/<think>[\s\S]*?<\/think>/gi, "").trim() || "Sorry, I couldn't generate a response.";
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      const isRateLimit = msg.includes("429") || msg.includes("rate");
      if (isRateLimit) { lastErr = e; continue; }
      throw new Error(msg);
    }
  }
  throw new Error(lastErr instanceof Error ? lastErr.message : String(lastErr));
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
    suggested_answer: string;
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

For the "suggested_answer" field: write the COMPLETE expected answer a strong candidate would give — include actual code snippets (inline, not fenced), specific terminology, concrete examples, and the reasoning behind choices. This is NOT a bullet framework — it is a full written model answer the candidate can study and compare against their own response.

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
      "why_asked": "Directly tests the generic types gap identified in their assessment",
      "suggested_answer": "A complete answer would be: Define T as a type parameter — function process<T>(val: T, transformer?: (v: T) => T): T. The optional transformer parameter is typed as ((v: T) => T) | undefined. The body returns transformer ? transformer(val) : val. This makes the return type always T. For the follow-up about changing return types, you'd use overloads: one signature for when no transformer is passed (returns T), another when a transformer that maps T→U is passed (returns U). This requires conditional types or explicit overload signatures. A senior answer would also mention that at runtime you'd want to narrow with typeof transformer === 'function' before calling it."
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
