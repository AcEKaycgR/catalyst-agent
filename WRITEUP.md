# Catalyst — One-Page Submission Write-Up

## The Problem

Resumes show job titles and years of experience — they don't show what a candidate actually knows, or what gaps stand between them and the role they're targeting. Standard interview prep tools generate generic questions and vague advice. Catalyst is different: it reads your specific resume against a specific job description, interviews you at the right depth, and tells you precisely what to learn next — starting from adjacent skills you can realistically acquire given what you already know.

---

## Our Approach

### Why a 2-Phase Architecture

The naive approach calls the AI 11+ times: once per skill for questions, once per skill for evaluation. Catalyst collapses this into 2 user-facing phases.

**Phase 1** (`analyzeResumeAndJD`) does everything needed before the quiz: detects role level (intern/junior/mid/senior/lead), generates a semantic ATS score with partial credit for transferable skills, builds a concept map of 5–7 sub-concepts per skill, and pre-generates all questions (minimum 5 skills × 3 questions each, always cross-skill scenarios that combine related technologies) in a single request. The quiz then runs with **zero API calls** — answers are collected in client memory and submitted together.

**Phase 2** (`evaluateAndPlan`) is internally chunked for quality and speed: each skill is evaluated separately in parallel (allowing a focused per-skill rubric), then a summary call synthesises overall readiness and a mentor debrief, and finally per-skill learning plan calls run in parallel — all within a single user-facing "generating" spinner. This returns concept-level mastery (known/partial/gap/not_assessed per sub-concept), a self-calibration note, and a full learning plan with prerequisite chains, role-specific projects, and the most specific roadmap.sh ID for each skill (e.g. `aws`, `ai-engineer`, not a generic `backend`).

### Why Groq

Groq's free tier provides 14,400 requests/day with the highest tokens-per-minute limits of any free AI provider. `llama-4-scout-17b-16e-instruct` at 30K TPM handles the 10–16K token JSON outputs that both phases require. A 5-model fallback chain (llama-4-scout → llama-3.3-70b → gpt-oss-120b → qwen3-32b → llama-3.1-8b) means the app never hard-fails on rate limits.

### Why Adjacent Skills First

The problem statement explicitly asks for adjacent skill recommendations. Most submissions generate a generic skill list. Catalyst asks Groq to identify skills the candidate can realistically acquire in under 8 weeks given their specific background — so a JavaScript developer gets TypeScript first, not Kubernetes.

### Why the roadmap.sh Knowledge Base

The `roadmap-knowledge.json` file contains 50+ roadmaps and 6,000+ topics extracted from the official roadmap.sh repository (MIT licensed). After Phase 2, `roadmapMatcher.ts` enriches the AI-generated learning plan with real roadmap.sh topic URLs and resources — no invented content, no dead links.

---

## API Call Detail

### Phase 1 — `/api/extract-skills` (single Groq request)

**Input:**
```
resumeText  — full resume (plain text or PDF-parsed)
jdText      — full job description (pasted or URL-fetched)
```

**What the prompt asks Groq to return:**

| Field | Description |
|-------|-------------|
| `role_level` | Detected seniority: `intern / junior / mid / senior / lead` — inferred from JD language, years required, scope of responsibilities |
| `ats_score` | 0–100 semantic match score — partial credit for transferable skills (JavaScript → TypeScript, Flask → REST API) |
| `ats_matched` | Skills in resume that satisfy JD requirements (exact + semantic) |
| `ats_missing` | JD requirements not covered by resume |
| `ats_feedback` | 1–2 sentence plain-English summary of the ATS result |
| `required_skills` | All skills extracted from JD |
| `candidate_skills` | All skills detected in resume |
| `missing_skills` | Gap: required but not in resume |
| `adjacent_skills` | Skills the candidate can realistically acquire in <8 weeks given their background |
| `concept_map` | For each of 5 assessed skills: 6–7 sub-concepts that define mastery of that skill in this JD context |
| `assessment_questions` | 5 skills × 3 questions (Easy/Medium/Hard) — cross-skill scenarios woven from the JD's actual tech stack |
| `question_context` | Per-question metadata: which sub-concept it targets and what aspect of the JD it tests |
| `recommended_roadmaps` | roadmap.sh roadmap IDs for the learning plan (e.g. `react`, `nodejs`, `aws`) |

