import type { Board, BoardEdge, BoardNode } from "./types";

export function slugify(input: string): string {
  return (
    input
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || `node-${Date.now().toString(36)}`
  );
}

export function newId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}`;
}

export function createEmptyBoard(name = "Untitled board"): Board {
  const now = new Date().toISOString();
  return {
    board_id: newId("board"),
    name,
    revision: 0,
    last_applied_revision: 0,
    nodes: [],
    edges: [],
    updated_at: now,
  };
}

export function createExampleBoard(): Board {
  const now = new Date().toISOString();
  const human: BoardNode = {
    id: "you",
    kind: "human",
    name: "You",
    title: "Account owner",
    status: "active",
    position: { x: 320, y: 40 },
  };
  const cos: BoardNode = {
    id: "chief-of-staff",
    kind: "bot",
    name: "Chief of Staff",
    title: "Coordinator",
    description: "Routes work and applies graph ops.",
    status: "active",
    position: { x: 320, y: 180 },
  };
  const research: BoardNode = {
    id: "research",
    kind: "bot",
    name: "Research",
    title: "Specialist",
    description: "Deep research and briefing.",
    status: "active",
    position: { x: 80, y: 360 },
  };
  const writer: BoardNode = {
    id: "writer",
    kind: "bot",
    name: "Writer",
    title: "Specialist",
    description: "Drafts and edits.",
    status: "active",
    position: { x: 320, y: 360 },
  };
  const ops: BoardNode = {
    id: "ops",
    kind: "bot",
    name: "Ops",
    title: "Specialist",
    description: "Follow-ups and reminders.",
    status: "active",
    position: { x: 560, y: 360 },
  };
  const room: BoardNode = {
    id: "war-room",
    kind: "group",
    name: "War room",
    title: "Group chat",
    status: "active",
    position: { x: 320, y: 520 },
  };

  const edges: BoardEdge[] = [
    {
      id: "e-cos-you",
      from: "chief-of-staff",
      to: "you",
      kind: "reports_to",
    },
    {
      id: "e-research-cos",
      from: "research",
      to: "chief-of-staff",
      kind: "reports_to",
    },
    {
      id: "e-writer-cos",
      from: "writer",
      to: "chief-of-staff",
      kind: "reports_to",
    },
    {
      id: "e-ops-cos",
      from: "ops",
      to: "chief-of-staff",
      kind: "reports_to",
    },
    {
      id: "e-research-room",
      from: "research",
      to: "war-room",
      kind: "member_of",
    },
    {
      id: "e-writer-room",
      from: "writer",
      to: "war-room",
      kind: "member_of",
    },
    {
      id: "e-ops-room",
      from: "ops",
      to: "war-room",
      kind: "member_of",
    },
    {
      id: "e-research-writer",
      from: "research",
      to: "writer",
      kind: "handoff",
      note: "Pass briefings for drafting",
    },
  ];

  return {
    board_id: "example",
    name: "Example team",
    revision: 1,
    last_applied_revision: 0,
    nodes: [human, cos, research, writer, ops, room],
    edges,
    updated_at: now,
  };
}

export function touchBoard(board: Board, patch: Partial<Board> = {}): Board {
  return {
    ...board,
    ...patch,
    updated_at: new Date().toISOString(),
  };
}

export function upsertNode(board: Board, node: BoardNode): Board {
  const exists = board.nodes.some((n) => n.id === node.id);
  const nodes = exists
    ? board.nodes.map((n) => (n.id === node.id ? node : n))
    : [...board.nodes, node];
  return touchBoard({ ...board, nodes, revision: board.revision + 1 });
}

export function removeNode(board: Board, nodeId: string): Board {
  return touchBoard({
    ...board,
    nodes: board.nodes.filter((n) => n.id !== nodeId),
    edges: board.edges.filter((e) => e.from !== nodeId && e.to !== nodeId),
    revision: board.revision + 1,
  });
}

export function upsertEdge(board: Board, edge: BoardEdge): Board {
  const exists = board.edges.some((e) => e.id === edge.id);
  const edges = exists
    ? board.edges.map((e) => (e.id === edge.id ? edge : e))
    : [...board.edges, edge];
  return touchBoard({ ...board, edges, revision: board.revision + 1 });
}

export function removeEdge(board: Board, edgeId: string): Board {
  return touchBoard({
    ...board,
    edges: board.edges.filter((e) => e.id !== edgeId),
    revision: board.revision + 1,
  });
}

export function exportBoardJson(board: Board): string {
  return JSON.stringify(board, null, 2);
}

export function importBoardJson(raw: string): Board {
  const parsed = JSON.parse(raw) as Board;
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.nodes)) {
    throw new Error("Invalid board JSON");
  }
  return {
    board_id: parsed.board_id || newId("board"),
    name: parsed.name || "Imported board",
    revision: Number(parsed.revision) || 0,
    last_applied_revision: Number(parsed.last_applied_revision) || 0,
    nodes: (parsed.nodes ?? []).map((node) => ({
      ...node,
      status: node.status ?? "active",
      position: node.position ?? { x: 0, y: 0 },
    })),
    edges: parsed.edges ?? [],
    updated_at: parsed.updated_at || new Date().toISOString(),
  };
}
