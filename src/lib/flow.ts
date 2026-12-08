import type { CSSProperties } from "react";
import type { Edge, Node } from "@xyflow/react";
import type { Board, BoardEdge, BoardNode, EdgeKind, NodeKind } from "./types";

export type GraphNodeData = {
  boardNode: BoardNode;
  label: string;
  kind: NodeKind;
  status: string;
  title?: string;
  [key: string]: unknown;
};

export type GraphEdgeData = {
  boardEdge: BoardEdge;
  kind: EdgeKind;
  [key: string]: unknown;
};

export type FlowNode = Node<GraphNodeData>;
export type FlowEdge = Edge<GraphEdgeData>;

export function boardToFlow(board: Board): {
  nodes: FlowNode[];
  edges: FlowEdge[];
} {
  const nodes: FlowNode[] = board.nodes.map((node) => boardNodeToFlow(node));
  const edges: FlowEdge[] = board.edges.map((edge) => boardEdgeToFlow(edge));
  return { nodes, edges };
}

export function boardNodeToFlow(node: BoardNode): FlowNode {
  return {
    id: node.id,
    type: "team",
    position: node.position,
    data: {
      boardNode: node,
      label: node.name,
      kind: node.kind,
      status: node.status,
      title: node.title,
    },
  };
}

export function boardEdgeToFlow(edge: BoardEdge): FlowEdge {
  return {
    id: edge.id,
    source: edge.from,
    target: edge.to,
    type: "smoothstep",
    animated: edge.kind === "handoff",
    label: edge.kind.replace("_", " "),
    data: {
      boardEdge: edge,
      kind: edge.kind,
    },
    style: edgeStyle(edge.kind),
    labelStyle: { fill: "#a1a1aa", fontSize: 10 },
  };
}

export function edgeStyle(kind: EdgeKind): CSSProperties {
  switch (kind) {
    case "reports_to":
      return { stroke: "#60a5fa", strokeWidth: 2 };
    case "member_of":
      return { stroke: "#a78bfa", strokeWidth: 2, strokeDasharray: "4 4" };
    case "handoff":
      return { stroke: "#34d399", strokeWidth: 2 };
  }
}

export function kindAccent(kind: NodeKind): string {
  switch (kind) {
    case "human":
      return "#fbbf24";
    case "bot":
      return "#38bdf8";
    case "group":
      return "#c084fc";
  }
}

/** Inbound canvas sync key — identity + content revision (not name-only touches). */
export function boardSyncKey(board: Board): string {
  return `${board.board_id}:${board.revision}`;
}

export function flowToBoard(
  board: Board,
  nextNodes: FlowNode[],
  nextEdges: FlowEdge[],
  fallbackKind: EdgeKind,
): Board {
  const nodesOut: BoardNode[] = nextNodes.map((node) => ({
    ...(node.data?.boardNode ?? {
      id: node.id,
      kind: "bot" as const,
      name: String(node.data?.label ?? node.id),
      status: "active" as const,
      position: node.position,
    }),
    id: node.id,
    position: node.position,
  }));

  const edgesOut: BoardEdge[] = nextEdges.map((edge) => {
    const kind = edge.data?.kind ?? edge.data?.boardEdge?.kind ?? fallbackKind;
    return {
      ...(edge.data?.boardEdge ?? {
        id: edge.id,
        from: edge.source,
        to: edge.target,
        kind,
      }),
      id: edge.id,
      from: edge.source,
      to: edge.target,
      kind,
    };
  });

  const updated_at = new Date().toISOString();
  return {
    ...board,
    nodes: nodesOut,
    edges: edgesOut,
    revision: board.revision + 1,
    updated_at,
  };
}
