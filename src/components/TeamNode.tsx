"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { kindAccent, type GraphNodeData } from "@/lib/flow";

export type TeamFlowNode = Node<GraphNodeData, "team">;

export function TeamNode({ data, selected }: NodeProps<TeamFlowNode>) {
  const accent = kindAccent(data.kind);
  const initial =
    data.kind === "human"
      ? "◉"
      : data.kind === "group"
        ? "▣"
        : data.label.trim().slice(0, 1).toUpperCase();

  return (
    <div
      className={`min-w-[168px] rounded-xl border bg-[#141418] px-3 py-2.5 shadow-lg transition ${
        selected ? "border-white/40 ring-2 ring-white/20" : "border-white/10"
      }`}
      style={{ boxShadow: `0 0 0 1px ${accent}33` }}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-0 !bg-zinc-400"
      />
      <div className="flex items-center gap-2.5">
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-black"
          style={{ background: accent }}
        >
          {initial}
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-zinc-50">
            {data.label}
          </div>
          <div className="truncate text-[11px] text-zinc-400">
            {data.title ?? data.kind}
          </div>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-zinc-400">
          {data.kind}
        </span>
        <span className="text-[10px] text-zinc-500">{data.status}</span>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-0 !bg-zinc-400"
      />
    </div>
  );
}
