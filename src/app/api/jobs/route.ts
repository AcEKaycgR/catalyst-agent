import { NextResponse } from "next/server";

interface RemotiveJob {
  id: number;
  url: string;
  title: string;
  company_name: string;
  company_logo_url: string;
  category: string;
  tags: string[];
  job_type: string;
  publication_date: string;
  candidate_required_location: string;
  salary: string;
  description: string;
}

/**
 * Infer the most relevant Remotive category slugs from skills + role text.
 * Falls back to "software-dev" if nothing specific matches.
 * Returns up to 2 categories to search across.
 */
function inferCategories(skills: string[], role: string): string[] {
  const text = [...skills, role].join(" ").toLowerCase();
  const cats: string[] = [];

  // DevOps / infrastructure
  if (/docker|kubernetes|k8s|terraform|ansible|jenkins|ci\/cd|helm|sre|infrastructure|devops|cloud native|observabilit|prometheus|grafana/.test(text)) {
    cats.push("devops-sysadmin");
  }

  // Data / ML / AI
  if (/machine learning|deep learning|tensorflow|pytorch|pandas|numpy|spark|hadoop|bigquery|airflow|dbt|data engineer|data scientist|data analyst|mlops|llm|nlp|computer vision|ai engineer/.test(text)) {
    cats.push("data");
  }

  // Design / UX
  if (/figma|sketch|ux|ui design|user experience|user interface|prototyp|wireframe|product design/.test(text)) {
    cats.push("design");
  }

  // QA / Testing
  if (/selenium|cypress|playwright|jest|testing|qa engineer|quality assurance|test automation/.test(text)) {
    cats.push("qa");
  }

  // Software development (frontend / backend / fullstack / mobile / general coding)
  if (
    cats.length === 0 ||
    /react|angular|vue|next\.?js|node|typescript|javascript|python|java|golang|go lang|rust|php|ruby|swift|kotlin|flutter|android|ios|mobile|frontend|backend|fullstack|full.?stack|api|graphql|rest|microservice|web dev|software engineer|software developer/.test(text)
  ) {
    cats.push("software-dev");
  }

  // Return at most 2 most-specific categories (avoid too many API calls)
  return cats.filter((c, i, arr) => arr.indexOf(c) === i).slice(0, 2);
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const skillsParam = searchParams.get("skills") || "";
  const roleParam   = searchParams.get("role")   || "";
  const levelParam  = searchParams.get("level")  || "";

  const skills = skillsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 5);

  if (skills.length === 0 && !roleParam) {
    return NextResponse.json({ jobs: [] });
  }

  const categories = inferCategories(skills, roleParam);

  // Search terms: role title first (highest signal), then individual skills, then combined top-2
  const searchTerms: string[] = [];
  if (roleParam) searchTerms.push(roleParam);
  searchTerms.push(...skills.slice(0, 3));
  if (skills.length >= 2) searchTerms.push(`${skills[0]} ${skills[1]}`);
  const uniqueTerms = searchTerms.filter((t, i, arr) => arr.indexOf(t) === i);

  try {
    // Cross product: each search term × each inferred category
    const fetchPromises = categories.flatMap((cat) =>
      uniqueTerms.map((term) =>
        fetch(
          `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(term)}&category=${cat}&limit=5`,
          { cache: "no-store" }
        )
          .then((r) => r.json())
          .then((d) => (d.jobs || []) as RemotiveJob[])
          .catch(() => [] as RemotiveJob[])
      )
    );

    const results = await Promise.all(fetchPromises);
    const allJobs = results.flat();

    // Deduplicate by ID
    const seen = new Set<number>();
    const unique = allJobs.filter((j) => {
      if (seen.has(j.id)) return false;
      seen.add(j.id);
      return true;
    });

    // Score each job by relevance to the candidate's required skills + role + level
    const scored = unique.map((job) => {
      const titleLower = (job.title || "").toLowerCase();
      const tagsLower  = (job.tags  || []).map((t) => t.toLowerCase());

      const tagOverlap = skills.filter((s) =>
        tagsLower.some((t) => t.includes(s.toLowerCase()) || s.toLowerCase().includes(t))
      ).length;

      const titleSkillMatch = skills.filter((s) =>
        titleLower.includes(s.toLowerCase())
      ).length;

      const levelBonus =
        levelParam &&
        (titleLower.includes(levelParam) ||
          (levelParam === "senior" && (titleLower.includes("sr") || titleLower.includes("staff"))) ||
          (levelParam === "junior" && (titleLower.includes("jr") || titleLower.includes("junior"))) ||
          (levelParam === "lead"   && (titleLower.includes("lead") || titleLower.includes("principal"))))
          ? 2 : 0;

      return { ...job, relevance: tagOverlap * 2 + titleSkillMatch + levelBonus };
    });

    const top12 = scored
      .sort((a, b) => b.relevance - a.relevance)
      .slice(0, 12)
      .map(({ relevance: _r, description: _d, ...job }) => job);

    return NextResponse.json({ jobs: top12 });
  } catch {
    return NextResponse.json({ jobs: [] });
  }
}
