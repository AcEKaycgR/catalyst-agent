# Demo Video Script — Catalyst
## 3–5 Minute Walkthrough

**Tool**: Loom (free) or OBS or screen recorder of your choice  
**Target length**: 3:30–4:30 minutes  
**Format**: Screen recording with your voice over it

---

## Before You Record

**Prepare these inputs** (paste into a text file to copy quickly):

**Resume text** (paste this):
```
Kintan Jain — Full Stack Developer
Skills: JavaScript (4 yrs), React (3 yrs), HTML/CSS, REST APIs, Git, Node.js basics, SQL
Experience:
- Frontend Developer @ StartupX (2022-present): Built React dashboards using hooks, Redux Toolkit, REST API integration. Led migration from class components to functional components. ~50k users.
- Junior Dev @ Agency (2021-2022): Vanilla JS, jQuery, basic React.
Education: B.Tech CS, 2021
Side projects: Personal finance tracker (React + Supabase), Weather app (vanilla JS)
```

**Job Description** (paste this):
```
Senior Frontend Engineer — FinTech Dashboard Platform

We're looking for a Senior Frontend Engineer to build and own our core analytics dashboard.

Required:
- React with TypeScript (strict mode) — 3+ years production
- TanStack Query for server state management
- Performance optimization (React profiler, virtualization, code splitting)
- Testing: Jest + React Testing Library, Cypress for E2E
- GraphQL (Apollo Client)
- CI/CD with GitHub Actions
- Accessibility (WCAG 2.1 AA)

Nice to have:
- Vite or Webpack config experience
- Next.js
- Zustand or Jotai

Role: Senior level. You'll be the frontend tech lead for a 5-person team.
```

---

## Script — Shot by Shot

### INTRO [0:00 – 0:20]
> **Say**: "This is Catalyst — an AI-powered skill assessment agent I built for the roadmap.sh hackathon. It takes your resume and a job description, runs a real conversational technical interview, then maps your exact skill gaps onto official roadmap.sh learning paths with a personalised plan. Let me walk you through a realistic demo."

*Show: the landing page at localhost:3000 — let GSAP animations play*

---

### STEP 1 — ATS SCORING [0:20 – 0:50]
> **Say**: "First, I paste my resume and the job description. Watch what happens after I click 'Initialize Assessment Agent'."

*Action*:
1. Click "Paste Text" tab for resume — paste the resume text above
2. Click "Paste JD" tab — paste the JD text above
3. Click **Initialize Assessment Agent**
4. Wait for ATS preview to appear (~3-5 seconds)

> **Say**: "Before even starting the interview, Catalyst scores the resume against the JD using bigram keyword analysis. I'm at [X]% — it immediately shows me I'm missing TypeScript, TanStack Query, and GraphQL. This is dynamic — it extracted the JD keywords automatically, not from a hardcoded list."

*Show: ATS score card with matched/missing keywords briefly visible*

---

### STEP 2 — CONVERSATIONAL ASSESSMENT [0:50 – 2:00]
> **Say**: "The system already generated all 15 questions in that first API call — so the quiz runs with zero latency. Notice how it tells me exactly what concept each question is testing."

*Action*:
1. Let the assessment page load
2. Point to the **context banner** — "Testing: hooks lifecycle & closure traps — stale closure pitfalls"
3. Answer the first question briefly:
   ```
   useEffect runs after every render by default, but the dependency array controls when it re-runs. An empty array means mount/unmount only. The closure trap happens when you capture stale state — like using count in a setTimeout inside useEffect but not including count in deps.
   ```
4. Press Enter — next question appears instantly
5. For the Medium question, answer:
   ```
   For data fetching I'd use TanStack Query now rather than useEffect + useState. It handles caching, background refetching, and stale-while-revalidate automatically. Raw useEffect for data fetching leads to race conditions and complex cleanup.
   ```
6. For the Hard question, click **"I don't know this well — skip and record as gap"** button
7. Continue for 1 more skill (TypeScript), answer briefly or skip
8. Progress past to evaluation

> **Say**: "Each answer is being collected. When I'm done, everything goes to Groq in a single batch — one API call to evaluate all skills at once and generate the full plan."

---

### STEP 3 — DASHBOARD OVERVIEW [2:00 – 2:30]
> **Say**: "Here's the dashboard. Two scores: my ATS match rate and my AI readiness score — these are separate metrics. One measures keyword overlap, the other measures actual assessed proficiency."

