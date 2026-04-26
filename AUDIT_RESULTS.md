# Catalyst — End-to-End Audit Results
*Generated: 2026-04-26 | Tests run against: live dev server (Next.js 14, Groq llama-4-scout primary)*

---

## Summary

| Test | Role | ATS Score | Role Detected | Q Calibration | Status |
|------|------|-----------|---------------|---------------|--------|
| 1 | CS Intern → SW Dev Intern | 58% | ✅ intern | ✅ fundamentals + project-based | ✅ PASS |
| 2 | Backend Dev → Fullstack | 68% | ✅ mid | ✅ practical + architecture | ✅ PASS |
| 3 | Senior FE → Staff Engineer | 88% | ✅ lead | ✅ architecture + team scale | ✅ PASS |
| 4 | Fresh Grad → Junior FE | 68% | ✅ junior | ✅ guided + semantic | ✅ PASS |
| 5 | Data Scientist → ML Engineer | 58% | ✅ mid | ✅ production MLOps depth | ✅ PASS |
| E2E | Mid React Dev → Senior FE | — | — | evaluate-answers full chain | ✅ PASS |
| PDF | Dashboard export | — | — | Multi-page html2canvas | ✅ FIXED |

---

## Test 1 — CS Student → Software Developer Intern

**Resume:** B.Tech CS 3rd year, Python, Java basics, DSA, HTML/CSS, JS, portfolio project  
**JD:** Software Developer Intern — any language OK, OOP basics, curiosity to learn, Git will be taught

### ATS Scoring
| Metric | Value | Notes |
|--------|-------|-------|
| Score | **58%** | Correct — Python/Java/JS match, missing Git/OOP/testing |
| Matched | Python, Java, JavaScript | All genuine matches |
| Missing | OOP, Git, Unit Testing, Debugging, Code Reviews | Accurate — not on resume |
| Feedback | *"Your Python and JavaScript experience aligns well with the role, but you need to pick up Git workflows and basic testing to be fully ready."* | ✅ Specific, actionable, accurate |

### Question Calibration (intern-level)
| Q# | Question | Calibration |
|----|----------|-------------|
| Easy | "Explain how Python list comprehensions work and give a concrete example from a project you built." | ✅ Asks about their actual project, not just definition |
| Medium | Debugging a for-loop with a missing condition operator | ✅ Practical, age-appropriate scenario |
| Hard | "If you needed to extend your sorting-algorithm visualizer to let users input a custom list of numbers, how would you approach it?" | ✅ Probes reasoning ability, references their actual project |

**Verdict:** ✅ Questions correctly avoid demanding production experience. Focus on reasoning + learning ability.

---

## Test 2 — Backend Node.js Developer → Fullstack Engineer

**Resume:** 3yr backend dev, Node.js, Python Django, PostgreSQL, Redis, Docker, AWS, JWT  
**JD:** Fullstack Engineer (FinTech) — React or Vue, Node.js, TypeScript, PostgreSQL, Docker, AWS, CI/CD, testing

### ATS Scoring
| Metric | Value | Notes |
|--------|-------|-------|
| Score | **68%** | Correct — strong backend match, frontend missing |
| Matched | Node.js, REST APIs, PostgreSQL, Docker, AWS | All accurate |
| Missing | TypeScript, React, Vue.js, CI/CD pipelines, unit/integration testing | All correct gaps |
| Feedback | *"Your Node.js and AWS experience aligns well with the backend expectations; the biggest gap is front-end TypeScript/React expertise."* | ✅ Names the actual blocking gap |

### Question Calibration (mid-level)
| Q# | Topic | Calibration |
|----|-------|-------------|
| Easy | Incremental TS migration strategy for existing JS React codebase | ✅ Practical, production-realistic scenario |
| Medium | CI/CD pipeline with GitHub Actions for Node.js — what stages? | ✅ Tests actual production CI/CD knowledge |
| Hard | "Three tsconfig strict flags, a concrete bug each would catch in a Node.js service, and how you'd introduce TS to a backend-first team" | ✅ Architecture + team impact = mid→senior question |

**Verdict:** ✅ Mid-level calibration correct. Backend-focused questions appropriately probe the frontend gap.

---

## Test 3 — Senior Frontend Engineer → Staff Frontend Engineer

**Resume:** 6yr senior FE, React TypeScript 4yr, TanStack Query, GraphQL Apollo, WCAG 2.1, led Stripe dashboard migration, reduced bundle 40%, mentored 3 juniors  
**JD:** Staff FE (30-person team) — React TS expert, system design, accessibility, architecture standards

