# Sample Inputs & Outputs

This folder contains 5 resume+JD pairs and their corresponding API outputs, demonstrating Catalyst across different seniority levels and role transitions.

---

## Test Cases

| # | Resume | Job Description | Role Level | ATS Score |
|---|--------|----------------|------------|-----------|
| 1 | `resumes/01-cs-student-intern.txt` | `job-descriptions/01-software-dev-intern.txt` | intern | 58% |
| 2 | `resumes/02-backend-nodejs-3yr.txt` | `job-descriptions/02-fullstack-fintech-mid.txt` | mid | 68% |
| 3 | `resumes/03-senior-frontend-6yr.txt` | `job-descriptions/03-staff-frontend-engineer.txt` | lead | 88% |
| 4 | `resumes/04-fresh-grad-junior.txt` | `job-descriptions/04-junior-frontend-dev.txt` | junior | 68% |
| 5 | `resumes/05-data-scientist-4yr.txt` | `job-descriptions/05-ml-engineer.txt` | mid | 58% |

---

## Output Files

| File | What it shows |
|------|---------------|
| `outputs/01-intern-extract-skills.json` | `/api/extract-skills` response for Case 1 — CS intern |
| `outputs/02-backend-extract-skills.json` | `/api/extract-skills` response for Case 2 — Backend → Fullstack |
| `outputs/03-senior-extract-skills.json` | `/api/extract-skills` response for Case 3 — Senior → Staff FE |
| `outputs/04-freshgrad-extract-skills.json` | `/api/extract-skills` response for Case 4 — Fresh grad → Junior FE |
| `outputs/05-datascientist-extract-skills.json` | `/api/extract-skills` response for Case 5 — Data Scientist → ML Engineer |
| `outputs/06-senior-evaluate-answers.json` | **Full** `/api/evaluate-answers` response for Case 3 — includes concept mastery heatmap, mentor debrief, calibration note, and complete learning plan with concept sequences |
| `outputs/NOTE-pdf-export.md` | Explanation of PDF export (client-side, not included as binary) |

---

## What's in an `extract-skills` Response

```json
{
  "role_level": "mid",
  "candidate_skills": [...],
  "required_skills": [...],
  "missing_skills": [...],
  "adjacent_skills": [...],
  "ats_score": 68,
  "ats_matched": [...],
  "ats_missing": [...],
  "ats_feedback": "...",
  "concept_map": {
    "SkillName": ["sub-concept 1", "sub-concept 2", ...]
  },
  "assessment_questions": {
    "SkillName": [
      { "question": "...", "difficulty": "Easy", "concept": "...", "cognitive_skill": "..." }
    ]
  },
  "recommended_roadmaps": [...]
}
```

## What's in an `evaluate-answers` Response

```json
{
  "overall_readiness": 76,
  "overall_summary": "...",
  "calibration_note": "...",
  "mentor_debrief": "...",
  "evaluations": [
    {
      "skill": "React",
      "score": 9,
      "proficiency_level": "Expert",
      "strengths": [...],
      "gaps": [...],
      "concept_mastery": [
        { "concept": "...", "mastery": "known|partial|gap|not_assessed", "evidence": "..." }
      ]
    }
  ],
  "learning_plan": [
    {
      "skill": "...",
      "priority": "Critical|High|Medium",
      "adjacent_to": "...",
      "why_this_matters": "...",
      "time_estimate": "...",
      "quick_wins": [...],
      "concept_sequence": [
        { "concept": "...", "action": "...", "why": "..." }
      ],
      "prerequisites": [...],
      "projects": [...],
      "resources": [...]
    }
  ]
}
```

---

## How to Run These Samples

```bash
# 1. Clone and start the dev server
git clone https://github.com/YOUR_USERNAME/catalyst-agent
cd catalyst-agent
npm install
npm run dev

# 2. Open http://localhost:3000
# 3. Paste the content of any resume file into the Resume field
# 4. Paste the content of any JD file into the Job Description field
# 5. Click "Initialize Agent" and complete the assessment
```

The full dashboard, PDF export, and all 5 post-assessment tools will be available after completing the 15-question assessment.
