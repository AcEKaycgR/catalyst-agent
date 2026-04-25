import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

interface Resource { title: string; url: string; type?: string }
interface TopicEntry { resources: Resource[] }

let _cache: Record<string, Record<string, TopicEntry>> | null = null;

function getTopicResources(): Record<string, Record<string, TopicEntry>> {
  if (_cache) return _cache;
  // roadmap-knowledge.json: { roadmaps: { [id]: { topics: [{ id, resources }] } } }
  const kbPath = path.join(process.cwd(), "src/data/roadmap-knowledge.json");
  const kb = JSON.parse(fs.readFileSync(kbPath, "utf8")) as {
    roadmaps: Record<string, { topics: { id: string; resources?: Resource[] }[] }>;
  };

  // Build node-id → resources map grouped by roadmapId
  const result: Record<string, Record<string, TopicEntry>> = {};
  for (const [roadmapId, roadmap] of Object.entries(kb.roadmaps)) {
    result[roadmapId] = {};
    for (const topic of roadmap.topics || []) {
      if (topic.resources && topic.resources.length > 0) {
        result[roadmapId][topic.id] = { resources: topic.resources };
      }
    }
  }
  _cache = result;
  return _cache;
}

// GET /api/roadmap-resources?id=react
// Returns: { [nodeId]: Resource[] }
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") || "";
    if (!id) return NextResponse.json({});

    const all = getTopicResources();
    const roadmapData = all[id] || {};

    // Return flat map of nodeId → resources array
    const result: Record<string, Resource[]> = {};
    for (const [nodeId, entry] of Object.entries(roadmapData)) {
      result[nodeId] = entry.resources.slice(0, 5);
    }

    return NextResponse.json(result);
  } catch (e) {
    console.error("[roadmap-resources]", e);
    return NextResponse.json({});
  }
}
