"use client";

import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Node,
  type OnSelectionChangeParams,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useRef } from "react";
import { newId } from "@/lib/board";
import {
  boardEdgeToFlow,
  boardSyncKey,
  boardToFlow,
  flowToBoard,
  type FlowEdge,
  type FlowNode,
  type GraphNodeData,
} from "@/lib/flow";
import type { Board, BoardNode, EdgeKind, NodeKind } from "@/lib/types";
import { TeamNode } from "./TeamNode";

const nodeTypes = { team: TeamNode };

type Props = {
  board: Board;
  onChange: (board: Board) => void;
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
  connectKind: EdgeKind;
};

export function GraphCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <GraphCanvasInner {...props} />
    </ReactFlowProvider>
  );
}

function GraphCanvasInner({
  board,
  onChange,
  selectedNodeId,
  onSelectNode,
  connectKind,
}: Props) {
  const { getNodes, getEdges, fitView } = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>([]);
  const syncKeyRef = useRef<string>("");
  const boardRef = useRef(board);
  boardRef.current = board;

  // Single inbound sync: board_id + revision from parent (import, inspector,
  // add/delete). Never write back from this effect.
  useEffect(() => {
    const key = boardSyncKey(board);
    if (syncKeyRef.current === key) return;
    const previousBoardId = syncKeyRef.current.split(":")[0];
    syncKeyRef.current = key;
    const next = boardToFlow(board);
    setNodes(next.nodes);
    setEdges(next.edges);
    if (previousBoardId !== board.board_id) {
      requestAnimationFrame(() => {
        fitView({ padding: 0.2, duration: 200 });
      });
    }
  }, [board, fitView, setEdges, setNodes]);

  const commitFlow = useCallback(
    (nextNodes: FlowNode[], nextEdges: FlowEdge[]) => {
      const nextBoard = flowToBoard(
        boardRef.current,
        nextNodes,
        nextEdges,
        connectKind,
      );
      // Skip the inbound effect for our own write to avoid a redundant reset.
      syncKeyRef.current = boardSyncKey(nextBoard);
      onChange(nextBoard);
    },
    [connectKind, onChange],
  );

  const commitCurrentFlow = useCallback(() => {
    commitFlow(
      getNodes() as FlowNode[],
      getEdges() as FlowEdge[],
    );
  }, [commitFlow, getEdges, getNodes]);

  const onNodeDragStop = useCallback(() => {
    commitCurrentFlow();
  }, [commitCurrentFlow]);

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      const id = newId("edge");
      const boardEdge = {
        id,
        from: connection.source,
        to: connection.target,
        kind: connectKind,
      };
      const edge = boardEdgeToFlow(boardEdge);
      const currentNodes = getNodes() as FlowNode[];
      const currentEdges = getEdges() as FlowEdge[];
      const nextEdges = addEdge(edge, currentEdges) as FlowEdge[];
      setEdges(nextEdges);
      commitFlow(currentNodes, nextEdges);
    },
    [commitFlow, connectKind, getEdges, getNodes, setEdges],
  );

  const onNodesDelete = useCallback(
    (deleted: Node[]) => {
      // React Flow store already dropped nodes + connected edges.
      commitFlow(getNodes() as FlowNode[], getEdges() as FlowEdge[]);
      if (selectedNodeId && deleted.some((node) => node.id === selectedNodeId)) {
        onSelectNode(null);
      }
    },
    [commitFlow, getEdges, getNodes, onSelectNode, selectedNodeId],
  );

  const onEdgesDelete = useCallback(() => {
    commitFlow(getNodes() as FlowNode[], getEdges() as FlowEdge[]);
  }, [commitFlow, getEdges, getNodes]);

  const onSelectionChange = useCallback(
    ({ nodes: selected }: OnSelectionChangeParams) => {
      onSelectNode(selected[0]?.id ?? null);
    },
    [onSelectNode],
  );

  return (
    <div className="h-full w-full">
      <ReactFlow
        nodes={nodes.map((node) => ({
          ...node,
          selected: node.id === selectedNodeId,
        }))}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStop={onNodeDragStop}
        onNodesDelete={onNodesDelete}
        onEdgesDelete={onEdgesDelete}
        onSelectionChange={onSelectionChange}
        onPaneClick={() => onSelectNode(null)}
        deleteKeyCode={["Backspace", "Delete"]}
        proOptions={{ hideAttribution: true }}
        colorMode="dark"
        fitView
      >
        <Background gap={20} color="#27272a" />
        <Controls />
        <MiniMap
          nodeColor={(node) => {
            const kind = (node.data as GraphNodeData | undefined)?.kind;
            if (kind === "human") return "#fbbf24";
            if (kind === "group") return "#c084fc";
            return "#38bdf8";
          }}
          maskColor="rgba(0,0,0,0.6)"
        />
      </ReactFlow>
    </div>
  );
}

export function addNodeToBoard(
  board: Board,
  kind: NodeKind,
  position = { x: 200, y: 200 },
): Board {
  const baseName =
    kind === "human" ? "You" : kind === "group" ? "New group" : "New bot";
  const id =
    kind === "human" && !board.nodes.some((n) => n.kind === "human")
      ? "you"
      : newId(kind);
  const node: BoardNode = {
    id,
    kind,
    name: baseName,
    title: kind === "bot" ? "Specialist" : kind === "group" ? "Group chat" : "Owner",
    status: "active",
    position,
  };
  return {
    ...board,
    nodes: [...board.nodes, node],
    revision: board.revision + 1,
    updated_at: new Date().toISOString(),
  };
}
