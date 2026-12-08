import {
  MAX_OPS_PER_APPLY,
  type ApplyOp,
  type ApplyPayload,
  type Board,
  type BoardEdge,
  type BoardNode,
} from "./types";

function nodeKey(node: BoardNode): string {
  return JSON.stringify({
    id: node.id,
    kind: node.kind,
    name: node.name,
    title: node.title ?? "",
    description: node.description ?? "",
    status: node.status,
  });
}

function edgeKey(edge: BoardEdge): string {
  return JSON.stringify({
    id: edge.id,
    from: edge.from,
    to: edge.to,
    kind: edge.kind,
    note: edge.note ?? "",
  });
}

function membersOf(board: Board, groupId: string): string[] {
  return board.edges
    .filter((edge) => edge.kind === "member_of" && edge.to === groupId)
    .map((edge) => edge.from)
    .sort();
}

export type DiffOptions = {
  confirmDestructive?: boolean;
  includeRoutines?: boolean;
};

/**
 * Diff current board against a baseline (usually last-applied snapshot).
 * Emits an ordered ops[] suitable for the Apply webhook payload.
 */
export function diffBoards(
  current: Board,
  baseline: Board | null,
  options: DiffOptions = {},
): ApplyOp[] {
  const confirm = options.confirmDestructive === true;
  const includeRoutines = options.includeRoutines !== false;
  const ops: ApplyOp[] = [];

  const baselineNodes = new Map(
    (baseline?.nodes ?? []).map((node) => [node.id, node]),
  );
  const baselineEdges = new Map(
    (baseline?.edges ?? []).map((edge) => [edge.id, edge]),
  );
  const currentNodeIds = new Set(current.nodes.map((node) => node.id));

  // Humans first (org root), then bots, then groups.
  const orderedNodes = [...current.nodes].sort((a, b) => {
    const rank = { human: 0, bot: 1, group: 2 } as const;
    return rank[a.kind] - rank[b.kind] || a.name.localeCompare(b.name);
  });

  for (const node of orderedNodes) {
    const prev = baselineNodes.get(node.id);
    if (prev && nodeKey(prev) === nodeKey(node)) continue;

    if (node.kind === "bot") {
      ops.push({
        op: "upsert_bot",
        id: node.id,
        name: node.name,
        description: node.description,
        title: node.title,
        status: node.status,
      });
      if (includeRoutines && (!prev || prev.name !== node.name)) {
        // Optional routine stub so Apply bot can wire webhook target later.
        ops.push({
          op: "upsert_routine",
          bot_id: node.id,
          name: "Apply Graph",
          trigger: "webhook",
          prompt: undefined,
        });
      }
    } else if (node.kind === "group") {
      ops.push({
        op: "upsert_group",
        id: node.id,
        name: node.name,
        member_ids: membersOf(current, node.id),
        status: node.status,
      });
    } else {
      ops.push({
        op: "upsert_human",
        id: node.id,
        name: node.name,
        title: node.title,
      });
    }
  }

  // Groups whose membership changed but metadata did not.
  for (const node of current.nodes.filter((n) => n.kind === "group")) {
    const prev = baselineNodes.get(node.id);
    if (!prev || nodeKey(prev) !== nodeKey(node)) continue;
    const nextMembers = membersOf(current, node.id);
    const prevMembers = membersOf(baseline!, node.id);
    if (JSON.stringify(nextMembers) !== JSON.stringify(prevMembers)) {
      ops.push({
        op: "upsert_group",
        id: node.id,
        name: node.name,
        member_ids: nextMembers,
        status: node.status,
      });
    }
  }

  const orderedEdges = [...current.edges].sort((a, b) =>
    a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id),
  );

  for (const edge of orderedEdges) {
    const prev = baselineEdges.get(edge.id);
    if (prev && edgeKey(prev) === edgeKey(edge)) continue;

    if (edge.kind === "handoff") {
      ops.push({
        op: "set_handoff",
        from: edge.from,
        to: edge.to,
        note: edge.note,
      });
    } else if (edge.kind === "reports_to") {
      ops.push({
        op: "set_reports_to",
        from: edge.from,
        to: edge.to,
      });
    }
    // member_of is folded into upsert_group.member_ids
  }

  // Destructive: bots present in baseline but removed or marked hidden.
  for (const prev of baseline?.nodes ?? []) {
    if (prev.kind !== "bot") continue;
    const next = current.nodes.find((n) => n.id === prev.id);
    const removed = !currentNodeIds.has(prev.id);
    const newlyHidden = next?.status === "hidden" && prev.status !== "hidden";
    if ((removed || newlyHidden) && confirm) {
      ops.push({
        op: "hide_bot",
        id: prev.id,
        confirm: true,
      });
    }
  }

  for (const prev of baseline?.edges ?? []) {
    if (current.edges.some((edge) => edge.id === prev.id)) continue;
    if (prev.kind === "member_of") continue; // handled via group membership
    if (confirm) {
      ops.push({
        op: "delete_edge",
        id: prev.id,
        confirm: true,
      });
    }
  }

  return ops;
}

export function buildApplyPayload(
  current: Board,
  baseline: Board | null,
  options: DiffOptions & { force?: boolean } = {},
): { payload: ApplyPayload | null; ops: ApplyOp[]; error?: string } {
  const ops = diffBoards(current, baseline, options);

  if (ops.length === 0) {
    return { payload: null, ops, error: "No changes to apply." };
  }

  if (ops.length > MAX_OPS_PER_APPLY) {
    return {
      payload: null,
      ops,
      error: `Too many ops (${ops.length}). Cap is ${MAX_OPS_PER_APPLY}. Split the apply or remove unused nodes.`,
    };
  }

  const destructiveWithoutConfirm = ops.some(
    (op) =>
      (op.op === "hide_bot" || op.op === "delete_edge") &&
      !("confirm" in op && op.confirm === true),
  );
  if (destructiveWithoutConfirm) {
    return {
      payload: null,
      ops,
      error: "Destructive ops require confirm:true from the UI checkbox.",
    };
  }

  const nextRevision = Math.max(current.revision, current.last_applied_revision) + 1;

  return {
    ops,
    payload: {
      schema_version: 1,
      board_id: current.board_id,
      revision: nextRevision,
      force: options.force,
      ops,
    },
  };
}

export function summarizeOps(ops: ApplyOp[]): {
  creates: number;
  updates: number;
  hides: number;
  edges: number;
  labels: string[];
} {
  let creates = 0;
  let updates = 0;
  let hides = 0;
  let edges = 0;
  const labels: string[] = [];

  for (const op of ops) {
    switch (op.op) {
      case "upsert_bot":
      case "upsert_group":
      case "upsert_human":
      case "upsert_routine":
        updates += 1;
        labels.push(`${op.op}: ${"id" in op ? op.id : op.bot_id}`);
        break;
      case "hide_bot":
        hides += 1;
        labels.push(`hide_bot: ${op.id}`);
        break;
      case "set_handoff":
      case "set_reports_to":
      case "delete_edge":
        edges += 1;
        labels.push(
          op.op === "delete_edge"
            ? `delete_edge: ${op.id}`
            : `${op.op}: ${op.from} → ${op.to}`,
        );
        break;
    }
  }

  // Heuristic: treat first-seen upserts as creates in the UI copy.
  creates = ops.filter((op) =>
    op.op === "upsert_bot" || op.op === "upsert_group" || op.op === "upsert_human",
  ).length;

  return { creates, updates, hides, edges, labels };
}
