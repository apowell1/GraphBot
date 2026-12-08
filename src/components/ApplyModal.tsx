"use client";

import type { ApplyOp, ApplyPayload } from "@/lib/types";
import { MAX_OPS_PER_APPLY } from "@/lib/types";

type Props = {
  open: boolean;
  ops: ApplyOp[];
  payload: ApplyPayload | null;
  error?: string;
  confirmDestructive: boolean;
  onConfirmDestructiveChange: (value: boolean) => void;
  applying: boolean;
  resultMessage?: string | null;
  onCancel: () => void;
  onApply: () => void;
};

export function ApplyModal({
  open,
  ops,
  payload,
  error,
  confirmDestructive,
  onConfirmDestructiveChange,
  applying,
  resultMessage,
  onCancel,
  onApply,
}: Props) {
  if (!open) return null;

  const hasDestructive = ops.some(
    (op) => op.op === "hide_bot" || op.op === "delete_edge",
  );
  const overCap = ops.length > MAX_OPS_PER_APPLY;
  const canApply =
    Boolean(payload) &&
    !error &&
    !overCap &&
    (!hasDestructive || confirmDestructive) &&
    !applying;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#121216] shadow-2xl">
        <div className="border-b border-white/10 px-5 py-4">
          <h2 className="text-lg font-semibold text-zinc-50">Apply graph</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Diff → ordered ops → webhook. Acceptance means the routine started,
            not that every tool call finished.
          </p>
        </div>

        <div className="max-h-[50vh] space-y-3 overflow-y-auto px-5 py-4">
          {error ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
              {error}
            </div>
          ) : null}

          <div className="text-sm text-zinc-300">
            <span className="text-zinc-500">Ops:</span> {ops.length} /{" "}
            {MAX_OPS_PER_APPLY}
            {payload ? (
              <>
                {" "}
                · <span className="text-zinc-500">revision</span>{" "}
                {payload.revision}
              </>
            ) : null}
          </div>

          <ul className="space-y-1.5 rounded-xl border border-white/10 bg-black/30 p-3 font-mono text-xs text-zinc-300">
            {ops.length === 0 ? (
              <li className="text-zinc-500">No ops</li>
            ) : (
              ops.map((op, index) => (
                <li key={`${op.op}-${index}`} className="truncate">
                  {index + 1}. {formatOp(op)}
                </li>
              ))
            )}
          </ul>

          {hasDestructive ? (
            <label className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
              <input
                type="checkbox"
                className="mt-1"
                checked={confirmDestructive}
                onChange={(e) => onConfirmDestructiveChange(e.target.checked)}
              />
              <span>
                I confirm destructive ops (`hide_bot` / `delete_edge`). This sets{" "}
                <code className="text-rose-50">confirm:true</code> in the
                payload.
              </span>
            </label>
          ) : null}

          {resultMessage ? (
            <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-zinc-200">
              {resultMessage}
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-white/10 px-5 py-4">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg px-3 py-2 text-sm text-zinc-300 hover:bg-white/5"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canApply}
            onClick={onApply}
            className="rounded-lg bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-950 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {applying ? "Applying…" : "Apply"}
          </button>
        </div>
      </div>
    </div>
  );
}

function formatOp(op: ApplyOp): string {
  switch (op.op) {
    case "upsert_bot":
    case "upsert_group":
    case "upsert_human":
    case "hide_bot":
      return `${op.op} ${op.id}`;
    case "upsert_routine":
      return `${op.op} ${op.bot_id}/${op.name}`;
    case "set_handoff":
    case "set_reports_to":
      return `${op.op} ${op.from} → ${op.to}`;
    case "delete_edge":
      return `${op.op} ${op.id}`;
  }
}