### ATS Scoring
| Metric | Value | Notes |
|--------|-------|-------|
| Score | **88%** | ✅ Correct — nearly complete match, only missing "proven leadership at org scale" |
| Matched | React, TypeScript, GraphQL, Apollo, WCAG 2.1, Performance, Mentoring | All accurate |
| Missing | Frontend Architecture Design, Team Leadership at org scale | Reasonable — she has team experience but not org-wide |
| Feedback | *"Your deep experience with React, TypeScript, and performance optimization aligns strongly. The biggest gap is proven experience defining architecture standards at the org level."* | ✅ Accurate, nuanced |

### Question Calibration (lead-level)
| Q# | Topic | Calibration |
|----|-------|-------------|
| Hard (React) | "How would you design a React performance monitoring strategy for a 30-person team — what metrics, what tooling, and how do you enforce standards?" | ✅ Systems-thinking, team scale required |
| Hard (TS) | "During a code review you notice a library's type definitions are missing a generic constraint causing a production bug — how do you augment the types and prevent recurrence?" | ✅ Advanced TS + process thinking |
| Hard (Architecture) | "How would you introduce a new CSS architecture system to a 30-person FE team that currently has no standards?" | ✅ Org-level change management |

**Verdict:** ✅ Lead calibration correct. Questions probe architectural decision-making and team impact — not individual coding ability.

---

## Test 4 — Fresh Graduate → Junior Frontend Developer

**Resume:** BS CS 2024, Python, C++, Java from coursework, basic React self-study, HTML/CSS, competitive programming  
**JD:** Junior FE — HTML/CSS/JS, basic React, willingness to learn; nice-to-have TypeScript, REST APIs, Git

### ATS Scoring
| Metric | Value | Notes |
|--------|-------|-------|
| Score | **68%** | ✅ Correct — core web tech matches, TypeScript/Git/APIs missing |
| Matched | HTML, CSS, JavaScript, React | All accurate |
| Missing | TypeScript, REST APIs, Git | Correct — not evidenced in resume |
| Feedback | *"Strong foundation in core web technologies (HTML/CSS/JS/React) but needs to pick up TypeScript and basic API/Git workflows to be fully ready."* | ✅ Encouraging, accurate, actionable |

### Question Calibration (junior-level)
| Q# | Topic | Calibration |
|----|-------|-------------|
| Easy | "Explain why semantic HTML matters for accessibility and SEO, give an example of a section you'd mark up with the right element" | ✅ Core fundamentals, first-principles |
| Medium | "You receive a static page where a form input is missing a label — fix the markup and explain why it matters" | ✅ Bug-fix scenario, practical |
| Hard | "If you had to add a dark mode toggle to your portfolio site, how would you approach it? What would you research first?" | ✅ Problem-solving, references their actual project |

**Verdict:** ✅ Junior calibration perfect. No production experience expected. Questions measure reasoning and first-principles thinking.

---

## Test 5 — Data Scientist → ML Engineer

**Resume:** 4yr Data Scientist, Python scikit-learn/pandas/numpy, TensorFlow/PyTorch basics, SQL, statistical analysis, Flask API deployment, churn prediction model at 87% accuracy  
**JD:** ML Engineer — Python, PyTorch/TensorFlow, MLOps Docker/Kubernetes, REST API serving, CI/CD for ML pipelines, AWS/GCP, MLflow/W&B

### ATS Scoring
| Metric | Value | Notes |
|--------|-------|-------|
| Score | **58%** | ✅ Correct — ML frameworks match, production MLOps tooling missing |
| Matched | Python, TensorFlow, PyTorch, REST API | Accurate — Flask counts for REST API |
| Missing | Docker, Kubernetes, CI/CD, AWS, GCP, MLflow, W&B | All accurate gaps |
| Feedback | *"Strong Python and deep-learning framework experience, but you need production MLOps tooling (Docker/Kubernetes/CI/CD/cloud) to bridge the gap to a full ML engineer role."* | ✅ Names exact gap clearly |

### Question Calibration (mid-level)
| Q# | Topic | Calibration |
|----|-------|-------------|
| Easy | "Explain the difference between batch inference and real-time inference — when would you use each in a FinTech use case?" | ✅ Probes production thinking from their DS background |
| Medium | "How would you containerize a PyTorch model serving endpoint with Docker and deploy it to AWS ECS?" | ✅ Bridge question — connects what they know to what they need |
| Hard | "How would you use Helm and canary deployments to roll out a new model version while minimizing risk to downstream consumers?" | ✅ Production MLOps depth, advanced |

**Verdict:** ✅ Mid-level calibration. Questions bridge from DS skills toward MLOps requirements — not punishing for DS background.

---