**Quiz phase (0 API calls):** All 15 questions are already in memory. The candidate answers one at a time; responses are collected client-side and submitted as a batch.

---

### Phase 2 — `/api/evaluate-answers` (parallel Groq requests)

**Input:**
```
skillQAs       — array of { skill, questions: [{question, answer}] }
missingSkills  — from Phase 1
adjacentSkills — from Phase 1
resumeText     — forwarded for context
jdText         — forwarded for context
roleLevel      — from Phase 1
```

**Internal structure (all run behind one loading spinner):**

| Step | Calls | Description |
|------|-------|-------------|
| Per-skill evaluation | Up to 5 parallel Groq calls | One call per assessed skill; each returns `concept_mastery`, `score`, `proficiency_level`, `strengths`, `gaps`, `reasoning`, `specific_knowledge_gaps` |
| Summary call | 1 Groq call | Synthesises all skill scores into `overall_readiness`, `mentor_debrief`, `calibration_note` |
| Per-skill learning plans | Up to 7 parallel Groq calls | One call per skill gap; returns `concept_sequence`, `resources`, `projects`, `quick_wins`, `time_estimate`, `prerequisites`, `why_this_matters` — with the full list of 50+ available roadmap IDs so the model picks the most specific match |
| Local enrichment | 0 API calls | `roadmapMatcher.ts` looks up matched topics in `roadmap-knowledge.json` and appends real roadmap.sh URLs |

**Full output shape:**

| Field | Description |
|-------|-------------|
| `evaluations[]` | Per-skill: score 0–10, proficiency label, strengths, gaps, concept mastery array (known/partial/gap/not_assessed per sub-concept), specific quotes from the candidate's answers showing exactly what was missed |
| `overall_readiness` | 0–100 composite score: weighted proficiency across required skills, penalised for critical missing requirements, calibrated to role level |
| `overall_summary` | 3–4 sentence narrative of the candidate's profile |
| `mentor_debrief` | 4–6 sentences referencing specific answers by name ("Your Redux answer shows…", "Your TypeScript migration plan was missing…") |
| `calibration_note` | How accurately the candidate knows their own level ("You overestimate TypeScript — 'some experience' maps to 3/10 in strict-mode context") |
| `learning_plan[]` | Per-skill: `concept_sequence` (ordered learning steps with action + rationale), `resources` (curated links), `projects` (role-specific), `quick_wins`, `time_estimate`, `prerequisites`, `adjacent_to` |

---

## Scoring Logic

### ATS Score (0–100)

Groq evaluates the semantic match between resume and JD, not just keyword overlap. The prompt instructs it to award partial credit for transferable skills:

- JavaScript developer applying to a TypeScript role → ~50% credit for TypeScript
- Flask experience → partial credit toward REST API design
- AWS Certified Cloud Practitioner → partial credit toward AWS deployment skills

Fallback: if the Groq ATS score is unavailable, a local keyword scorer normalises matched/total required keywords to 0–100.

**Example:**
```
Resume: JavaScript (3 yr), Node.js, PostgreSQL, Docker, AWS
JD:     TypeScript, React, Node.js, PostgreSQL, Docker, AWS, CI/CD

ATS Score: 68 / 100
Matched:   Node.js, PostgreSQL, Docker, AWS (exact)
           JavaScript → TypeScript (partial credit)
Missing:   React, CI/CD, integration testing
Feedback:  "Strong backend foundation. TypeScript and React are the priority gaps."
```

### AI Readiness (0–100)

Groq's `overall_readiness` field — a holistic judgment, not a simple average. It:
- Weights required skills more heavily than nice-to-have skills
- Penalises hard for critical gaps (e.g. missing the primary language of the role)
- Calibrates to role level: 52/100 means different things for an intern vs. senior

### Proficiency per Skill (0–10)

Strict rubric enforced in the prompt — the model is told to be conservative:

| Band | Meaning |
|------|---------|
| 0–3 | Cannot explain core concepts; answers show misconceptions |
| 4–5 | Textbook / definition-level only; no practical evidence |
| 6–7 | Practical hands-on experience with real examples |
| 8–9 | Production-depth; discusses trade-offs, edge cases, scale |
| 10 | Expert; shapes standards and mentors others |

