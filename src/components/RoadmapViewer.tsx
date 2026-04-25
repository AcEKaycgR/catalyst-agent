"use client";

import { useEffect, useState, useCallback } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  type Node,
  type Edge,
  type NodeTypes,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { X, ExternalLink, BookOpen } from "lucide-react";

/* ─── Roadmap JSON types ─── */
interface RoadmapNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: { label: string; style?: Record<string, unknown> };
  width?: number;
  height?: number;
  style?: Record<string, unknown>;
  zIndex?: number;
}

interface RoadmapEdge {
  id: string;
  source?: string;
  sourceHandle?: string;
  target: string;
  targetHandle?: string;
  style?: Record<string, unknown>;
}

interface RoadmapJSON {
  nodes: RoadmapNode[];
  edges: RoadmapEdge[];
}

/* ─── Handle helper ─── */
// roadmap.sh uses handles: x=Right, w=Left, y=Bottom, z=Top, with numeric suffix
const HANDLE_IDS = ["x1","x2","x3","w1","w2","w3","y1","y2","z1","z2"];

function NodeHandles() {
  return (
    <>
      {["x1","x2","x3"].map(id => <Handle key={id} type="source" id={id} position={Position.Right} style={{opacity:0,width:4,height:4}} />)}
      {["w1","w2","w3"].map(id => <Handle key={id} type="target" id={id} position={Position.Left} style={{opacity:0,width:4,height:4}} />)}
      {["y1","y2"].map(id => <Handle key={id} type="source" id={id} position={Position.Bottom} style={{opacity:0,width:4,height:4}} />)}
      {["z1","z2"].map(id => <Handle key={id} type="target" id={id} position={Position.Top} style={{opacity:0,width:4,height:4}} />)}
    </>
  );
}

/* ─── Custom Nodes ─── */
function TopicNode({ data }: NodeProps) {
  const d = data as { label: string; status?: string };
  const styles: Record<string, string> = {
    known: "bg-emerald-950 border-2 border-emerald-500 text-emerald-200",
    gap:   "bg-amber-950  border-2 border-amber-400  text-amber-100",
    default: "bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text)]",
  };
  return (
    <div className={`px-3 py-2 text-xs font-semibold cursor-pointer hover:brightness-110 transition-all min-w-[80px] text-center relative ${styles[d.status || "default"]}`}>
      <NodeHandles />
      {d.status === "gap"   && <span className="mr-1 text-amber-400">⚠</span>}
      {d.status === "known" && <span className="mr-1 text-emerald-400">✓</span>}
      {d.label}
    </div>
  );
}

function SubtopicNode({ data }: NodeProps) {
  const d = data as { label: string; status?: string };
  const styles: Record<string, string> = {
    known:   "border border-emerald-700 text-emerald-400 bg-emerald-950/40",
    gap:     "border border-amber-600   text-amber-300   bg-amber-950/40",
    default: "border border-[var(--border)] text-[var(--text-muted)] bg-[var(--bg)]",
  };
  return (
    <div className={`px-2 py-1 text-[10px] cursor-pointer hover:brightness-110 transition-all relative ${styles[d.status || "default"]}`}>
      <NodeHandles />
      {d.label}
    </div>
  );
}

function SectionNode({ data }: NodeProps) {
  const d = data as { style?: React.CSSProperties };
  const s = d.style;
  return (
    <div
      className="border border-[var(--border)]/40 bg-[var(--bg-muted)]/10"
      style={{ width: s?.width, height: s?.height }}
    />
  );
}

const nodeTypes: NodeTypes = {
  topic: TopicNode as never,
  subtopic: SubtopicNode as never,
  section: SectionNode as never,
};

/* ─── Types ─── */
interface Resource { title: string; url: string; type?: string }
interface TopicDetail { label: string; status: string; roadmapId: string; resources?: Resource[] }

interface Props {
  roadmapId: string;
  gapTopics: string[];
  knownTopics: string[];
}

