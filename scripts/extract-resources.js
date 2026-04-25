#!/usr/bin/env node
// Extracts resources from roadmap.sh content markdown files
// and projects from the projects directory.
// Outputs: src/data/topic-resources.json and src/data/projects-data.json

const fs = require("fs");
const path = require("path");

const ROADMAP_BASE = path.resolve(
  __dirname,
  "../../developer-roadmap-master/src/data/roadmaps"
);
const PROJECTS_BASE = path.resolve(
  __dirname,
  "../../developer-roadmap-master/src/data/projects"
);
const OUT_DIR = path.resolve(__dirname, "../src/data");

// Parse markdown resource links: - [@type@Title](URL)
function parseResources(markdown) {
  const resources = [];
  const lines = markdown.split("\n");
  for (const line of lines) {
    const m = line.match(/^[-*]\s+\[@(\w+)@([^\]]+)\]\(([^)]+)\)/);
    if (m) {
      resources.push({ type: m[1], title: m[2].trim(), url: m[3].trim() });
    }
  }
  return resources;
}

// Parse YAML-style frontmatter (simple key: value)
function parseFrontmatter(content) {
  const match = content.match(/^---\s*\n([\s\S]*?)\n---/);
  if (!match) return {};
  const fm = {};
  const lines = match[1].split("\n");
  let currentKey = null;
  let inArray = false;
  let arrayVal = [];
  for (const line of lines) {
    const kv = line.match(/^(\w[\w-]*):\s*(.*)/);
    if (kv) {
      if (inArray && currentKey) fm[currentKey] = arrayVal;
      currentKey = kv[1];
      inArray = false;
      arrayVal = [];
      const val = kv[2].trim();
      if (val === "" || val === null) {
        inArray = true;
      } else {
        fm[currentKey] = val.replace(/^['"]|['"]$/g, "");
      }
    } else if (inArray) {
      const item = line.match(/^\s+-\s+'?([^']+)'?/);
      if (item) arrayVal.push(item[1].trim());
    }
  }
  if (inArray && currentKey) fm[currentKey] = arrayVal;
  return fm;
}

// Build topic resources map: { topicId: { resources: [], label: "" } }
console.log("Scanning roadmap content files...");
const topicResources = {};
let totalFiles = 0;
let roadmapsScanned = 0;

const roadmapDirs = fs.readdirSync(ROADMAP_BASE).filter((d) =>
  fs.statSync(path.join(ROADMAP_BASE, d)).isDirectory()
);

for (const roadmapId of roadmapDirs) {
  const contentDir = path.join(ROADMAP_BASE, roadmapId, "content");
  if (!fs.existsSync(contentDir)) continue;

  const files = fs.readdirSync(contentDir).filter((f) => f.endsWith(".md"));
  roadmapsScanned++;

  for (const file of files) {
    // filename format: topicLabel@topicId.md  (may have sub: topic@id@subId.md)
    const noExt = file.replace(".md", "");
    const parts = noExt.split("@");
    const topicId = parts[parts.length - 1]; // last segment is the ID
    const label = parts[0].replace(/-/g, " ");

    const content = fs.readFileSync(path.join(contentDir, file), "utf8");
    const resources = parseResources(content);

    if (resources.length > 0) {
      if (!topicResources[topicId]) {
        topicResources[topicId] = { label, resources: [] };
      }
      // Deduplicate
      const existing = new Set(topicResources[topicId].resources.map((r) => r.url));
      for (const r of resources) {
        if (!existing.has(r.url)) {
          topicResources[topicId].resources.push(r);
          existing.add(r.url);
        }
      }
    }
    totalFiles++;
  }
}

console.log(`Scanned ${roadmapsScanned} roadmaps, ${totalFiles} content files`);
console.log(
  `Topics with resources: ${Object.keys(topicResources).length}`
);

// Build projects data
console.log("Scanning projects...");
const projectsData = [];

if (fs.existsSync(PROJECTS_BASE)) {
  const projectFiles = fs.readdirSync(PROJECTS_BASE).filter((f) => f.endsWith(".md"));
  for (const file of projectFiles) {
    const content = fs.readFileSync(path.join(PROJECTS_BASE, file), "utf8");
    const fm = parseFrontmatter(content);
    // Extract body (after frontmatter)
    const body = content.replace(/^---[\s\S]*?---\n/, "").trim();
    if (fm.title) {
      projectsData.push({
        title: fm.title,
        description: fm.description || "",
        difficulty: fm.difficulty || "beginner",
        skills: Array.isArray(fm.skills) ? fm.skills : [],
        roadmapIds: Array.isArray(fm.roadmapIds) ? fm.roadmapIds : [],
        body: body.substring(0, 500),
      });
    }
  }
}

console.log(`Extracted ${projectsData.length} projects`);

// Write outputs
fs.writeFileSync(
  path.join(OUT_DIR, "topic-resources.json"),
  JSON.stringify(topicResources, null, 2)
);
console.log(`Written: src/data/topic-resources.json`);

fs.writeFileSync(
  path.join(OUT_DIR, "projects-data.json"),
  JSON.stringify(projectsData, null, 2)
);
console.log(`Written: src/data/projects-data.json`);

// Also update roadmap-knowledge.json to inject resources into topics
console.log("Enriching roadmap-knowledge.json with resources...");
const kb = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "roadmap-knowledge.json"), "utf8"));
let enriched = 0;
for (const roadmapId of Object.keys(kb.roadmaps)) {
  for (const topic of kb.roadmaps[roadmapId].topics || []) {
    if (topicResources[topic.id]) {
      topic.resources = topicResources[topic.id].resources.slice(0, 5);
      enriched++;
    }
  }
}
console.log(`Enriched ${enriched} topics with resources`);

fs.writeFileSync(
  path.join(OUT_DIR, "roadmap-knowledge.json"),
  JSON.stringify(kb, null, 2)
);
console.log("Updated: roadmap-knowledge.json");
console.log("Done!");