Role-calibrated: a 7 for a senior role means something different than a 7 for an intern role. The rubric is passed with the detected `role_level`.

### Concept Mastery (per sub-concept)

Each skill is broken into 6–7 sub-concepts. After evaluation, each is tagged:

| Status | Meaning |
|--------|---------|
| `known` | Answer demonstrated clear understanding with evidence |
| `partial` | Mentioned but not fully explained; surface-level only |
| `gap` | Not covered or demonstrated incorrect understanding |
| `not_assessed` | Skill not covered in the quiz (skipped or ran out of questions) |

---

## Architecture

See the Mermaid diagram in README.md. The short version: local processing (PDF parsing, URL fetching) → Groq Phase 1 (analysis + questions) → client-side quiz → Groq Phase 2 (parallel evaluation + plan calls) → local enrichment (roadmap.sh topics) → dashboard.

Data flows forward only. Nothing is stored server-side — all assessment state lives in `localStorage`, which means zero infrastructure and instant setup.

---

## Sample Input → Output

**Resume (Backend Engineer, 3 years):**
```
Rahul Sharma — Backend Software Engineer, 3 Years
Skills: JavaScript (Node.js), Python (Django), PostgreSQL, Redis,
        Docker, AWS (EC2, S3, RDS), JWT, REST API design
Experience: RESTful APIs for B2B payments platform (50K MAU),
            PostgreSQL schema design, Redis caching (340ms → 80ms latency),
            Docker + AWS EC2 deployment, JWT auth with refresh token rotation
Education: B.E. IT, VIT Vellore (2022)
```

**Job Description (Fullstack FinTech Engineer, Mid-Level):**
```
ClearPay Financial — Fullstack Engineer (3–5 yr)
Required: React, TypeScript (strict mode), Node.js, PostgreSQL,
          Docker, AWS, CI/CD (GitHub Actions), unit + integration tests
Nice to have: Redis, GraphQL, Kafka, OWASP security
```

**Phase 1 output:**

```json
{
  "role_level": "mid",
  "ats_score": 68,
  "ats_matched": ["Node.js", "PostgreSQL", "Docker", "AWS", "REST API", "Git"],
  "ats_missing": ["TypeScript", "React", "CI/CD", "integration testing"],
  "ats_feedback": "Strong backend foundation. TypeScript and React are the priority gaps.",
  "adjacent_skills": ["TypeScript", "React", "GitHub Actions", "Jest", "GraphQL"],
  "concept_map": {
    "TypeScript": [
      "strict mode flags (noImplicitAny, strictNullChecks)",
      "type inference vs explicit annotations",
      "generics with constraints",
      "union & intersection types for API contracts",
      "mapped & conditional types",
      "migration strategies from JS (allowJs, incremental adoption)"
    ]
  },
  "assessment_questions": {
    "TypeScript": [
      "We need to migrate a 30k-line Node.js codebase to TypeScript without a big-bang rewrite. Describe your incremental migration plan and how you avoid proliferating 'any' types.",
      "Model a REST API response that can return either data or an error using discriminated unions — show the type definitions and usage.",
      "Your tsconfig has strict mode enabled but a teammate reports a runtime crash from a missing property on an external API response. Which strict flag catches this?"
    ]
  }
}
```

**Phase 2 output (after quiz):**

