# Catalyst — AI-Powered Skill Assessment & Personalised Learning Agent

> Hackathon submission · **roadmap.sh ecosystem** problem statement · Built by Kintan Jain

---

## What It Does

Catalyst takes a **resume** (paste or PDF upload) and a **job description** (paste or URL), then:

1. **Detects your role level** (intern / junior / mid / senior / lead) and calibrates everything accordingly
2. **Semantically ATS-scores** the resume against the JD using Groq — partial credit for transferable skills, not just keyword overlap
3. **Conducts a conversational skills interview** — minimum 5 skills × 3 questions each (Easy / Medium / Hard), pre-generated in a single Groq call. Questions are **cross-skill scenarios** (e.g. a React question weaves in TypeScript types and API error handling), with **zero API calls during the quiz**
4. **Evaluates proficiency** across all skills at the concept level — scoring 0–10 with a strict rubric, returning exact sub-concepts missed, a **"Skills I'm Good At"** section for strong scores, and a **Self-Calibration note** on how accurately you know your own level
5. **Generates a personalised roadmap** enriched with real topics from roadmap.sh — adjacent skills first, with the most **specific roadmap matched to each skill** (e.g. `aws`, `ai-engineer`, `kubernetes` rather than just `backend`)
6. **Visualises the roadmap** interactively via React Flow — gap topics highlighted in amber, known topics in green, each node links to curated resources on roadmap.sh
7. **Provides 5 post-assessment tools** with a **sticky sidebar for quick navigation**: AI career advisor chat, ATS deep-dive + resume optimizer, interview prep (with full expected answers, accumulated across regenerations), **dynamic live job listings** (Remotive category auto-inferred from skills), PDF export

**2 user-facing AI phases** — the quiz has zero AI calls; Phase 1 is a single Groq request; Phase 2 fires parallel Groq requests (per-skill evaluation + summary + per-skill plans) for depth and quality, all behind one loading spinner.

---

## System Architecture

```mermaid
flowchart TD
    subgraph INPUT ["📥 Input Layer"]
        R["Resume (PDF / Paste)"]
        J["Job Description (Paste / URL)"]
    end

    subgraph LOCAL1 ["⚙️ Local Processing — no API"]
        PDF["pdf-parse + resumix\nPDF → structured text"]
        PARSE_JD["/api/parse-jd\nURL → JD text"]
    end

    subgraph GROQ1 ["🤖 Groq Call 1 — analyzeResumeAndJD()"]
        G1A["Role Level Detection\nintern / junior / mid / senior / lead"]
        G1B["Semantic ATS Score 0–100\nmatched / missing / feedback"]
        G1C["Concept Map\n5 skills × 6–7 sub-concepts each"]
        G1D["15 Questions Pre-generated\n5 skills × Easy / Medium / Hard"]
        G1E["Adjacent Skills\nlearnable in under 8 weeks"]
    end

    subgraph QUIZ ["💬 Assessment — 0 API calls"]
        Q["Questions shown one at a time\nAnswers collected in client memory\nConcept context banner per question"]
    end

    subgraph GROQ2 ["🤖 Groq Call 2 — evaluateAndPlan()"]
        G2A["Concept Mastery per skill\nknown / partial / gap / not_assessed"]
        G2B["Proficiency Score 0–10\nrole-calibrated rubric"]
        G2C["Mentor Debrief\nspecific human-tone feedback"]
        G2D["Self-Calibration Note\nhow accurately you know your level"]
        G2E["Learning Plan\nconcept sequences, prerequisites,\nrole-specific projects, quick wins"]
    end

    subgraph LOCAL2 ["⚙️ Local Enrichment — no API"]
        RM["roadmap-knowledge.json\n50+ roadmaps · 6000+ topics"]
        ENR["Enrich plan with roadmap.sh\ntopic URLs and resources"]
    end

    subgraph DASH ["📊 Dashboard and Tools"]
        D1["Dashboard — scores, heatmap,\nroadmap viz, plan, jobs, PDF export"]
        D2["ATS Detail + Resume Optimizer"]
        D3["Interview Prep Generator"]
        D4["AI Career Advisor Chat"]
    end

    R & J --> LOCAL1
    LOCAL1 --> GROQ1
    GROQ1 --> QUIZ
    QUIZ --> GROQ2
    GROQ2 --> LOCAL2
    LOCAL2 --> DASH
```