*Action*: 
1. Show the **AI Assessment Summary** + **Self-Calibration** card
2. Scroll down to show **Mentor Debrief** card

> **Say**: "This mentor debrief is unique — Groq writes it directly to me as a senior engineer who just interviewed me, calling out specific things I said and giving me one concrete action this week."

*Highlight the italic quote text in the debrief card*

---

### STEP 4 — CONCEPT MASTERY HEATMAP [2:30 – 3:00]
> **Say**: "Here's the key differentiator — a concept-level mastery map. It's not just 'you need to improve TypeScript' — it shows me exactly which sub-concepts are known, partially understood, or a confirmed gap, based on what I actually said in the interview."

*Action*:
1. Scroll to **Concept-Level Mastery Map** section
2. Point to a few concepts — show green (known), amber (partial), red (gap)
3. Hover over a gap card to show the evidence text
4. "Stale closure pitfalls — confirmed gap"

---

### STEP 5 — LEARNING PLAN [3:00 – 3:40]
> **Say**: "The learning plan is ordered by priority and built around adjacent skills — skills I can realistically learn fastest given what I already know. Each plan card has a concept learning sequence — not just 'learn TypeScript', but step 1: type existing JS functions, step 2: generics for API client, step 3: utility types in React components."

*Action*:
1. Scroll to **Personalised Learning Plan**
2. Open first card — point to **Concept Learning Sequence** numbered steps
3. Point to **Why this matters** — specific JD reference
4. Click a resource link briefly
5. Scroll down to show **Build This** project with role-specific description

> **Say**: "Every project is specific to this senior frontend role, not a generic CRUD app."

---

### STEP 6 — ROADMAP VISUALIZATION [3:40 – 4:00]
> **Say**: "This is roadmap.sh integrated directly into the app — a live React Flow visualization of the official roadmap. Gap topics are highlighted in amber, skills I know are green."

*Action*:
1. Scroll to **Interactive Roadmap**
2. Zoom/pan the graph briefly
3. Click one node — show the resource panel on the right

---

### STEP 7 — BONUS TOOLS [4:00 – 4:20]
> **Say**: "There's also dedicated tools for ATS deep-dive with AI resume optimizer, targeted interview prep questions based on my gaps, and a context-aware AI advisor that knows my full assessment."

*Action*:
1. Click **ATS Detail** button in header → show keyword grid quickly
2. Click Back → **Interview Prep** → Generate Questions → show one expanded question with key_points and why_asked
3. Click Back → **Ask AI** → type "What should I focus on first given my TypeScript is 3/10?" → send → show response

---

### CLOSING [4:20 – 4:30]
> **Say**: "Catalyst uses just 2 API calls per full session — all questions are pre-generated so the quiz is instant. The output is powered by 50+ roadmaps and 6000 topics from the official roadmap.sh ecosystem. Full source is on GitHub, live demo at [YOUR_VERCEL_URL]. Thank you."

*Show: the dashboard one final time*

---

## Recording Tips

- **Resolution**: 1920×1080 or 1280×720
- **Browser**: use incognito mode for a clean UI
- **Zoom**: browser zoom at 90% so more content is visible
- **Speed**: don't rush — let the animations play, pause on important screens for 2-3 seconds
- **No edits needed** if you get it in one take — judges prefer authentic demos
- **Upload to**: YouTube (unlisted) or Loom
- **Link format**: include in submission as `Demo Video: [URL]`

---

## If the API is slow during recording

The Groq API occasionally has high latency. To avoid dead air:
- Have a browser tab open with a completed dashboard (from a previous test run) as backup
- Or: record in segments — landing page first, then skip to already-completed dashboard

---

## Key Talking Points to Emphasise

These map to the judging criteria:

| Judging Criterion | What to Show |
|-------------------|-------------|
| **Core agent quality (25%)** | Concept mastery heatmap — "it identified I know hooks but missed the closure trap" |
| **Output quality (20%)** | Concept sequence in learning plan — specific, ordered, tied to what you said |
| **Working end-to-end (20%)** | Complete flow from resume → assessment → dashboard → chat |
| **Technical implementation (15%)** | Mention: 2 API calls, roadmap.sh knowledge base, React Flow viz |
| **Innovation (10%)** | Mentor debrief, concept heatmap, self-calibration score — "no other submission has these" |
| **UX (5%)** | GSAP animations, dark/light mode, clean sharp design |
