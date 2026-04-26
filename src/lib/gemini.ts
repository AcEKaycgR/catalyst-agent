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

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || "" });

const MODELS = [
  "meta-llama/llama-4-scout-17b-16e-instruct", // 30K TPM — handles our full calls easily
  "llama-3.3-70b-versatile",                    // 12K TPM — reliable proven model
  "openai/gpt-oss-120b",                        // 8K TPM  — best quality, rate-limits fast
  "qwen/qwen3-32b",                             // 6K TPM  — strong but emits <think> tags
  "llama-3.1-8b-instant",                       // 6K TPM  — fast last resort
];

// Chat chain: prioritise responsiveness over max quality
const CHAT_MODELS = [
  "llama-3.3-70b-versatile",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "llama-3.1-8b-instant",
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
    // Cap output tokens to stay within free-plan TPM budgets.
    // TPM = input + output tokens per minute — leave ~40% headroom for input.
    // llama-4-scout: 30K TPM → 16K output safe
    // llama-3.3-70b: 12K TPM →  8K output safe
    // gpt-oss-120b:   8K TPM →  4K output safe (low TPM despite high quality)
    // qwen3-32b:      6K TPM →  4K output safe
    // llama-3.1-8b:   6K TPM →  4K output safe
    const modelMaxTokens =
      model === "meta-llama/llama-4-scout-17b-16e-instruct" ? Math.min(maxTokens, 16384)
    : model === "llama-3.3-70b-versatile"                   ? Math.min(maxTokens, 8192)
    : model === "openai/gpt-oss-120b"                       ? Math.min(maxTokens, 4096)
    : Math.min(maxTokens, 4096);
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
}

// ─── Resume + JD Analysis ────────────────────────────────────────────────────

export async function analyzeResumeAndJD(
  resumeText: string,
  jdText: string
): Promise<AnalysisResult> {
  const system = `You are a principal engineer conducting a structured technical hiring assessment.
You identify exactly which sub-concepts within each skill the candidate knows vs doesn't know.
Your questions probe specific concepts — not "do you know React?" but "Explain the trade-off between useCallback and useMemo in a component that renders 10k rows."
You always return ONLY valid JSON. Never markdown fences. Never prose.`;

  const user = `Deeply analyse this resume and job description. Generate a concept-level skills assessment plan.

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
  "concept_map": {
    "TypeScript": ["type inference & widening", "generics & constraints", "mapped/conditional types", "utility types (Partial/Pick/Omit/Record)", "strict mode & tsconfig", "declaration files & module augmentation"],
    "React": ["reconciliation & virtual DOM", "hooks lifecycle & closure traps", "context vs state management", "performance (memo/callback/virtualisation)", "concurrent features & Suspense", "patterns (compound components, render props, HOC)"]
  },
  "assessment_questions": {
    "TypeScript": [
      "You have a function that accepts an object and returns a new object with all optional keys required. Write the TypeScript signature using utility types.",
      "Your team uses a shared Config type across 5 packages. New fields keep breaking downstream consumers. How would you model this with TypeScript to prevent runtime errors?",
      "Explain when you'd use a conditional type versus a mapped type, and give a production example where you've used each."
    ]
  },
  "question_context": {
    "TypeScript": [
      {"concept": "utility types", "aspect": "Partial/Required/Record usage in real code"},
      {"concept": "type safety across modules", "aspect": "declaration merging and module boundaries"},
      {"concept": "advanced type programming", "aspect": "conditional vs mapped types — design decision"}
    ]
  },
  "recommended_roadmaps": ["frontend"]
}

STRICT RULES:
1. required_skills: ALL skills explicitly/implicitly required by JD — frameworks, tools, patterns, methodologies
2. candidate_skills: ALL skills with concrete evidence in resume (projects, tools mentioned, tech used)
3. missing_skills: in required_skills but NOT evidenced in resume
4. adjacent_skills: 4-6 skills realistically learnable in <8 weeks given the candidate's specific background
5. concept_map: for each of the TOP 5 assessed skills, list 5-7 SPECIFIC sub-concepts that matter for THIS ROLE
   - These must be the actual concepts the JD cares about, not generic sub-topics
   - Examples: not "React basics" but "hooks closure traps and stale state bugs"
6. assessment_questions: TOP 5 most critical skills — 3 questions each (Easy → Medium → Hard)
   - Easy: tests a specific concept from concept_map — can answer with study but requires precision
   - Medium: tests practical application — "you're building X, how do you handle Y?" — requires real experience
   - Hard: tests architectural depth — trade-offs, edge cases, design decisions, relevant to the JD ROLE
   - Questions must name specific technologies, patterns, or scenarios from the JD
   - Never ask "What is X?" — always ask "How would you..." or "Explain the trade-off between..." or "Given this scenario..."
7. question_context: for each skill, for each question, the concept it targets and specific aspect being probed
8. recommended_roadmaps: ONLY from: frontend, backend, devops, react, nodejs, python, java, android, ai-engineer
9. Return ONLY the JSON object.`;

  // Need more tokens for concept_map + question_context + full question set
  const text = cleanJSON(await generateWithRetry(system, user, 10240));
  try {
    const result = JSON.parse(text);
    // Ensure question_context exists even if Groq omits it
    if (!result.question_context) result.question_context = {};
    if (!result.concept_map) result.concept_map = {};
    return result;
  } catch {
    console.error("[analyzeResumeAndJD] JSON parse failed:", text.substring(0, 200));
    return { required_skills: [], candidate_skills: [], missing_skills: [], adjacent_skills: [], concept_map: {}, assessment_questions: {}, question_context: {}, recommended_roadmaps: [] };
  }
}