export default function RoadmapViewer({ roadmapId, gapTopics, knownTopics }: Props) {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<TopicDetail | null>(null);
  const [nodeResourceMap, setNodeResourceMap] = useState<Record<string, Resource[]>>({});

  const classifyNode = useCallback(
    (label: string): "known" | "gap" | "default" => {
      const l = label.toLowerCase();
      if (gapTopics.some(g => l.includes(g.toLowerCase()) || g.toLowerCase().includes(l))) return "gap";
      if (knownTopics.some(k => l.includes(k.toLowerCase()) || k.toLowerCase().includes(l))) return "known";
      return "default";
    },
    [gapTopics, knownTopics]
  );

  useEffect(() => {
    setLoading(true);
    setError(false);

    // Fetch roadmap JSON and (optionally) enriched resource data in parallel
    Promise.all([
      fetch(`/data/roadmaps/${roadmapId}.json`).then(r => { if (!r.ok) throw new Error(); return r.json() as Promise<RoadmapJSON>; }),
      fetch(`/api/roadmap-resources?id=${roadmapId}`).then(r => r.ok ? r.json() : {}).catch(() => ({})),
    ])
      .then(([data, resourceData]: [RoadmapJSON, Record<string, Resource[]>]) => {
        setNodeResourceMap(resourceData);

        const visibleTypes = new Set(["topic", "subtopic", "section"]);
        const flowNodes: Node[] = data.nodes
          .filter(n => visibleTypes.has(n.type))
          .map(n => {
            const status = n.type !== "section" ? classifyNode(n.data.label || "") : undefined;
            return {
              id: n.id,
              type: n.type,
              position: n.position,
              data: { ...n.data, status },
              style: n.style as React.CSSProperties,
              zIndex: n.type === "section" ? -1 : (n.zIndex ?? 0),
              selectable: n.type !== "section",
              draggable: false,
            };
          });

        const visibleIds = new Set(flowNodes.map(n => n.id));
        const flowEdges: Edge[] = data.edges
          .filter(e => e.source && e.source !== "null" && e.target !== "null"
                    && visibleIds.has(e.source!) && visibleIds.has(e.target))
          .map(e => ({
            id: e.id,
            source: e.source!,
            sourceHandle: e.sourceHandle,
            target: e.target,
            targetHandle: e.targetHandle,
            type: "smoothstep",
            style: { strokeWidth: 1.5, stroke: "#4b5563" },
          }));

        setNodes(flowNodes);
        setEdges(flowEdges);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [roadmapId, classifyNode]);

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    if (node.type === "section") return;
    const d = node.data as { label: string; status?: string };
    setSelected({
      label: d.label,
      status: d.status || "default",
      roadmapId,
      resources: nodeResourceMap[node.id] || [],
    });
  }, [roadmapId, nodeResourceMap]);

  if (loading) return (
    <div className="h-[500px] flex items-center justify-center border border-[var(--border)] bg-[var(--bg-card)]">
      <p className="text-[var(--text-muted)] text-sm animate-pulse">Loading roadmap...</p>
    </div>
  );

  if (error) return (
    <div className="h-[500px] flex items-center justify-center border border-[var(--border)] bg-[var(--bg-card)]">
      <p className="text-[var(--text-muted)] text-sm">Roadmap visualization not available</p>
    </div>
  );

  return (
    <div className="border border-[var(--border)] bg-[var(--bg)] relative">
      {/* Legend */}
      <div className="flex items-center gap-6 px-4 py-2 border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 border-2 border-emerald-500 bg-emerald-950 inline-block" />
          Known
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 border-2 border-amber-400 bg-amber-950 inline-block animate-pulse" />
          Gap
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 border border-[var(--border)] bg-[var(--bg-card)] inline-block" />
          To Learn
        </span>
        <span className="ml-auto opacity-60">Click any node to see resources</span>
      </div>

      <div className="flex" style={{ height: 540 }}>
        {/* React Flow */}
        <div className={`transition-all duration-300 ${selected ? "w-2/3" : "w-full"}`} style={{ height: 540 }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodeClick={onNodeClick}
            fitView
            fitViewOptions={{ padding: 0.08 }}
            minZoom={0.2}
            maxZoom={2.5}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="var(--border)" gap={24} size={1} />
            <Controls showInteractive={false} className="!bg-[var(--bg-card)] !border-[var(--border)] !shadow-none" />
            <MiniMap
              nodeColor={n => {
                const s = (n.data as { status?: string }).status;
                if (s === "gap") return "#f59e0b";
                if (s === "known") return "#10b981";
                return "#374151";
              }}
              maskColor="rgba(0,0,0,0.3)"
              className="!bg-[var(--bg-card)] !border-[var(--border)] !shadow-none"
            />
          </ReactFlow>
        </div>

        {/* Resource Panel */}
        {selected && (
          <div className="w-1/3 border-l border-[var(--border)] bg-[var(--bg-card)] flex flex-col overflow-hidden" style={{ height: 540 }}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
              <div>
                <p className="text-xs text-[var(--text-muted)] uppercase tracking-widest font-bold mb-0.5">Topic</p>
                <h4 className="font-bold text-[var(--text)] text-sm leading-tight">{selected.label}</h4>
              </div>
              <div className="flex items-center gap-2">
                {selected.status === "gap" && <span className="text-[10px] font-bold text-amber-400 border border-amber-600 px-1.5 py-0.5">GAP</span>}
                {selected.status === "known" && <span className="text-[10px] font-bold text-emerald-400 border border-emerald-600 px-1.5 py-0.5">KNOWN</span>}
                <button onClick={() => setSelected(null)} className="text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {selected.resources && selected.resources.length > 0 ? (
                <div>
                  <p className="section-label flex items-center gap-1.5 mb-3">
                    <BookOpen size={9} /> Resources
                  </p>
                  <div className="space-y-2">
                    {selected.resources.slice(0, 6).map((r, i) => (
                      <a
                        key={i}
                        href={r.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start justify-between gap-2 p-2.5 border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-muted)] hover:text-[var(--accent)] text-xs transition-colors group"
                      >
                        <span className="leading-relaxed line-clamp-2 group-hover:text-[var(--accent)]">{r.title}</span>
                        <ExternalLink size={9} className="shrink-0 mt-0.5" />
                      </a>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-[var(--text-muted)] text-xs text-center py-4">
                  No resources indexed for this topic.
                </div>
              )}

              <a
                href={`https://roadmap.sh/${selected.roadmapId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 w-full py-2.5 border border-[var(--accent)] text-[var(--accent)] text-xs font-bold hover:bg-[var(--accent)] hover:text-white transition-colors"
              >
                View full roadmap.sh <ExternalLink size={10} />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Silence unused import warning
void HANDLE_IDS;
