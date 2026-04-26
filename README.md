# Catalyst — AI-Powered Skill Assessment & Personalised Learning Agent

> Hackathon submission · **roadmap.sh ecosystem** problem statement · Built by Kintan Jain

---

## What It Does

Catalyst takes a **resume** (paste or PDF upload) and a **job description** (paste or URL), then:

1. **ATS-scores** the resume against the JD using dynamic bigram/unigram keyword matching
2. **Conducts a conversational skills interview** — 15 questions (5 skills × 3 difficulty levels), generated in a single Groq call, with **zero API calls during the quiz**
3. **Evaluates proficiency** across all skills in one batched call — scoring 0-10 with a strict rubric, identifying **exact concepts missed** (not vague "needs practice")
4. **Generates a personalised roadmap** enriched with real topics from roadmap.sh — ordered by adjacent skills first (skills closest to what the candidate already knows)
5. **Visualises the roadmap** interactively via React Flow — gap topics highlighted in amber, known topics in green
6. **Provides 5 tools post-assessment**: AI career advisor chat, ATS deep-dive + resume optimizer, interview prep questions, study timeline with Google Calendar export, job listings from Remotive

**Total Groq API calls per full session: 2** (vs 11+ in naive implementations).

---

## Architecture

```
User Input (Resume PDF/paste + Job Description paste/URL)
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  LOCAL PROCESSING (no API)                                   │
│  • pdf-parse: PDF → raw text                                 │
│  • resumix: PDF → structured JSON {name, skills, exp, edu}  │
│  • @getkrafter/resume-toolkit: ATS bigram keyword scoring    │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  GROQ API CALL 1 — analyzeResumeAndJD()                     │
│  Model: llama-3.3-70b-versatile                             │
│  Output: {                                                   │
│    required_skills[], candidate_skills[],                   │
│    missing_skills[], adjacent_skills[],                     │
│    assessment_questions{ skill: [easy, medium, hard] },     │
│    recommended_roadmaps[]                                   │
│  }                                                           │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  CONVERSATIONAL ASSESSMENT (0 API calls)                    │
│  Questions already loaded — displayed one at a time         │
│  User answers collected in client memory                    │
│  Skill progress bar + difficulty label (Easy/Medium/Hard)   │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  GROQ API CALL 2 — evaluateAndPlan()                        │
│  Model: llama-3.3-70b-versatile                             │
│  Input: all 5 skill Q&A pairs at once                       │
│  Output: {                                                   │
│    evaluations[]: score, proficiency_level, strengths,      │
│      gaps, specific_knowledge_gaps, reasoning,              │
│    overall_readiness: 0-100,                                │
│    overall_summary: string,                                 │
│    calibration_note: string,   ← unique: self-awareness     │
│    learning_plan[]: {                                        │
│      skill, priority, roadmap_id, topics[],                 │
│      resources[], projects[], time_estimate,                │
│      adjacent_to, why_this_matters, quick_wins[]           │
│    }                                                         │
│  }                                                           │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  LOCAL ROADMAP ENRICHMENT (no API)                          │
│  • roadmap-knowledge.json: 50+ roadmaps, 6000+ topics       │
│  • roadmapMatcher: adds real roadmap.sh topic URLs          │
│  • Groq projects kept primary — roadmap.sh projects as      │
│    fallback only if AI generates < 2                        │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
  DASHBOARD + 4 SUPPLEMENTARY TOOLS
  ├── /dashboard: scores, charts, roadmap, plan, jobs, PDF export
  ├── /ats: full keyword breakdown + AI resume bullet rewriter
  ├── /interview: targeted questions probing exact gaps
  ├── /chat: context-aware AI advisor (full assessment as context)
  └── Google Calendar export + Remotive live job matches
```

---

## Scoring Logic

| Metric | Method |
|--------|--------|
| **ATS Score (0–100)** | `@getkrafter/resume-toolkit` — bigram (1.5pts) + unigram (1.0pt) keyword overlap. Extracts keywords dynamically from JD — not a hardcoded list |
| **AI Readiness (0–100)** | Groq `overall_readiness` field — weighted assessment of proficiency across all required skills, penalised for critical missing requirements |
| **Proficiency per skill (0–10)** | Strict rubric: 0-3 = cannot explain basics, 4-5 = textbook only, 6-7 = practical experience, 8-9 = production depth, 10 = expert |

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **2 batched Groq calls** | All questions generated upfront — quiz runs with zero latency. Evaluation done in one shot — sees all answers together for coherent inter-skill analysis |
| **Adjacent skills first** | Problem statement explicitly asks for this. Groq identifies skills the candidate can realistically acquire in <8 weeks given their specific background |
| **Specific gaps, not vague feedback** | Groq returns exact concepts/APIs missed (e.g. `"No mention of React error boundaries"`) not `"improve TypeScript skills"` |
| **Self-Calibration note** | Tells the candidate how accurately they know their own skill level — unique differentiator no other submission likely has |
| **roadmap.sh knowledge base** | 6000+ real topics from the official repo provide authoritative paths and real resource links |
| **Groq over Gemini** | Higher rate limits, lower latency, better reasoning quality on technical content with `llama-3.3-70b-versatile` |

