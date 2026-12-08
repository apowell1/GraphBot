"use client";

import type { ReactNode } from "react";
import type { Board, BoardNode, NodeStatus } from "@/lib/types";
import { NODE_STATUSES } from "@/lib/types";

type Props = {
  board: Board;
  nodeId: string | null;
  onChange: (board: Board) => void;
  onDeleteNode: (nodeId: string) => void;
};

export function Inspector({ board, nodeId, onChange, onDeleteNode }: Props) {
  const node = board.nodes.find((n) => n.id === nodeId) ?? null;

  if (!node) {
    return (
      <aside className="flex h-full w-72 flex-col border-l border-white/10 bg-[#0e0e12] p-4 text-sm text-zinc-400">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
          Inspector
        </h2>
        <p className="mt-4 text-zinc-500">
          Select a node to edit name, role, status, and description.
        </p>
        <div className="mt-6 space-y-2 text-xs text-zinc-500">
          <div>Nodes: {board.nodes.length}</div>
          <div>Edges: {board.edges.length}</div>
          <div>Revision: {board.revision}</div>
          <div>Last applied: {board.last_applied_revision}</div>
        </div>
      </aside>
    );
  }

  const update = (patch: Partial<BoardNode>) => {
    onChange({
      ...board,
      nodes: board.nodes.map((n) => (n.id === node.id ? { ...n, ...patch } : n)),
      revision: board.revision + 1,
      updated_at: new Date().toISOString(),
    });
  };

  return (
    <aside className="flex h-full w-72 flex-col border-l border-white/10 bg-[#0e0e12] p-4">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
        Inspector
      </h2>
      <div className="mt-4 space-y-3">
        <Field label="ID">
          <input
            className="field"
            value={node.id}
            disabled
            title="Stable slug used by Apply ops"
          />
        </Field>
        <Field label="Name">
          <input
            className="field"
            value={node.name}
            onChange={(e) => update({ name: e.target.value })}
          />
        </Field>
        <Field label="Title">
          <input
            className="field"
            value={node.title ?? ""}
            onChange={(e) => update({ title: e.target.value })}
          />
        </Field>
        <Field label="Kind">
          <input className="field" value={node.kind} disabled />
        </Field>
        <Field label="Status">
          <select
            className="field"
            value={node.status}
            onChange={(e) => update({ status: e.target.value as NodeStatus })}
          >
            {NODE_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Description">
          <textarea
            className="field min-h-[88px] resize-y"
            value={node.description ?? ""}
            onChange={(e) => update({ description: e.target.value })}
          />
        </Field>
      </div>
      <button
        type="button"
        onClick={() => onDeleteNode(node.id)}
        className="mt-auto rounded-lg border border-rose-500/40 px-3 py-2 text-sm text-rose-200 hover:bg-rose-500/10"
      >
        Delete node
      </button>
    </aside>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] uppercase tracking-wide text-zinc-500">
        {label}
      </span>
      {children}
    </label>
  );
}