---

## User Journey

```mermaid
flowchart LR
    A([Start]) --> B["Landing Page\nResume + JD input"]
    B --> C{Resume source}
    C -->|Paste text| D["Paste textarea"]
    C -->|Upload PDF| E["react-dropzone\nPDF → text"]
    D & E --> F{JD source}
    F -->|Paste text| G["JD textarea"]
    F -->|Enter URL| H["/api/parse-jd\nURL → text"]
    G & H --> I["Initialize Agent"]
    I --> J["/api/extract-skills\nGroq Call 1 ~ 5s"]
    J --> K["ATS Preview shown\nRole level detected\n15 questions ready"]
    K --> L["Assessment page\n15 questions zero API calls"]
    L --> M["Answer Q1 Easy"]
    M --> N["Answer Q2 Medium"]
    N --> O["Q15 Hard or Skip"]
    O --> P["/api/evaluate-answers\nGroq Call 2 ~ 8s"]
    P --> Q["Dashboard\nFull results"]
    Q --> R1["/ats — ATS Detail\nResume Optimizer"]
    Q --> R2["/interview — Prep Qs"]
    Q --> R3["/chat — AI Advisor"]
    Q --> R4["Export PDF\nmulti-page A4"]
```

---

## Feature Map

```mermaid
mindmap
  root((Catalyst))
    Input
      Resume paste or PDF upload
      JD paste or URL fetch
      ATS preview before starting
    Assessment Agent
      Role level detection
      Semantic ATS score 0-100
      Concept map per skill
      Minimum 5 skills assessed
      Cross-skill scenario questions
      Zero API calls during quiz
      Skip recorded as gap
      Concept context banner
    Evaluation Engine
      Concept mastery heatmap
        known / partial / gap / not_assessed
      Proficiency 0-10 per skill
      Role-calibrated scoring rubric
      Specific knowledge gaps shown
      Skills I am Good At section
      Mentor debrief feedback
      Self-calibration note
      Overall readiness 0-100
    Learning Plan
      Adjacent skills first
      Specific roadmap per skill
        aws / ai-engineer / kubernetes not just backend
      Deduplicated plan items
      Concept learning sequences
      Prerequisites chain
      Role-specific projects
      Quick wins list
      Time estimates
      Curated resources
    Roadmap Integration
      50+ roadmaps
      6000+ official topics
      React Flow visualization
        Known topics green
        Gap topics amber
      Click node for curated resources
    Dashboard Navigation
      Sticky sidebar on desktop
      Hamburger menu on mobile
      Scroll-based active section tracking
      Jump to any section instantly
    Post-Assessment Tools
      ATS deep-dive page
      AI resume optimizer
      Interview prep generator
        Accumulated questions across runs
        Full expected answer per question
      Context-aware chat advisor
      Dynamic live jobs Remotive
        Category inferred from skills
        software-dev / devops / data / design
      PDF export multi-page
    Tech
      Groq 5-model fallback chain
      roadmap.sh knowledge base
      GSAP animations
      Dark and light mode
      Paper texture theme
```

---

## Scoring Logic

