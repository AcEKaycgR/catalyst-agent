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

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const skillsParam = searchParams.get("skills") || "";
  const skills = skillsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  if (skills.length === 0) {
    return NextResponse.json({ jobs: [] });
  }

  try {
    const fetchPromises = skills.map((skill) =>
      fetch(
        `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(skill)}&limit=5`,
        { next: { revalidate: 3600 } }
      )
        .then((r) => r.json())
        .then((d) => (d.jobs || []) as RemotiveJob[])
        .catch(() => [] as RemotiveJob[])
    );

    const results = await Promise.all(fetchPromises);
    const allJobs = results.flat();

    const seen = new Set<number>();
    const unique = allJobs.filter((j) => {
      if (seen.has(j.id)) return false;
      seen.add(j.id);
      return true;
    });

    const scored = unique.map((job) => {
      const tagOverlap = skills.filter((s) =>
        job.tags?.some((t) => t.toLowerCase().includes(s.toLowerCase()) || s.toLowerCase().includes(t.toLowerCase()))
      ).length;
      return { ...job, relevance: tagOverlap };
    });

    const top10 = scored
      .sort((a, b) => b.relevance - a.relevance)
      .slice(0, 10)
      .map(({ relevance: _r, description: _d, ...job }) => job);

    return NextResponse.json({ jobs: top10 });
  } catch {
    return NextResponse.json({ jobs: [] });
  }
}