// ─── Evaluation + Plan ───────────────────────────────────────────────────────

export async function evaluateAndPlan(
  skillQAs: { skill: string; questions: string[]; answers: string[] }[],
  missingSkills: string[],
  adjacentSkills: string[],
  conceptMap: Record<string, string[]> = {}
): Promise<EvaluationResult> {
  const qaSummary = skillQAs
    .map(s => {
      const concepts = conceptMap[s.skill] ? `  Key concepts for this skill: ${conceptMap[s.skill].join(", ")}\n` : "";
      return `=== ${s.skill} ===\n${concepts}` +
        s.questions.map((q, i) =>
          `Q (${["Easy","Medium","Hard"][i] || "Hard"}): ${q}\nA: ${s.answers[i] || "(not answered — recorded as gap)"}`
        ).join("\n");
    })
    .join("\n\n");

  const system = `You are a senior engineering interview panel evaluator.
You evaluate answers by checking which SPECIFIC SUB-CONCEPTS within a skill were demonstrated vs missed.
"knows React" is meaningless — "understands reconciliation, has production experience with hooks, but confused server state with client state" is what you write.
Return ONLY valid JSON. No markdown fences. No prose.`;

  const user = `You are a senior engineering panel evaluator. Evaluate these technical interview answers with surgical precision.
For every skill, identify EXACTLY which sub-concepts the candidate demonstrated mastery of vs failed to demonstrate — based only on their actual answers.
Then generate a personalised, concept-sequenced learning plan.

SKILL ASSESSMENT Q&A (includes sub-concepts each skill should be evaluated against):
${qaSummary}

MISSING SKILLS (required by JD, not on resume — add to learning plan even if not assessed): ${missingSkills.join(", ") || "none"}
ADJACENT SKILLS (realistically learnable given their background — prioritise in learning plan): ${adjacentSkills.join(", ") || "none"}

Return a JSON object with EXACTLY this structure:
{
  "evaluations": [
    {
      "skill": "React",
      "score": 6,
      "proficiency_level": "Intermediate",
      "strengths": [
        "Correctly described useState/useEffect with the dependency array semantics — shows real project experience",
        "Understood component composition pattern — answer referenced props drilling problem unprompted"
      ],
      "gaps": [
        "React Query / server state management — mentioned 'fetch in useEffect' which is the anti-pattern",
        "No mention of performance optimisation tools (React DevTools profiler, React.memo, virtualisation)"
      ],
      "reasoning": "The candidate has real React experience evidenced by correct hook semantics and practical component composition knowledge. However, answers reveal a significant gap in production-scale patterns: server state management (treats it like client state), render optimisation, and concurrent features. Score reflects genuine project experience but not senior-level depth.",
      "specific_knowledge_gaps": [
        "Does not distinguish server state from client state — will introduce bugs at scale",
        "Unfamiliar with stale-while-revalidate caching strategy",
        "No mention of React.lazy / code-splitting despite bundle size being mentioned in JD",
        "Cannot explain when NOT to use useEffect (common interview failure point)"
      ],
      "recommended_subtopics": ["TanStack Query", "React.memo + useCallback decision matrix", "React DevTools profiler workflow"],
      "concept_mastery": [
        {"concept": "hooks lifecycle & closure traps", "mastery": "partial", "evidence": "Described useEffect correctly but missed stale closure pitfall"},
        {"concept": "context vs state management", "mastery": "gap", "evidence": "Did not mention Redux or Context trade-offs when asked about state"},
        {"concept": "performance (memo/callback/virtualisation)", "mastery": "gap", "evidence": "No mention of re-render prevention strategies"},
        {"concept": "reconciliation & virtual DOM", "mastery": "known", "evidence": "Correctly explained diffing algorithm and key prop importance"},
        {"concept": "patterns (compound/render-props)", "mastery": "partial", "evidence": "Mentioned HOC but couldn't describe when to prefer hooks instead"},
        {"concept": "concurrent features & Suspense", "mastery": "not_assessed", "evidence": "Question not asked in this session"}
      ]
    }
  ],
  "overall_readiness": 52,
  "overall_summary": "2-3 sentences: specific technical profile, what kind of engineer they are right now, and the single most critical gap blocking this role. Name the specific role from the JD.",
  "calibration_note": "One sentence: does this candidate know their own level accurately? E.g.: 'You accurately judge your React level, but your TypeScript answers suggest 3/10 for a team using strict mode daily — more honest self-assessment here would have helped.'",
  "mentor_debrief": "4-6 sentences written directly TO the candidate as a senior engineer who just interviewed them. Be specific about what impressed you, what concerned you, and one actionable thing they should do this week. Use 'you' not 'the candidate'. Reference specific things they said. Be direct, not corporate.",
  "learning_plan": [
    {
      "skill": "TypeScript",
      "priority": "Critical",
      "roadmap_id": "frontend",
      "topics": ["Type Inference & Widening", "Generics & Constraints", "Mapped/Conditional Types", "Utility Types (Partial/Pick/Omit/Record)", "TypeScript with React (typed props, hooks, events)", "strict tsconfig & declaration files"],
      "concept_sequence": [
        {"concept": "Type inference & basic annotations", "action": "Read TS Handbook Chapter 1-3, type 5 existing JS functions", "why": "Foundation for everything — your answers showed you write 'any' to escape the type system"},
        {"concept": "Generics with constraints", "action": "Implement a type-safe fetch wrapper with generic response type", "why": "Hard requirement in this JD — you couldn't answer the generic function question"},
        {"concept": "Utility types (Partial/Pick/Omit)", "action": "Refactor one existing component to use utility types instead of manual interfaces", "why": "Asked directly in assessment, answer was incorrect"}
      ],
      "resources": [
        {"title": "TypeScript Official Handbook", "url": "https://www.typescriptlang.org/docs/handbook/", "type": "docs"},
        {"title": "Total TypeScript — free exercises by Matt Pocock", "url": "https://www.totaltypescript.com/tutorials/beginners-typescript", "type": "course"},
        {"title": "TypeScript Deep Dive (free book)", "url": "https://basarat.gitbook.io/typescript/", "type": "docs"},
        {"title": "Execute Program — TypeScript course", "url": "https://www.executeprogram.com/courses/typescript", "type": "course"}
      ],
      "projects": [
        {
          "title": "Type-safe GitHub API Client",
          "description": "Build a fully typed REST client for the GitHub API. Use generics for request/response shapes, discriminated unions for error handling, Partial<T> for optional patch payloads, and strict tsconfig from day one. This directly mirrors how TypeScript is used in the target role's codebase.",
          "skills_practiced": ["Generics", "Utility Types", "Discriminated Unions", "strict mode"]
        }
      ],
      "time_estimate": "3 weeks",
      "adjacent_to": "JavaScript",
      "prerequisites": ["JavaScript ES6+ (async/await, destructuring, modules)"],
      "why_this_matters": "TypeScript is listed as non-negotiable in the JD and the team uses strict mode. Your current JS skills transfer directly — this is the highest-ROI skill to learn first.",
      "quick_wins": [
        "Add TypeScript to an existing project with allowJs: true (don't rewrite everything)",
        "Type your first React component's props — takes 10 minutes, immediately useful",
        "Install @total-typescript/ts-reset and see what strict mode catches in your existing code"
      ]
    }
  ]
}

STRICT RULES:
1. score: 0-10 integer. Critical scale: 0-3=cannot explain basics even with prompting, 4-5=textbook-only knowledge no real experience, 6-7=practical experience but significant production gaps, 8-9=strong depth handles edge cases, 10=expert could lead a team on this
2. concept_mastery: for EVERY concept in the concept_map provided for this skill, give a mastery level — "known" (demonstrated clearly), "partial" (partial understanding shown), "gap" (asked about or relevant but clearly missing), "not_assessed" (not covered in this session). Evidence must quote or reference their actual answer.
3. specific_knowledge_gaps: name EXACT APIs, patterns, or concepts missed — not vague like "needs more practice". Use the format: "[What they said/did] reveals [specific gap]"
4. mentor_debrief: must feel like a real human wrote it. Reference specific things they said. Include one thing that impressed you and one specific actionable next step. No corporate language.
5. concept_sequence: 3 items per skill — ordered from foundational to advanced. Each action must be concrete (30-min exercise, specific chapter, specific mini-project). Each "why" must reference what the assessment revealed.
6. prerequisites: list actual skills/concepts they need solid before tackling this one
7. overall_readiness: 0-100. Be honest. Don't round up to make candidates feel good.
8. Return ONLY the JSON object.`;

  // evaluation + plan is detailed — needs higher token limit
  const text = cleanJSON(await generateWithRetry(system, user, 16384));
  try {
    return JSON.parse(text);
  } catch {
    console.error("[evaluateAndPlan] JSON parse failed:", text.substring(0, 500));
    return { evaluations: [], overall_readiness: 0, overall_summary: "Evaluation failed.", calibration_note: "", mentor_debrief: "", learning_plan: [] };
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