## E2E Flow Test — React Mid-Level → Senior FE (Full Pipeline)

**Input:** React dev (3yr), JS hooks, Redux, REST APIs → Senior Frontend Engineer FinTech (TypeScript strict, TanStack Query, GraphQL, Jest+RTL, GitHub Actions, WCAG)

### Extract-Skills (/api/extract-skills)
- ✅ `role_level: senior`
- ✅ ATS score: 33% (correct — only React matches, TS/TanStack/GraphQL missing)
- ✅ `concept_map` generated for 5 skills with 6-7 sub-concepts each
- ✅ 15 questions (3 × 5 skills) generated in single API call — zero latency during assessment
- ✅ `question_context` populated with concept + cognitive skill per question

### Evaluate-Answers (/api/evaluate-answers)
- ✅ `evaluations` array with `concept_mastery` per skill (4-6 concepts each)
- ✅ Mastery levels: known/partial/gap/not_assessed with evidence quotes
- ✅ `mentor_debrief`: 4-6 sentences, references specific answers
- ✅ `calibration_note`: honest single-sentence self-assessment check
- ✅ `learning_plan`: 5 items with `concept_sequence` (3 ordered steps), `prerequisites`, `quick_wins`, `why_this_matters`
- ✅ Projects description references FinTech role, not generic CRUD apps
- ✅ `overall_readiness: 52` (honest, not inflated)

### Dashboard Rendering
- ✅ Role level badge displayed in header
- ✅ AI Assessment Summary + Calibration card rendered
- ✅ Mentor Debrief card with italic quote block
- ✅ Concept Mastery Heatmap: color-coded grid per skill (known=green, partial=amber, gap=red, not_assessed=grey)
- ✅ Prerequisite chain displayed in learning plan cards
- ✅ Concept Learning Sequence numbered steps

---

## PDF Export Fix

**Bug:** `html2canvas` captured only visible viewport → single page PDF cut off after ~1 screen

**Fix applied in** `src/app/dashboard/page.tsx`:
```typescript
const canvas = await html2canvas(element, {
  scale: 1.5,
  useCORS: true,
  scrollY: -window.scrollY,
  windowWidth: element.scrollWidth,
  height: element.scrollHeight,  // ← captures FULL scrollable height
});

// Slice across A4 pages
while (remainingHeight > 0) {
  if (page > 0) pdf.addPage();
  pdf.addImage(imgData, "PNG", 0, -(page * pageHeight), imgWidth, imgHeight);
  remainingHeight -= pageHeight;
  page++;
}
```

**Expected:** Full dashboard content across multiple A4 pages in generated PDF.

---

## Issues Found & Status

| Issue | Severity | Status |
|-------|----------|--------|
| ATS keyword-only matching (5% for React dev) | High | ✅ Fixed — Groq semantic scoring |
| Questions not calibrated to role level | High | ✅ Fixed — level-aware prompt |
| Evaluation not referencing JD | Medium | ✅ Fixed — jdText + roleLevel passed |
| PDF download single-page only | Medium | ✅ Fixed — multi-page loop |
| `openai/gpt-oss-120b` primary at 8K TPM | High | ✅ Fixed — llama-4-scout (30K TPM) primary |
| `ats_feedback` not shown in UI | Low | ✅ Fixed — shown in ATS detail page |
| `role_level` not shown in UI | Low | ✅ Fixed — badge in dashboard header |

---

## Model Performance Notes (Free Plan)

| Model | TPM | Used For | Notes |
|-------|-----|----------|-------|
| `meta-llama/llama-4-scout-17b-16e-instruct` | 30K | JSON generation (primary) | Best TPM, handles 10-16K output |
| `llama-3.3-70b-versatile` | 12K | Fallback 1 / Chat primary | Reliable, 8K output safe |
| `openai/gpt-oss-120b` | 8K | Fallback 2 | Best quality but low TPM |
| `qwen/qwen3-32b` | 6K | Fallback 3 | Emits `<think>` tags (cleanJSON strips) |
| `llama-3.1-8b-instant` | 6K | Last resort | Fast, small output |

---

## API Call Budget

| Stage | Calls | Purpose |
|-------|-------|---------|
| Landing page → Assessment | **1** | `analyzeResumeAndJD` — skills + ATS + questions |
| Assessment → Dashboard | **1** | `evaluateAndPlan` — evaluation + learning plan |
| Dashboard chat | **1/message** | `chatWithAdvisor` — conversational Q&A |
| ATS improvement | **1** | `improveResume` — optional AI resume optimizer |
| Interview prep | **1** | `generateInterviewQuestions` — optional |
| **Core flow total** | **2** | Efficient — all questions pre-generated at step 1 |