| Metric | Method |
|--------|--------|
| **ATS Score (0–100)** | Groq semantic evaluation — partial credit for transferable skills (JavaScript counts toward TypeScript; Flask counts toward REST API). Not keyword overlap. |
| **AI Readiness (0–100)** | Groq `overall_readiness` — weighted proficiency across required skills, penalised for critical missing requirements, calibrated to role level |
| **Proficiency per skill (0–10)** | Strict role-calibrated rubric: 0–3 = basics unclear, 4–5 = textbook only, 6–7 = practical experience, 8–9 = production depth, 10 = expert |
| **Concept Mastery** | Per sub-concept: `known` / `partial` / `gap` / `not_assessed` — based on evidence from actual interview answers |

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **2-phase AI architecture** | Phase 1 = single Groq request (questions + ATS + concept map). Phase 2 = parallel Groq requests hidden behind one spinner: each skill evaluated independently, then a summary call, then per-skill plans — all concurrent. Quiz itself = 0 AI calls |
| **Minimum 5 skills, cross-skill questions** | Assessment always covers at least 5 skills. Each question weaves in context from related skills (e.g. a React question references TypeScript types + API fetching) — tests integrated knowledge, not isolated recall |
| **Role-level detection** | intern/junior/mid/senior/lead detected from JD, drives question depth and scoring calibration — intern gets reasoning questions, senior gets architecture questions |
| **Semantic ATS via Groq** | Fixes the "5% for a React developer applying to a React job" problem. Groq awards partial credit for transferable skills |
| **Adjacent skills first** | Problem statement explicitly asks for this. Groq identifies skills learnable in <8 weeks given the candidate's specific background |
| **Specific roadmap matching** | Each learning plan item gets the most specific available roadmap ID (e.g. `aws`, `ai-engineer`, `kubernetes`) — not a generic `backend` fallback |
| **Concept-level mastery** | Returns exact sub-concepts missed (e.g. `"No mention of React error boundaries"`) not `"improve TypeScript skills"` |
| **Self-Calibration note** | Tells candidates how accurately they know their own level — unique feature no other submission likely has |
| **Sidebar dashboard navigation** | Sticky desktop sidebar + mobile hamburger drawer — IntersectionObserver replaced with scroll-based tracking for accuracy across tall sections (roadmap, learning plan) |
| **Dynamic Remotive categories** | Job listings category (software-dev / devops-sysadmin / data / design / qa) inferred from the candidate's skill keywords — no static filter |
| **5-model fallback chain** | Primary: llama-4-scout (30K TPM). Fallbacks: llama-3.3-70b → gpt-oss-120b → qwen3-32b → llama-3.1-8b. Never hits a hard rate-limit wall |
| **roadmap.sh knowledge base** | 6000+ real topics provide authoritative paths and real resource links — local, no API cost |

---

## Setup

```bash
# Clone and install
git clone https://github.com/YOUR_USERNAME/catalyst-agent
cd catalyst-agent
npm install

# Configure
cp .env.local.example .env.local
# Edit .env.local — add your GROQ_API_KEY

# Run
npm run dev
# → http://localhost:3000
```

