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
}

// ─── Resume + JD Analysis ────────────────────────────────────────────────────

export async function analyzeResumeAndJD(
  resumeText: string,
  jdText: string
): Promise<AnalysisResult> {
  const system = `You are a principal engineer + senior technical recruiter conducting a structured hiring assessment.
You deeply read both the resume AND job description, detect the seniority level, and generate interview questions that would actually separate strong candidates from weak ones at that level.
For interns/juniors: probe fundamentals, reasoning ability, and learning capacity — not just definitions.
For mid/senior: probe production experience, trade-off thinking, debugging real problems.
For senior/lead: probe system design, architectural decisions, team/process thinking, cross-functional impact.
You ALWAYS return ONLY valid JSON. Never markdown fences. Never prose.`;

  const user = `Deeply analyse this resume and job description. You must:
1. Detect the role seniority level
2. Score the ATS match SEMANTICALLY (not just keyword overlap — consider synonyms, related tools, transferable skills)
3. Generate a concept-level assessment plan with questions calibrated to the seniority level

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
9. concept_map: for each of the TOP 5 assessed skills, list 5-7 SPECIFIC sub-concepts that THIS ROLE cares about
   - Not "React basics" → "hooks lifecycle & stale closure traps in a dashboard with 100+ components"
   - For intern/junior: include "fundamentals" and "first-principles reasoning" concepts
   - For senior/lead: include "architectural decision-making" and "team/codebase impact" concepts
10. assessment_questions: TOP 5 most important skills to assess — 3 questions each, CALIBRATED BY ROLE LEVEL:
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
    - 1 question per skill may be intentionally slightly outside JD scope to probe learning ability and depth
11. question_context: for each question, state the concept it targets and the SPECIFIC cognitive skill being tested
    (e.g. "debugging" not just "React", "architectural reasoning" not just "trade-offs")
12. recommended_roadmaps: 1-3 most relevant from: frontend, backend, devops, react, nodejs, python, java, android, ai-engineer
13. Return ONLY the JSON object — no markdown, no explanation, no prose`;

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
    return { required_skills: [], candidate_skills: [], missing_skills: [], adjacent_skills: [], role_level: "mid", ats_score: 0, ats_matched: [], ats_missing: [], ats_feedback: "", concept_map: {}, assessment_questions: {}, question_context: {}, recommended_roadmaps: [] };
  }
}

// ─── Evaluation + Plan ───────────────────────────────────────────────────────

