import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

// Model fallback chain — each has a separate free-tier daily quota bucket
const MODEL_FALLBACK = [
  "gemini-2.0-flash-lite",
  "gemini-1.5-flash",
  "gemini-1.5-flash-8b",
  "gemini-2.0-flash",
];

function cleanJSON(text: string): string {
  return text.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
}

// Try each model in the fallback chain; rotate on quota errors
async function generateWithRetry(prompt: string): Promise<string> {
  let lastError: unknown;
  for (const modelId of MODEL_FALLBACK) {
    const model = genAI.getGenerativeModel({ model: modelId });
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        console.log(`[gemini] Using model: ${modelId} (attempt ${attempt + 1})`);
        const result = await model.generateContent(prompt);
        return result.response.text();
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        const is429 = msg.includes("429") || msg.includes("quota") || msg.includes("Too Many Requests");
        const isDailyLimit = msg.includes("PerDay") || msg.includes("limit: 0");
        if (is429 && isDailyLimit) {
          // Daily limit exhausted for this model — skip to next model immediately
          console.log(`[gemini] Daily quota exhausted for ${modelId}, trying next model...`);
          lastError = e;
          break;
        } else if (is429 && attempt === 0) {
          // Per-minute limit — wait and retry same model once
          const delayMatch = msg.match(/retry in (\d+)/i);
          const delay = delayMatch ? parseInt(delayMatch[1]) * 1000 + 2000 : 15000;
          console.log(`[gemini] Rate limited on ${modelId}. Waiting ${delay / 1000}s...`);
          await new Promise((r) => setTimeout(r, delay));
        } else {
          lastError = e;
          break;
        }
      }
    }
  }
  const errMsg = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`All Gemini models exhausted. Last error: ${errMsg.substring(0, 200)}`);
}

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
  }[];
  overall_readiness: number;
  overall_summary: string;
  learning_plan: {
    skill: string;
    priority: "Critical" | "High" | "Medium";
    roadmap_id: string;
    topics: string[];
    resources: { title: string; url: string }[];
    projects: { title: string; description: string }[];
    time_estimate: string;
    adjacent_to: string;
  }[];
}

export async function analyzeResumeAndJD(
  resumeText: string,
  jdText: string
): Promise<AnalysisResult> {
  const prompt = `You are an expert technical recruiter and skills assessor.

Analyze this resume and job description carefully.

RESUME:
${resumeText.substring(0, 4000)}

JOB DESCRIPTION:
${jdText.substring(0, 2000)}

Return a JSON object with EXACTLY this structure (no markdown, pure JSON):
{
  "required_skills": ["skill1", "skill2"],
  "candidate_skills": ["skill1", "skill2"],
  "missing_skills": ["skill1"],
  "adjacent_skills": ["skill1"],
  "assessment_questions": {
    "SkillName": ["Easy question here?", "Medium question here?", "Hard question here?"]
  },
  "recommended_roadmaps": ["frontend"]
}

Rules:
- assessment_questions: pick the TOP 5 most important required skills (prioritize ones both required AND missing/weak). Each must have exactly 3 questions ordered easy → medium → hard, framed around the specific JD context.
- adjacent_skills: 3-5 skills the candidate can realistically learn given their current background (e.g., knows React → Next.js is adjacent).
- recommended_roadmaps: use ONLY IDs from this list — frontend, backend, devops, react, nodejs, python, java, android, ai-engineer. Pick 1-3 most relevant.
- Return ONLY valid JSON. No explanation. No markdown fences.`;

  const text = cleanJSON(await generateWithRetry(prompt));

  try {
    return JSON.parse(text);
  } catch {
    return {
      required_skills: [],
      candidate_skills: [],
      missing_skills: [],
      adjacent_skills: [],
      assessment_questions: {},
      recommended_roadmaps: [],
    };
  }
}

export async function evaluateAndPlan(
  skillQAs: { skill: string; questions: string[]; answers: string[] }[],
  missingSkills: string[],
  adjacentSkills: string[]
): Promise<EvaluationResult> {
  const qaSummary = skillQAs
    .map(
      (s) =>
        `Skill: ${s.skill}\n` +
        s.questions
          .map((q, i) => `  Q: ${q}\n  A: ${s.answers[i] || "(no answer)"}`)
          .join("\n")
    )
    .join("\n\n");

  const prompt = `You are an expert technical interviewer and career advisor.

Evaluate these skill assessment Q&As and generate a personalised learning plan.

SKILL ASSESSMENTS:
${qaSummary}

MISSING SKILLS (not in resume, required by JD): ${missingSkills.join(", ") || "none"}
ADJACENT SKILLS (candidate can realistically acquire): ${adjacentSkills.join(", ") || "none"}

Return a JSON object with EXACTLY this structure (no markdown, pure JSON):
{
  "evaluations": [
    {
      "skill": "React",
      "score": 7,
      "proficiency_level": "Intermediate",
      "strengths": ["solid JSX knowledge"],
      "gaps": ["React Query", "performance patterns"],
      "reasoning": "one sentence explanation"
    }
  ],
  "overall_readiness": 65,
  "overall_summary": "2-3 sentence summary of the candidate's profile",
  "learning_plan": [
    {
      "skill": "React Query",
      "priority": "Critical",
      "roadmap_id": "react",
      "topics": ["Data fetching", "Caching"],
      "resources": [
        {"title": "TanStack Query Docs", "url": "https://tanstack.com/query/latest"}
      ],
      "projects": [
        {"title": "Project title", "description": "Concrete project specific to the job role"}
      ],
      "time_estimate": "2 weeks",
      "adjacent_to": "React"
    }
  ]
}

Rules:
- score: 0-10 integer
- overall_readiness: 0-100 integer (weighted average readiness for the role)
- learning_plan: focus on adjacent skills first, then missing skills, then weak assessed skills
- projects: must be role-specific (not generic CRUD apps) and directly relevant to the JD
- roadmap_id: use ONLY — frontend, backend, devops, react, nodejs, python, java, android, ai-engineer
- resources: include real URLs (official docs, MDN, roadmap.sh, etc.)
- Return ONLY valid JSON. No explanation. No markdown fences.`;

  const text = cleanJSON(await generateWithRetry(prompt));

  try {
    return JSON.parse(text);
  } catch {
    return {
      evaluations: [],
      overall_readiness: 0,
      overall_summary: "Could not generate evaluation.",
      learning_plan: [],
    };
  }
}