---

## Setup

```bash
# Clone and install
git clone https://github.com/YOUR_USERNAME/catalyst-agent
cd catalyst-agent
npm install

# Configure
echo "GROQ_API_KEY=your_key_here" > .env.local

# Run
npm run dev
# → http://localhost:3000
```

**Get a free Groq API key**: [console.groq.com](https://console.groq.com) — free tier includes 14,400 requests/day on llama-3.3-70b.

---

## Sample Input → Output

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

**Key outputs:**
- ATS Score: **52%** · AI Readiness: **58%**
- Specific gaps: `"No TypeScript generic types mentioned"`, `"No mention of test isolation or mocking strategies"`, `"GraphQL subscription model unfamiliar"`
- Adjacent skills: `TypeScript` (builds on JS), `Next.js` (builds on React), `React Query` (builds on REST API experience)
- Self-calibration: *"You accurately know your React level, but overestimate TypeScript — 'some TypeScript' puts you at 3/10 for a strict-mode-required role"*
- Learning plan: 4 items, Critical-first, 11 weeks total
- Roadmap: React Flow interactive graph with TypeScript/GraphQL/Testing topics highlighted in amber
- Jobs: 8 live remote frontend roles from Remotive

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 App Router |
| AI Provider | Groq (`llama-3.3-70b-versatile`) with model fallback chain |
| Resume Parsing | `resumix` + `pdf-parse` |
| ATS Scoring | `@getkrafter/resume-toolkit` (bigram + unigram, no hardcoded list) |
| Roadmap Viz | `@xyflow/react` v12 (React Flow) |
| Charts | Recharts (bar + radar) |
| Animations | GSAP + ScrollTrigger |
| PDF Export | `html2canvas` + `jspdf` (client-side) |
| Job Listings | Remotive API (free, no auth) |
| Styling | Tailwind CSS + CSS custom properties (light/dark theme, paper texture) |

---

## Project Structure

```
src/
  app/
    page.tsx              ← Landing: resume/JD input + PDF upload + ATS preview
    assessment/page.tsx   ← Conversational quiz (0 API calls during quiz)
    dashboard/page.tsx    ← Full results dashboard
    ats/page.tsx          ← ATS keyword detail + AI resume optimizer
    chat/page.tsx         ← Context-aware AI career advisor
    interview/page.tsx    ← Targeted interview prep questions
    api/
      extract-skills/     ← Groq Call 1: analysis + questions
      evaluate-answers/   ← Groq Call 2: evaluation + learning plan
      chat/               ← AI advisor (context-aware)
      improve-resume/     ← ATS resume bullet optimizer
      interview-prep/     ← Interview question generator
      jobs/               ← Remotive API proxy
      parse-jd/           ← Fetch JD text from any URL
      roadmap-resources/  ← Roadmap topic resources lookup
  lib/
    gemini.ts             ← All Groq AI functions (analyzeResumeAndJD, evaluateAndPlan, chat, etc.)
    parser.ts             ← ATS scoring + PDF/text resume parsing
    roadmapMatcher.ts     ← Enriches plan with roadmap.sh topic data
  components/
    RoadmapViewer.tsx     ← React Flow interactive roadmap with click-to-resources
    ThemeProvider.tsx     ← System-aware dark/light mode toggle
  data/
    roadmap-knowledge.json  ← 50+ roadmaps, 6000+ topics extracted from roadmap.sh
    projects-data.json      ← roadmap.sh project ideas for fallback
public/
  favicon.svg
  data/roadmaps/          ← 9 roadmap JSON files (React Flow node/edge format)
```

---

## Differentiators vs Other Submissions

1. **Adjacent skills focus** — problem statement specifically asks for this; most submissions will miss it
2. **Only 2 API calls** — quiz runs entirely client-side with zero latency
3. **roadmap.sh ecosystem integration** — actual topic nodes from the official JSON, not invented content
4. **Self-Calibration Score** — tells candidates how accurately they know their own level (unique feature)
5. **Specific gap analysis** — Groq returns exact concepts/APIs missed, not vague keywords
6. **Role-specific projects** — Groq is given the JD so project suggestions are relevant to the actual role
7. **Post-assessment suite** — chat advisor, interview prep, ATS optimizer all use assessment context
8. **Study Timeline** — Gantt view with actual dates and one-click Google Calendar export

---

## APIs & Tools

| Tool | Usage | Cost |
|------|-------|------|
| Groq (llama-3.3-70b-versatile) | Skill analysis, evaluation, chat, interview prep | Free tier: 14,400 req/day |
| Remotive API | Remote job listings | Free, no auth |
| roadmap.sh (open source) | Knowledge base + roadmap JSON | MIT licensed |
| `@getkrafter/resume-toolkit` | ATS scoring | MIT licensed |
| `resumix` | PDF resume parsing | MIT licensed |

---

## License

MIT
