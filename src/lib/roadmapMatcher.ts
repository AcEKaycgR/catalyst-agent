import fs from "fs";
import path from "path";

interface TopicResource {
  type: string;
  title: string;
  url: string;
}

interface Topic {
  id: string;
  label: string;
  slug: string;
  resources: TopicResource[];
}

interface Roadmap {
  id: string;
  title: string;
  topics: Topic[];
}

interface Project {
  title: string;
  description: string;
  difficulty: string;
  skills: string[];
  roadmapIds: string[];
  body: string;
}

interface KnowledgeBase {
  roadmaps: Record<string, Roadmap>;
}

// Lazy-load the large JSON files at runtime (server-side only)
let _kb: KnowledgeBase | null = null;
let _projects: Project[] | null = null;

function getKB(): KnowledgeBase {
  if (!_kb) {
    const p = path.join(process.cwd(), "src/data/roadmap-knowledge.json");
    _kb = JSON.parse(fs.readFileSync(p, "utf8")) as KnowledgeBase;
  }
  return _kb;
}

function getProjects(): Project[] {
  if (!_projects) {
    const p = path.join(process.cwd(), "src/data/projects-data.json");
    _projects = JSON.parse(fs.readFileSync(p, "utf8")) as Project[];
  }
  return _projects;
}

export function getRoadmapTopics(roadmapId: string): Topic[] {
  return getKB().roadmaps[roadmapId]?.topics || [];
}

export function getRoadmapTitle(roadmapId: string): string {
  return getKB().roadmaps[roadmapId]?.title || roadmapId;
}

export function getAllRoadmapIds(): string[] {
  return Object.keys(getKB().roadmaps);
}

export function getProjectsForRoadmap(
  roadmapId: string,
  skills: string[] = []
): Project[] {
  const projects = getProjects();
  const matching = projects.filter((p) => p.roadmapIds.includes(roadmapId));

  if (skills.length === 0) return matching.slice(0, 3);

  // Score by skill overlap
  const scored = matching.map((p) => {
    const overlap = p.skills.filter((s) =>
      skills.some(
        (sk) =>
          s.toLowerCase().includes(sk.toLowerCase()) ||
          sk.toLowerCase().includes(s.toLowerCase())
      )
    ).length;
    return { ...p, _score: overlap };
  });

  return scored
    .sort((a, b) => b._score - a._score)
    .slice(0, 3)
    .map(({ _score: _, ...rest }) => rest);
}

export function enrichPlanWithTopics(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  plan: any[]
) {
  return plan.map((item) => {
    // Guard against null/undefined items in the plan array
    if (!item || typeof item !== "object") return item;

    const roadmapTopics = getRoadmapTopics(item.roadmap_id);
    const roadmapTitle = getRoadmapTitle(item.roadmap_id);

    // Match plan topics to real roadmap topics
    const matchedTopics = roadmapTopics.filter((t) =>
      (item.topics || []).some(
        (planTopic: string) =>
          t.label.toLowerCase().includes(planTopic.toLowerCase()) ||
          planTopic.toLowerCase().includes(t.label.toLowerCase())
      )
    );

    // Collect real resources from matched topics (prefer article + video)
    const topicResources: { title: string; url: string }[] = [];
    for (const topic of matchedTopics) {
      for (const r of topic.resources || []) {
        if (r.url && (r.type === "article" || r.type === "video")) {
          topicResources.push({ title: r.title, url: r.url });
        }
        if (topicResources.length >= 4) break;
      }
      if (topicResources.length >= 4) break;
    }

    // Merge resources: roadmap link first, then AI-suggested, then real topic resources
    const roadmapLink = {
      title: `${roadmapTitle} Roadmap — roadmap.sh`,
      url: `https://roadmap.sh/${item.roadmap_id}`,
    };
    // Guard: item.resources may be undefined if Groq omitted the field
    const combined = [roadmapLink, ...(item.resources || []), ...topicResources];

    // Deduplicate by URL
    const seenUrls = new Set<string>();
    const deduped = combined.filter((r) => {
      if (!r?.url || seenUrls.has(r.url)) return false;
      seenUrls.add(r.url);
      return true;
    });

    // Get real projects from roadmap.sh as bonus ideas only
    const planTopicNames = item.topics || [];
    const realProjects = getProjectsForRoadmap(item.roadmap_id, planTopicNames);

    // Keep AI (Groq) projects as primary — they're role-specific.
    // Append roadmap.sh projects as additional ideas (labelled differently) if AI has < 2.
    // Guard: item.projects may be undefined if Groq omitted the field
    const aiProjects = Array.isArray(item.projects) && item.projects.length > 0 ? item.projects : [];
    const extraProjects = aiProjects.length < 2
      ? realProjects.slice(0, 2 - aiProjects.length).map(p => ({
          title: p.title,
          description: `${p.description} (from roadmap.sh projects)`,
        }))
      : [];
    const mergedProjects = [...aiProjects, ...extraProjects];

    return {
      ...item,
      resources: deduped.slice(0, 6),
      projects: mergedProjects.slice(0, 2),
      matchedTopicSlugs: matchedTopics.map((t) => t.slug),
    };
  });
}