**Get a free Groq API key**: [console.groq.com](https://console.groq.com) — free tier includes 14,400 requests/day.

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
- Role level detected: **mid**
- ATS Score: **33%** · AI Readiness: **52%** (honest — only React matches, TS/TanStack/GraphQL missing)
- Concept mastery: React hooks → `known`, TypeScript generics → `gap`, GraphQL subscriptions → `not_assessed`
- Adjacent skills: `TypeScript` (builds on JS), `Next.js` (builds on React), `TanStack Query` (builds on REST API experience)
- Mentor debrief: *"Your Redux answer shows solid state management thinking. TypeScript generics were the clearest gap — you described the syntax correctly but couldn't explain why they're needed in this JD's API layer."*
- Self-calibration: *"You accurately know your React level, but overestimate TypeScript — 'some TypeScript' puts you at 3/10 for a strict-mode-required role"*
- Learning plan: 5 items, Critical-first, prerequisites chained, role-specific FinTech projects

See `samples/` for complete resume + JD pairs and full API response JSONs.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 App Router |
| AI Provider | Groq — `llama-4-scout-17b-16e-instruct` primary (30K TPM), 4-model fallback chain |
| Resume Parsing | `resumix` + `pdf-parse` |
| ATS Scoring | Groq semantic evaluation (embedded in Call 1) |
| Roadmap Viz | `@xyflow/react` v12 (React Flow) |
| Charts | Recharts (bar + radar) |
| Animations | GSAP + ScrollTrigger |
| PDF Export | `html2canvas` + `jspdf` (client-side, multi-page) |
| Job Listings | Remotive API (free, no auth) |
| Styling | Tailwind CSS + CSS custom properties (light/dark, paper texture) |

---

## Project Structure

```
src/
  app/
    page.tsx              ← Landing: resume/JD input, PDF upload, ATS preview
    assessment/page.tsx   ← Conversational quiz (0 API calls during quiz)
    dashboard/page.tsx    ← Full results dashboard
    ats/page.tsx          ← ATS keyword detail + AI resume optimizer
    chat/page.tsx         ← Context-aware AI career advisor
    interview/page.tsx    ← Targeted interview prep questions
    api/
      extract-skills/     ← Groq Call 1: role level + ATS + concept map + questions
      evaluate-answers/   ← Groq Call 2: mastery + evaluation + learning plan
      chat/               ← AI advisor (full assessment as context)
      improve-resume/     ← ATS resume bullet optimizer
      interview-prep/     ← Interview question generator
      jobs/               ← Remotive API proxy
      parse-jd/           ← Fetch JD text from any URL
      roadmap-resources/  ← Roadmap topic resources lookup
  lib/
    gemini.ts             ← All Groq AI functions (analyzeResumeAndJD, evaluateAndPlan, etc.)
    parser.ts             ← ATS fallback scoring + PDF/text resume parsing
    roadmapMatcher.ts     ← Enriches plan with roadmap.sh topic data
  components/
    CatalystLogo.tsx      ← Shared hexagon+bolt SVG logo component
    RoadmapViewer.tsx     ← React Flow interactive roadmap
    ThemeProvider.tsx     ← System-aware dark/light mode toggle
  data/
    roadmap-knowledge.json  ← 50+ roadmaps, 6000+ topics from roadmap.sh
    projects-data.json      ← roadmap.sh project ideas
public/
  favicon.svg
  data/roadmaps/          ← 9 roadmap JSON files (React Flow node/edge format)
samples/
  resumes/                ← 5 sample resumes (CS intern through data scientist)
  job-descriptions/       ← 5 matching JDs
  outputs/                ← Actual API response JSONs for all 5 test cases
```

---

## Differentiators vs Other Submissions

1. **Adjacent skills focus** — problem statement specifically asks for this; most submissions will miss it
2. **Concept-level mastery heatmap** — known/partial/gap/not_assessed per sub-concept, not just skill scores
3. **Self-Calibration note** — tells candidates how accurately they know their own level (unique feature)
4. **Mentor debrief** — 4–6 sentences referencing specific answers, not generic feedback
5. **Role-level calibration** — intern gets fundamentals questions, senior gets architecture questions
6. **2-phase AI architecture** — quiz runs with zero AI latency; Phase 2 uses parallel Groq calls (per-skill eval + summary + plans) for depth, all behind one spinner
7. **Semantic ATS** — Groq awards partial credit for transferable skills, not keyword overlap
8. **Role-specific projects** — Groq is given the JD so project suggestions match the actual role context

---

## Model Fallback Chain

| Model | TPM Limit | Role |
|-------|-----------|------|
| `meta-llama/llama-4-scout-17b-16e-instruct` | 30,000 | Primary — handles large JSON outputs |
| `llama-3.3-70b-versatile` | 12,000 | Fallback 1 / Chat primary |
| `openai/gpt-oss-120b` | 8,000 | Fallback 2 |
| `qwen/qwen3-32b` | 6,000 | Fallback 3 |
| `llama-3.1-8b-instant` | 6,000 | Last resort |

---

## APIs & Tools

| Tool | Usage | Cost |
|------|-------|------|
| Groq (llama-4-scout primary) | Skill analysis, evaluation, chat, interview prep | Free tier |
| Remotive API | Remote job listings | Free, no auth |
| roadmap.sh (open source) | Knowledge base + roadmap JSON | MIT licensed |

---

## License

MIT