```json
{
  "evaluations": [{
    "skill": "TypeScript",
    "score": 4,
    "proficiency_level": "Beginner",
    "concept_mastery": [
      { "concept": "strict mode flags",        "mastery": "gap",          "evidence": "Could not name specific flags" },
      { "concept": "type inference",            "mastery": "partial",      "evidence": "Described syntax but not why it matters" },
      { "concept": "generics with constraints", "mastery": "not_assessed", "evidence": "Question skipped" }
    ],
    "specific_knowledge_gaps": [
      "\"I've used TypeScript a bit\" → no evidence of strict mode or generics"
    ]
  }],
  "overall_readiness": 52,
  "mentor_debrief": "Your Node.js answers showed solid practical depth — the Redis latency story was concrete and convincing. TypeScript was the clearest gap: you described the syntax correctly but couldn't explain why generics are needed in an API layer, which is exactly what this JD demands for the transaction service.",
  "calibration_note": "You accurately assess your Node.js level. You overestimate TypeScript — 'some TypeScript experience' maps to 3–4/10 in a strict-mode required role.",
  "learning_plan": [{
    "skill": "TypeScript",
    "priority": "Critical",
    "roadmap_id": "frontend",
    "adjacent_to": "JavaScript",
    "time_estimate": "3 weeks",
    "prerequisites": ["JavaScript ES6+ (async/await, destructuring, modules)"],
    "concept_sequence": [
      {
        "concept": "Type inference & basic annotations",
        "action": "Read TS Handbook Chapters 1–3, add explicit types to 5 existing JS utility functions",
        "why": "Your answer relied on workarounds; strengthening inference reduces 'any' escape hatches"
      },
      {
        "concept": "Generics with constraints",
        "action": "Build fetchData<T extends Record<string,any>>(url): Promise<Result<T,Error>> with tsd tests",
        "why": "JD expects generic utilities; you skipped this question entirely"
      }
    ],
    "quick_wins": [
      "Add tsconfig.json with \"strict\": true to a small project and run `npx tsc --noEmit`",
      "Convert one React component's props to a typed interface with noImplicitAny"
    ]
  }]
}
```

Full sample inputs and outputs for 5 personas (CS intern, Backend 3yr, Senior Frontend 6yr, Fresh Grad, Data Scientist) are in `samples/`.

---

## Trade-offs

- **localStorage vs server sessions** — Chosen for zero-infrastructure simplicity. Assessment data is ephemeral by design: a candidate's answers don't need to persist across devices for a job-prep tool. Post-hackathon this would move to a database.

- **Groq free-tier vs paid** — The 5-model fallback chain handles TPM limits without user-visible errors. The trade-off is occasional quality variation between fallback models, mitigated by the primary being llama-4-scout which handles the full output size.

- **2-phase architecture vs streaming** — Streaming would show results progressively, but produces a worse UX for structured JSON: partial JSON can't render a heatmap. Atomic results let us render the entire dashboard in one shot.

- **IntersectionObserver vs scroll-based sidebar** — IntersectionObserver misreads tall sections (560px roadmap viewer, multi-card learning plan) because the threshold fires too early or too late. A scroll event listener that tracks which section's top most recently crossed a 110px offset is 100% accurate at any scroll position, at the cost of a small passive scroll listener.

- **Dynamic Remotive job category vs hardcoded** — The Remotive API has `software-dev`, `devops-sysadmin`, `data`, `design`, `qa` categories. Rather than always filtering to `software-dev`, Catalyst infers the right category from the candidate's skill keywords — a DevOps engineer sees `devops-sysadmin` jobs, an ML engineer sees `data` jobs. The trade-off is a slightly more complex regex match vs. always showing relevant results.

- **No authentication** — Not needed for an assessment tool. The candidate's assessment is personal context they control. Adding auth would add friction without benefit at this stage.

---

## Differentiators

1. **Concept-level mastery heatmap** — known/partial/gap/not_assessed per sub-concept, not just a skill score
2. **Self-Calibration note** — tells the candidate how accurately they know their own level (unique feature: "You overestimate TypeScript — 'some TypeScript' is 3/10 for a strict-mode role")
3. **Mentor debrief** — 4–6 sentences referencing specific answers, not templated feedback
4. **Role-level calibration** — intern gets first-principles questions, senior gets architecture and team-impact questions
5. **Cross-skill scenario questions** — every question combines at least two related required skills, testing integrated knowledge rather than isolated recall
6. **"Skills I'm Good At" section** — explicitly surfaces high-scoring skills (≥7/10) alongside the gaps, giving a balanced picture rather than only criticism
7. **Interview prep with full expected answers** — each generated question includes a complete model answer (code, reasoning, trade-offs) and questions accumulate across regenerations, building a question bank
8. **Sticky sidebar navigation** — scroll-based section tracker with mobile hamburger drawer; active section always correct regardless of section height
9. **2-phase AI architecture** — efficient, fast, and coherent: the model sees all answers together for cross-skill analysis, then generates plans in parallel behind a single spinner