export async function evaluateAndPlan(
  skillQAs: { skill: string; questions: string[]; answers: string[] }[],
  missingSkills: string[],
  adjacentSkills: string[],
  conceptMap: Record<string, string[]> = {},
  roleLevel: string = "mid",
  jdText: string = ""
): Promise<EvaluationResult> {
  const qaSummary = skillQAs
    .map(s => {
      const concepts = conceptMap[s.skill]
        ? `  Sub-concepts to evaluate against: ${conceptMap[s.skill].join(", ")}\n`
        : "";
      return `=== ${s.skill} ===\n${concepts}` +
        s.questions.map((q, i) =>
          `Q (${["Easy","Medium","Hard"][i] || "Hard"}): ${q}\nA: ${s.answers[i] || "(not answered — recorded as gap)"}`
        ).join("\n");
    })
    .join("\n\n");

  // Role-level scoring calibration context
  const levelContext: Record<string, string> = {
    intern: `ROLE LEVEL: Intern / Entry-level student.
SCORING CALIBRATION:
- Score 7-10: Explains fundamentals clearly from first principles, shows curiosity and learning ability, can reason through problems even if inexperienced
- Score 4-6: Knows the basics from coursework but needs prompting or gives textbook-only answers
- Score 1-3: Cannot explain the concept even at a high level, misses fundamental mental models
- IMPORTANT: Do NOT penalise for lack of production experience — interns are expected to learn. Reward reasoning ability and intellectual curiosity.
- overall_readiness 40-70 is normal for a strong intern candidate`,

    junior: `ROLE LEVEL: Junior Developer (0-2 years).
SCORING CALIBRATION:
- Score 7-10: Demonstrates real project experience, can debug independently, shows growth beyond tutorials
- Score 4-6: Has used the technology but relies on copy-paste patterns, struggles with edge cases
- Score 1-3: Theoretical-only, hasn't applied the skill in a real project
- overall_readiness 35-65 is normal for a junior role`,

    mid: `ROLE LEVEL: Mid-level Developer (2-5 years).
SCORING CALIBRATION:
- Score 7-10: Understands production-scale patterns, can make trade-off decisions, has debugged real issues
- Score 4-6: Working knowledge but significant production gaps — would need mentoring on the harder parts
- Score 1-3: Junior-level understanding for a mid-level requirement
- overall_readiness 40-70 is typical here`,

    senior: `ROLE LEVEL: Senior Engineer.
SCORING CALIBRATION:
- Score 8-10: Architectural-level thinking, explains WHY certain approaches fail at scale, can mentor others
- Score 5-7: Good practical experience but missing the depth expected at senior level — can do the work but wouldn't drive architectural decisions
- Score 1-4: Mid-level understanding for a senior requirement — significant gap
- overall_readiness 50-75 is realistic even for a strong senior candidate who lacks some listed stack items`,

    lead: `ROLE LEVEL: Tech Lead / Staff / Principal.
SCORING CALIBRATION:
- Score 8-10: Systems-thinking, can make cross-team decisions, knows trade-offs across entire product/infra layers
- Score 5-7: Strong individual contributor depth but not yet leading teams or making architectural calls
- Score 1-4: Senior-level understanding for a lead requirement
- overall_readiness 40-65 is normal — lead roles rarely have candidates who know every tool`,
  };

  const scoringContext = levelContext[roleLevel] || levelContext["mid"];
  const jdContext = jdText ? `JOB DESCRIPTION CONTEXT (use this to make evaluation JD-specific):\n${jdText.substring(0, 1500)}` : "";

  const system = `You are a hiring panel evaluator who gives SPECIFIC, HONEST, ROLE-CALIBRATED feedback.
You name exact sub-concepts demonstrated or missed. You never write vague feedback like "needs more practice".
You calibrate scoring against what's realistic for the role level — you don't crush interns for not knowing distributed systems.
Return ONLY valid JSON. No markdown fences. No prose.`;

  const user = `Evaluate these technical interview answers with surgical precision. Then generate a personalised, JD-specific learning plan.

${scoringContext}

${jdContext}

SKILL ASSESSMENT Q&A:
${qaSummary}

MISSING SKILLS (required by JD, not on resume — include in learning plan even if not assessed): ${missingSkills.join(", ") || "none"}
ADJACENT SKILLS (learnable given their background — prioritise in plan): ${adjacentSkills.join(", ") || "none"}

Return a JSON object with EXACTLY this structure:
{
  "evaluations": [
    {
      "skill": "React",
      "score": 6,
      "proficiency_level": "Intermediate",
      "strengths": [
        "Correctly described useState/useEffect with dependency array semantics — shows real project experience",
        "Understood component composition — referenced props drilling problem unprompted"
      ],
      "gaps": [
        "Server state — said 'fetch in useEffect' which is the anti-pattern this JD's TanStack Query requirement directly targets",
        "No mention of performance tools (React.memo, DevTools profiler, virtualisation)"
      ],
      "reasoning": "3-4 sentences: what specifically in their answers shows their level, what the JD requires at this role level, and whether the gap is bridgeable quickly. Reference the role level when scoring.",
      "specific_knowledge_gaps": [
        "Said 'useState for both server and client state' — reveals no mental model separation, will introduce bugs at scale",
        "Could not name stale-while-revalidate — core TanStack Query concept directly asked in JD",
        "No mention of React.lazy / code-splitting despite bundle performance being in JD"
      ],
      "recommended_subtopics": ["TanStack Query server state mental model", "React.memo + useCallback decision matrix", "React DevTools profiler workflow"],
      "concept_mastery": [
        {"concept": "hooks lifecycle & closure traps", "mastery": "partial", "evidence": "Described useEffect correctly but missed stale closure pitfall when asked"},
        {"concept": "server vs client state mental model", "mastery": "gap", "evidence": "Explicitly said 'I use useState for both' — conflates the two"},
        {"concept": "performance (memo/callback/virtualisation)", "mastery": "gap", "evidence": "No performance tools mentioned in any answer"},
        {"concept": "reconciliation & virtual DOM", "mastery": "known", "evidence": "Correctly explained key prop importance for list reconciliation"},
        {"concept": "patterns (compound/render-props)", "mastery": "not_assessed", "evidence": "Not covered in this session"}
      ]
    }
  ],
  "overall_readiness": 52,
  "overall_summary": "2-3 sentences naming the specific role from the JD. Say what kind of engineer they are RIGHT NOW, what level they map to, and the single most critical gap for this specific role. Be specific — name the role, name the gap.",
  "calibration_note": "One honest sentence about whether the candidate accurately judges their own level. Reference a specific skill where their self-assessment differs from the evidence.",
  "mentor_debrief": "4-6 sentences written directly TO the candidate. Must feel human — like a senior engineer gave this verbally after the interview. Reference SPECIFIC things they said (quote them if possible). Name one thing that genuinely impressed you. Name the one thing that would cost them this job. Give one concrete action for this week. No corporate language. No hedging.",
  "learning_plan": [
    {
      "skill": "TypeScript",
      "priority": "Critical",
      "roadmap_id": "frontend",
      "topics": ["Type Inference & Widening", "Generics & Constraints", "Utility Types (Partial/Pick/Omit/Record)", "TypeScript with React", "strict tsconfig"],
      "concept_sequence": [
        {"concept": "Type inference & basic annotations", "action": "Read TS Handbook Ch 1-3, add types to 5 existing JS functions in your current project", "why": "Your answer showed you write 'any' to escape the type system — this is the fix"},
        {"concept": "Generics with constraints", "action": "Build a type-safe API fetch wrapper: fetchData<T>(url): Promise<Result<T, Error>>", "why": "JD requires generics in a FinTech context — you couldn't answer the generic function question"},
        {"concept": "Utility types in React component props", "action": "Refactor 3 component interfaces using Partial/Pick/Omit instead of manual copy-paste", "why": "Asked directly in assessment, your answer was 'I use interface and copy the properties'"}
      ],
      "resources": [
        {"title": "TypeScript Official Handbook", "url": "https://www.typescriptlang.org/docs/handbook/", "type": "docs"},
        {"title": "Total TypeScript — free exercises by Matt Pocock", "url": "https://www.totaltypescript.com/tutorials/beginners-typescript", "type": "course"},
        {"title": "TypeScript Deep Dive (free book)", "url": "https://basarat.gitbook.io/typescript/", "type": "docs"}
      ],
      "projects": [
        {
          "title": "Type-safe FinTech API Client",
          "description": "Build a fully typed REST client for a fictional transactions API. Use generics for request/response shapes, discriminated unions for error states, Partial<T> for PATCH payloads, and strict tsconfig. This directly mirrors how TypeScript is used in the target role — not a CRUD to-do app.",
          "skills_practiced": ["Generics", "Utility Types", "Discriminated Unions", "strict mode"]
        }
      ],
      "time_estimate": "3 weeks",
      "adjacent_to": "JavaScript",
      "prerequisites": ["JavaScript ES6+ (async/await, destructuring, modules — must be solid first)"],
      "why_this_matters": "The JD says strict mode TypeScript is non-negotiable. Your JS skills transfer directly — this is the highest-ROI gap to close first.",
      "quick_wins": [
        "Add TypeScript to your existing project with allowJs:true — don't rewrite, just add",
        "Type one React component's props — takes 10 minutes",
        "Run npx tsc --strict on your existing JS and read what breaks"
      ]
    }
  ]
}

STRICT RULES:
1. score: 0-10 integer calibrated to the ROLE LEVEL above — not absolute. See scoring calibration.
2. concept_mastery: for EVERY sub-concept listed in the concept_map for this skill, assign a mastery level.
   "known" = clearly demonstrated. "partial" = shown with gaps. "gap" = asked or relevant but clearly missing. "not_assessed" = not covered.
   Evidence must quote or reference the actual answer — not generic.
3. specific_knowledge_gaps: EXACT sub-concepts missed. Format: "[what they said/did] reveals [specific gap]"
4. gaps in evaluations: reference the JD requirement — "said X which is the anti-pattern this JD's Y requirement directly targets"
5. mentor_debrief: must feel human. Quote specific answers. No bullet points. Direct address "you".
6. concept_sequence: 3 ordered steps per skill. Actions: 30-min exercises or specific resources. WHY must reference what the assessment revealed — not generic.
7. projects.description: must reference THIS specific role/industry from the JD — not a generic CRUD app.
8. roadmap_id: choose the MOST specific match from: frontend, backend, devops, react, nodejs, python, java, android, ai-engineer
9. overall_readiness: 0-100, calibrated to role level. Be honest — do not inflate.
10. Return ONLY the JSON object.`;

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
