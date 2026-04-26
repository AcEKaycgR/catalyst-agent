# PDF Export — How It Works

The PDF export is generated **client-side** by clicking the "Export PDF" button on the dashboard page (`/dashboard`).

## Technical Details

- **Library**: `html2canvas` + `jsPDF`
- **Method**: `html2canvas` captures the full `#dashboard-export` div at `scrollHeight` (not just the visible viewport)
- **Format**: A4 portrait, multi-page — the canvas is sliced into A4-height segments across as many pages as needed
- **Scale**: 1.5x for readable resolution

## What Appears in the PDF

The exported PDF is a snapshot of the full dashboard, which includes:

1. **Header** — Role level badge, ATS score, AI Readiness score
2. **AI Assessment Summary** — Groq's overall narrative about the candidate
3. **Self-Calibration Note** — How accurately the candidate knows their level
4. **Mentor Debrief** — Specific feedback referencing individual answers
5. **Concept Mastery Heatmap** — Color-coded grid (known=green, partial=amber, gap=red)
6. **Skill Proficiency Chart** — Bar chart, 0–10 per skill
7. **Learning Plan Cards** — One card per skill: concept sequence, prerequisites, projects, resources, time estimate
8. **Adjacent Skills** — Skills learnable next given the candidate's background

## Why Not Include PDFs in This Folder

PDF files are binary and large (typically 2–4 MB per export). They would bloat the repository and go stale as the dashboard UI evolves.

## How to Generate a Sample PDF

1. Clone the repo and run `npm run dev`
2. Use one of the sample resume+JD pairs from `samples/resumes/` and `samples/job-descriptions/`
3. Complete the full assessment flow (Landing → Assessment → Dashboard)
4. Click the **"Export PDF"** button on the top-right of the dashboard

The JSON files in this folder show the structured data that drives the dashboard — and therefore what content appears in the exported PDF.
