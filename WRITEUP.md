# Catalyst — One-Page Submission Write-Up

## The Problem

Resumes show job titles and years of experience — they don't show what a candidate actually knows, or what gaps stand between them and the role they're targeting. Standard interview prep tools generate generic questions and vague advice. Catalyst is different: it reads your specific resume against a specific job description, interviews you at the right depth, and tells you precisely what to learn next — starting from adjacent skills you can realistically acquire given what you already know.

---

## Our Approach

### Why 2 Batched API Calls

The naive approach calls the AI 11+ times: once per skill for questions, once per skill for evaluation. Catalyst collapses this into exactly 2 calls.

**Call 1** (`analyzeResumeAndJD`) does everything needed before the quiz: detects role level (intern/junior/mid/senior/lead), generates a semantic ATS score with partial credit for transferable skills, builds a concept map of 5–7 sub-concepts per skill, and pre-generates all 15 assessment questions (5 skills × Easy/Medium/Hard) in a single request. The quiz then runs with **zero API calls** — answers are collected in client memory and submitted together.

**Call 2** (`evaluateAndPlan`) receives all 5 skill Q&A pairs at once, which allows the model to perform coherent cross-skill analysis. It returns concept-level mastery (known/partial/gap/not_assessed per sub-concept), a mentor debrief referencing specific answers, a self-calibration note, and a full learning plan with prerequisite chains and role-specific projects.

### Why Groq

Groq's free tier provides 14,400 requests/day with the highest tokens-per-minute limits of any free AI provider. `llama-4-scout-17b-16e-instruct` at 30K TPM handles the 10–16K token JSON outputs that both calls require. A 5-model fallback chain (llama-4-scout → llama-3.3-70b → gpt-oss-120b → qwen3-32b → llama-3.1-8b) means the app never hard-fails on rate limits.

### Why Adjacent Skills First

The problem statement explicitly asks for adjacent skill recommendations. Most submissions generate a generic skill list. Catalyst asks Groq to identify skills the candidate can realistically acquire in under 8 weeks given their specific background — so a JavaScript developer gets TypeScript first, not Kubernetes.

### Why the roadmap.sh Knowledge Base

The `roadmap-knowledge.json` file contains 50+ roadmaps and 6,000+ topics extracted from the official roadmap.sh repository (MIT licensed). After Call 2, `roadmapMatcher.ts` enriches the AI-generated learning plan with real roadmap.sh topic URLs and resources — no invented content, no dead links.

---

## Architecture

See the Mermaid diagram in README.md. The short version: local processing (PDF parsing, URL fetching) → Groq Call 1 (analysis + questions) → client-side quiz → Groq Call 2 (evaluation + plan) → local enrichment (roadmap.sh topics) → dashboard.

Data flows forward only. Nothing is stored server-side — all assessment state lives in `localStorage`, which means zero infrastructure and instant setup.

---

## Scoring Logic

| Score | How It Works |
|-------|-------------|
| **ATS Score (0–100)** | Groq evaluates semantic match with partial credit for transferable skills. A JavaScript developer gets partial credit toward TypeScript. A Flask developer gets partial credit toward REST API experience. Fallback: normalized exact-match keyword scoring if Groq score is unavailable. |
| **AI Readiness (0–100)** | Groq's `overall_readiness` field — weighted across required skills, penalised for critical missing requirements, calibrated to the detected role level (intern rubric vs. senior rubric). |
| **Proficiency per skill (0–10)** | Strict rubric enforced in the prompt: 0–3 = cannot explain basics, 4–5 = textbook/definition only, 6–7 = practical hands-on experience, 8–9 = production depth, 10 = expert. Role calibrated — a score of 7 means something different at intern level vs. lead level. |

---

## Trade-offs

- **localStorage vs server sessions** — Chosen for zero-infrastructure simplicity. Assessment data is ephemeral by design: a candidate's answers don't need to persist across devices for a job-prep tool. Post-hackathon this would move to a database.

- **Groq free-tier vs paid** — The 5-model fallback chain handles TPM limits without user-visible errors. The trade-off is occasional quality variation between fallback models, mitigated by the primary being llama-4-scout which handles the full output size.

- **2 API calls vs streaming** — Streaming would show results progressively, but produces a worse UX for structured JSON: partial JSON can't render a heatmap. Atomic results let us render the entire dashboard in one shot.

- **No authentication** — Not needed for an assessment tool. The candidate's assessment is personal context they control. Adding auth would add friction without benefit at this stage.

---

## Differentiators

1. **Concept-level mastery heatmap** — known/partial/gap/not_assessed per sub-concept, not just a skill score
2. **Self-Calibration note** — tells the candidate how accurately they know their own level (unique feature: "You overestimate TypeScript — 'some TypeScript' is 3/10 for a strict-mode role")
3. **Mentor debrief** — 4–6 sentences referencing specific answers, not templated feedback
4. **Role-level calibration** — intern gets first-principles questions, senior gets architecture and team-impact questions
5. **2-call architecture** — efficient, fast, and coherent: the model sees all answers together
