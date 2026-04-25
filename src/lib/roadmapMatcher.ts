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
  plan: {
    skill: string;
    roadmap_id: string;
    topics: string[];
    resources: { title: string; url: string }[];
    projects: { title: string; description: string }[];
  }[]
) {
  return plan.map((item) => {
    const roadmapTopics = getRoadmapTopics(item.roadmap_id);
    const roadmapTitle = getRoadmapTitle(item.roadmap_id);

    // Match plan topics to real roadmap topics
    const matchedTopics = roadmapTopics.filter((t) =>
      item.topics.some(
        (planTopic) =>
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
    const combined = [roadmapLink, ...item.resources, ...topicResources];

    // Deduplicate by URL
    const seenUrls = new Set<string>();
    const deduped = combined.filter((r) => {
      if (seenUrls.has(r.url)) return false;
      seenUrls.add(r.url);
      return true;
    });

    // Get real projects from roadmap.sh for this roadmap
    const planTopicNames = item.topics;
    const realProjects = getProjectsForRoadmap(item.roadmap_id, planTopicNames);

    // Merge projects: use AI-suggested if no real ones available
    const mergedProjects =
      realProjects.length > 0
        ? realProjects.map((p) => ({ title: p.title, description: p.description }))
        : item.projects;

    return {
      ...item,
      resources: deduped.slice(0, 6),
      projects: mergedProjects.slice(0, 2),
      matchedTopicSlugs: matchedTopics.map((t) => t.slug),
    };
  });
}
