"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  createEmptyBoard,
  createExampleBoard,
  exportBoardJson,
  importBoardJson,
  removeNode,
} from "@/lib/board";
import { buildApplyPayload } from "@/lib/diff";
import {
  clearActiveBoardId,
  deleteLocalBoard,
  getActiveBoardId,
  listLocalBoards,
  loadBaseline,
  loadSettings,
  saveBaseline,
  saveLocalBoard,
  saveSettings,
  setActiveBoardId,
  type ClientSettings,
} from "@/lib/storage";
import type {
  ApplyOp,
  ApplyPayload,
  Board,
  EdgeKind,
  NodeKind,
} from "@/lib/types";
import { ApplyModal } from "./ApplyModal";
import { GraphCanvas, addNodeToBoard } from "./GraphCanvas";
import { Inspector } from "./Inspector";

type View = "empty" | "board";

export function BoardApp() {
  const [ready, setReady] = useState(false);
  const [boards, setBoards] = useState<Board[]>([]);
  const [board, setBoard] = useState<Board | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [connectKind, setConnectKind] = useState<EdgeKind>("reports_to");
  const [settings, setSettings] = useState<ClientSettings>({ theme: "dark" });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [applyOpen, setApplyOpen] = useState(false);
  const [confirmDestructive, setConfirmDestructive] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyResult, setApplyResult] = useState<string | null>(null);
  const [statusLine, setStatusLine] = useState("Ready");

  useEffect(() => {
    const local = listLocalBoards();
    const activeId = getActiveBoardId();
    setBoards(local);
    setSettings(loadSettings());
    if (activeId) {
      const found = local.find((b) => b.board_id === activeId) ?? null;
      setBoard(found);
    }
    setReady(true);
  }, []);

  const persist = useCallback((next: Board) => {
    setBoard(next);
    saveLocalBoard(next);
    setBoards(listLocalBoards());
    void fetch("/api/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => {
      /* local persist still works offline */
    });
  }, []);

  const view: View = board ? "board" : "empty";

  const baseline = board ? loadBaseline(board.board_id) : null;

  const { ops, payload, error } = useMemo(() => {
    if (!board) return { ops: [] as ApplyOp[], payload: null as ApplyPayload | null, error: undefined };
    return buildApplyPayload(board, baseline, {
      confirmDestructive,
      includeRoutines: false,
    });
  }, [board, baseline, confirmDestructive]);

  const openNew = () => {
    const next = createEmptyBoard("Untitled board");
    persist(next);
    setActiveBoardId(next.board_id);
    setSelectedNodeId(null);
    setStatusLine("Created new board");
  };

  const openExample = () => {
    const next = createExampleBoard();
    persist(next);
    setActiveBoardId(next.board_id);
    setSelectedNodeId(null);
    setStatusLine("Loaded example team");
  };

  const onImport = () => {
    try {
      const next = importBoardJson(importText);
      persist(next);
      setActiveBoardId(next.board_id);
      setImportOpen(false);
      setImportText("");
      setStatusLine("Imported board JSON");
    } catch (err) {
      setStatusLine(err instanceof Error ? err.message : "Import failed");
    }
  };

  const onExport = () => {
    if (!board) return;
    const blob = new Blob([exportBoardJson(board)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${board.board_id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusLine("Exported board JSON");
  };

  const addNode = (kind: NodeKind) => {
    if (!board) return;
    persist(addNodeToBoard(board, kind, { x: 180 + Math.random() * 240, y: 140 + Math.random() * 240 }));
  };

  const handleDeleteNode = (nodeId: string) => {
    if (!board) return;
    persist(removeNode(board, nodeId));
    setSelectedNodeId(null);
  };

  const runApply = async () => {
    if (!board || !payload) return;
    setApplying(true);
    setApplyResult(null);
    try {
      const res = await fetch("/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payload,
          board,
          webhookUrl: settings.webhookUrl || undefined,
          webhookKey: settings.webhookKey || undefined,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        accepted: boolean;
        message: string;
        status: number;
        revision?: number;
      };
      setApplyResult(json.message);
      setStatusLine(
        json.accepted
          ? `Apply accepted (${json.status}) · rev ${json.revision}`
          : `Apply failed (${json.status})`,
      );
      if (json.accepted && json.revision) {
        const applied: Board = {
          ...board,
          revision: json.revision,
          last_applied_revision: json.revision,
          updated_at: new Date().toISOString(),
        };
        saveBaseline(board.board_id, applied);
        persist(applied);
      }
    } catch (err) {
      setApplyResult(err instanceof Error ? err.message : "Apply failed");
      setStatusLine("Apply failed");
    } finally {
      setApplying(false);
    }
  };

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] text-zinc-400">
        Loading…
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-zinc-100">
      <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-sm font-bold text-zinc-950">
            G
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight">
              Grok Bot Graph
            </div>
            <div className="text-xs text-zinc-500">
              Draft on canvas, then Apply via webhook.
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-ghost" onClick={() => setImportOpen(true)}>
            Import
          </button>
          <button type="button" className="btn-ghost" onClick={onExport} disabled={!board}>
            Export
          </button>
          <button type="button" className="btn-ghost" onClick={() => setSettingsOpen(true)}>
            Settings
          </button>
          <button type="button" className="btn-primary" onClick={openNew}>
            + New board
          </button>
          <button
            type="button"
            className="btn-accent"
            disabled={!board}
            onClick={() => {
              setConfirmDestructive(false);
              setApplyResult(null);
              setApplyOpen(true);
            }}
          >
            Apply
          </button>
        </div>
      </header>

      {view === "empty" ? (
        <main className="relative flex flex-1 items-center justify-center overflow-hidden p-6">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.12),_transparent_55%),radial-gradient(ellipse_at_bottom,_rgba(192,132,252,0.08),_transparent_50%)]"
          />
          <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#121216]/95 p-8 text-center shadow-2xl backdrop-blur">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-xl text-sky-300">
              ▣
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Grok Bot Graph
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              Draw your Grok Bot team. Draft on the canvas, then Apply via
              webhook — not live sync.
            </p>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button type="button" className="btn-primary" onClick={openNew}>
                + New board
              </button>
              <button
                type="button"
                className="btn-ghost border border-white/10"
                onClick={() => setImportOpen(true)}
              >
                Import team
              </button>
            </div>
            <button
              type="button"
              className="mt-4 text-sm text-sky-300/90 underline-offset-2 hover:underline"
              onClick={openExample}
            >
              Open the example team
            </button>
            {boards.length > 0 ? (
              <div className="mt-6 border-t border-white/10 pt-4 text-left">
                <div className="mb-2 text-xs uppercase tracking-wide text-zinc-500">
                  Recent boards
                </div>
                <ul className="space-y-1">
                  {boards.map((b) => (
                    <li key={b.board_id}>
                      <button
                        type="button"
                        className="w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/5"
                        onClick={() => {
                          setBoard(b);
                          setActiveBoardId(b.board_id);
                        }}
                      >
                        {b.name}{" "}
                        <span className="text-zinc-500">
                          · rev {b.revision}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </main>
      ) : (
        <div className="flex min-h-0 flex-1">
          <aside className="flex w-52 flex-col gap-3 border-r border-white/10 bg-[#0e0e12] p-3">
            <div>
              <label className="label">Board name</label>
              <input
                className="field"
                value={board!.name}
                onChange={(e) =>
                  persist({
                    ...board!,
                    name: e.target.value,
                    updated_at: new Date().toISOString(),
                  })
                }
              />
            </div>
            <div>
              <div className="label">Add node</div>
              <div className="flex flex-col gap-1.5">
                {(["human", "bot", "group"] as NodeKind[]).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className="btn-ghost justify-start border border-white/10"
                    onClick={() => addNode(kind)}
                  >
                    + {kind}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="label">New edge kind</div>
              <select
                className="field"
                value={connectKind}
                onChange={(e) => setConnectKind(e.target.value as EdgeKind)}
              >
                <option value="reports_to">reports_to</option>
                <option value="member_of">member_of</option>
                <option value="handoff">handoff</option>
              </select>
              <p className="mt-1.5 text-[11px] leading-snug text-zinc-500">
                Drag between handles to connect. Delete / Backspace removes
                selection.
              </p>
            </div>
            <button
              type="button"
              className="btn-ghost border border-white/10 text-left text-xs text-zinc-400"
              onClick={openExample}
            >
              Load example team
            </button>
            <button
              type="button"
              className="btn-ghost border border-white/10 text-left text-xs text-zinc-400"
              onClick={() => {
                clearActiveBoardId();
                setBoard(null);
                setSelectedNodeId(null);
                setStatusLine("Closed board");
              }}
            >
              Close board
            </button>
            <button
              type="button"
              className="btn-ghost border border-rose-500/30 text-left text-xs text-rose-200/90"
              onClick={() => {
                if (!board) return;
                deleteLocalBoard(board.board_id);
                setBoards(listLocalBoards());
                setBoard(null);
                setSelectedNodeId(null);
                setStatusLine("Deleted board");
              }}
            >
              Delete board
            </button>
            <div className="mt-auto space-y-1 text-[11px] text-zinc-500">
              <div>rev {board!.revision}</div>
              <div>applied {board!.last_applied_revision}</div>
              <div>
                {board!.nodes.length} nodes · {board!.edges.length} edges
              </div>
            </div>
          </aside>

          <div className="relative min-w-0 flex-1">
            <GraphCanvas
              board={board!}
              onChange={persist}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
              connectKind={connectKind}
            />
          </div>

          <Inspector
            board={board!}
            nodeId={selectedNodeId}
            onChange={persist}
            onDeleteNode={handleDeleteNode}
          />
        </div>
      )}

      <footer className="border-t border-white/10 px-4 py-2 text-xs text-zinc-500">
        {statusLine}
      </footer>

      <ApplyModal
        open={applyOpen}
        ops={ops}
        payload={payload}
        error={error}
        confirmDestructive={confirmDestructive}
        onConfirmDestructiveChange={setConfirmDestructive}
        applying={applying}
        resultMessage={applyResult}
        onCancel={() => setApplyOpen(false)}
        onApply={runApply}
      />

      {importOpen ? (
        <Modal title="Import team JSON" onClose={() => setImportOpen(false)}>
          <textarea
            className="field min-h-[220px] font-mono text-xs"
            placeholder='Paste board JSON ({ "board_id", "nodes", "edges", ... })'
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
          />
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setImportOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn-primary" onClick={onImport}>
              Import
            </button>
          </div>
        </Modal>
      ) : null}

      {settingsOpen ? (
        <Modal title="Settings" onClose={() => setSettingsOpen(false)}>
          <p className="mb-3 text-sm text-zinc-400">
            Prefer server env (<code>APPLY_WEBHOOK_URL</code> +{" "}
            <code>APPLY_WEBHOOK_KEY</code>). Optional overrides below are sent
            only at Apply time and never committed.
          </p>
          <label className="mb-3 block space-y-1">
            <span className="label">Webhook URL override</span>
            <input
              className="field"
              placeholder="https://… or leave blank for env / mock"
              value={settings.webhookUrl ?? ""}
              onChange={(e) =>
                setSettings((s) => ({ ...s, webhookUrl: e.target.value }))
              }
            />
          </label>
          <label className="mb-3 block space-y-1">
            <span className="label">Webhook key override (local only)</span>
            <input
              className="field"
              type="password"
              placeholder="Bearer / X-Automation-Key"
              value={settings.webhookKey ?? ""}
              onChange={(e) =>
                setSettings((s) => ({ ...s, webhookKey: e.target.value }))
              }
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setSettingsOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                saveSettings(settings);
                setSettingsOpen(false);
                setStatusLine("Settings saved locally");
              }}
            >
              Save
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#121216] p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" className="btn-ghost" onClick={onClose}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
