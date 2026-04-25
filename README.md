# Catalyst — AI-Powered Skill Assessment & Personalised Learning Agent

> Hackathon submission for **Catalyst** · Built by Kintan Jain

---

## What It Does

Catalyst takes a **resume** (paste or PDF upload) and a **job description**, then:

1. **Scans and scores** the resume against the JD using bigram/unigram ATS matching
2. **Conducts a conversational interview** — 15 targeted questions (5 skills × 3 difficulty levels) generated in a single Gemini call, with zero API calls during the quiz itself
3. **Evaluates proficiency** across all skills at once and identifies gaps + adjacent learnable skills
4. **Generates a personalised roadmap** enriched with real topics from the roadmap.sh ecosystem
5. **Visualises the roadmap** interactively (React Flow), highlighting known skills vs gaps
6. **Fetches live job listings** matching current skills via Remotive API (free, no auth)
7. **Exports the learning plan** to PDF

**Total Gemini API calls per session: 2** (vs. 11+ in naive implementations).

---

## Architecture

```
User Input (Resume + JD)
        │
        ▼
┌─────────────────────────────────────────────────────┐
│  LOCAL PROCESSING (no API)                          │
│  • pdf-parse: PDF → raw text                        │
│  • resumix: PDF → structured JSON (skills/exp/edu)  │
│  • @getkrafter/resume-toolkit: ATS bigram scoring   │
└─────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────┐
│  GEMINI CALL 1 — analyzeResumeAndJD()               │
│  Output: {                                          │
│    required_skills, candidate_skills,               │
│    missing_skills, adjacent_skills,                 │
│    assessment_questions[5 skills × 3 Qs],           │
│    recommended_roadmaps[]                           │
│  }                                                  │
└─────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────┐
│  CONVERSATIONAL ASSESSMENT (0 API calls)            │
│  Questions pre-loaded, displayed one at a time      │
│  Answers collected entirely client-side             │
└─────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────┐
│  GEMINI CALL 2 — evaluateAndPlan()                  │
│  Input: all 5 skill Q&A pairs at once               │
│  Output: {                                          │
│    evaluations[]: score, proficiency, gaps,         │
│    overall_readiness, overall_summary,              │
│    learning_plan[]: adjacent-first, role-specific   │
│  }                                                  │
└─────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────┐
│  LOCAL ENRICHMENT (no API)                          │
│  • roadmap-knowledge.json: 50+ roadmaps, 6000+ topics│
│  • roadmapMatcher: adds real roadmap.sh topic URLs  │
│  • Remotive API: live job listings (no auth)        │
└─────────────────────────────────────────────────────┘
        │
        ▼
DASHBOARD
  ├── ATS Score + AI Readiness (dual metrics)
  ├── Bar chart + Radar chart of proficiency
  ├── Critical gaps with subtopics
  ├── Missing + Adjacent skills panels
  ├── Interactive React Flow roadmap (know/gap/to-learn)
  ├── Learning plan cards (topics, resources, projects)
  ├── Live remote job listings (Remotive API)
  └── PDF export
```

---

## Scoring Logic

| Metric | Method |
|--------|--------|
| **ATS Score** | `@getkrafter/resume-toolkit` — bigram (1.5 pts) + unigram (1.0 pt) keyword overlap between resume and JD text |
| **AI Readiness** | Gemini `overall_readiness` field (0–100) — weighted assessment of proficiency across all required skills |
| **Proficiency per skill** | 0–10 score from Gemini based on quality and depth of conversational answers |

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **2 batched Gemini calls** | All questions generated upfront (no per-skill round-trips); evaluation done in one shot — faster UX, lower cost, fewer failure points |
| **Adjacent skills prioritisation** | Problem statement explicitly asks for "skills the candidate can realistically acquire"; Gemini prompt enforces adjacent-first ordering in the plan |
| **roadmap.sh knowledge base** | 6000+ real topics from the official repo provide authoritative learning paths and real resource links |
| **Open-source ATS** | `@getkrafter/resume-toolkit` for deterministic bigram scoring (not a hardcoded keyword list) |
| **Open-source resume parsing** | `resumix` for structured PDF parsing without any cloud API or billing |
| **Zero-auth job API** | Remotive API is free with no key required — simpler, more reliable for demo |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| AI | Gemini 2.0 Flash |
| Resume Parsing | `resumix` + `pdf-parse` |
| ATS Scoring | `@getkrafter/resume-toolkit` |
| Roadmap Viz | `@xyflow/react` (React Flow v12) |
| Charts | Recharts (bar + radar) |
| Animations | GSAP + ScrollTrigger |
| PDF Export | `html2canvas` + `jspdf` |
| Job Listings | Remotive API (free, no auth) |
| Styling | Tailwind CSS (dark/light mode, paper texture) |

---

## Setup

```bash
# Clone and install
git clone https://github.com/YOUR_USERNAME/catalyst-agent
cd catalyst-agent
npm install

# Configure
cp .env.local.example .env.local
# Edit .env.local and add:  GEMINI_API_KEY=your_key_here

# Run
npm run dev
# → http://localhost:3000
```

**Get a free Gemini API key**: [aistudio.google.com](https://aistudio.google.com)

---

## Sample Inputs & Outputs

**Resume:**
```
React Developer, 3 years. Skills: JavaScript, React, HTML, CSS, Git, REST APIs.
Built e-commerce dashboard using React + Redux. B.Tech CS 2022.
```

**JD:**
```
Senior Frontend Engineer — React, TypeScript, Next.js, GraphQL, Jest/Cypress.
CI/CD experience required. Performance optimisation a plus.
```

**Output:**
- ATS Score: **52%** · AI Readiness: **61%**
- Gaps identified: TypeScript, GraphQL, Next.js, Testing
- Adjacent skills: TypeScript (builds on JS), Next.js (builds on React)
- Learning plan: 4 items · roadmap.sh links + role-specific projects
- Live jobs: 8 remote frontend roles from Remotive

---

## Project Structure

```
src/
  app/
    page.tsx              ← Landing: resume/JD input + ATS preview
    assessment/page.tsx   ← Conversational quiz (0 API calls during quiz)
    dashboard/page.tsx    ← Full results + roadmap + jobs + PDF export
    api/
      extract-skills/     ← Gemini Call 1: skills + questions
      evaluate-answers/   ← Gemini Call 2: eval + learning plan
      jobs/               ← Remotive API proxy
  lib/
    gemini.ts             ← 2 batched Gemini functions
    parser.ts             ← ATS scoring + PDF parsing (open source)
    roadmapMatcher.ts     ← Enriches plan with roadmap.sh topic URLs
  components/
    RoadmapViewer.tsx     ← React Flow interactive roadmap
    ThemeProvider.tsx     ← Dark/light mode toggle
  data/
    roadmap-knowledge.json  ← 50+ roadmaps, 6000+ topics
public/
  data/roadmaps/          ← 9 roadmap JSON files (React Flow format)
```

---

## APIs & Tools Declared

| Tool | Usage | Cost |
|------|-------|------|
| Google Gemini 2.0 Flash | Skill analysis + evaluation | Free tier (1500 req/day) |
| Remotive API | Remote job listings | Free, no auth |
| roadmap.sh (open source) | Knowledge base + roadmap JSON | MIT licensed |
| `@getkrafter/resume-toolkit` | ATS scoring | MIT licensed |
| `resumix` | PDF resume parsing | MIT licensed |
