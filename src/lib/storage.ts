import type { Board } from "./types";
import { boardSchema } from "./types";

const BOARDS_KEY = "grok-bot-graph:boards";
const ACTIVE_KEY = "grok-bot-graph:active-board";
const SETTINGS_KEY = "grok-bot-graph:settings";
const BASELINE_KEY = "grok-bot-graph:baselines";

export type ClientSettings = {
  webhookUrl?: string;
  /** Runtime-only; never bundled. User may paste for local testing. */
  webhookKey?: string;
  theme?: "dark" | "light";
};

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

export function listLocalBoards(): Board[] {
  if (!canUseStorage()) return [];
  try {
    const raw = localStorage.getItem(BOARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Board[];
    return parsed
      .map((board) => boardSchema.safeParse(board))
      .filter((r) => r.success)
      .map((r) => r.data);
  } catch {
    return [];
  }
}

export function saveLocalBoard(board: Board): void {
  if (!canUseStorage()) return;
  const boards = listLocalBoards().filter((b) => b.board_id !== board.board_id);
  boards.unshift(board);
  localStorage.setItem(BOARDS_KEY, JSON.stringify(boards.slice(0, 20)));
  localStorage.setItem(ACTIVE_KEY, board.board_id);
}

export function deleteLocalBoard(boardId: string): void {
  if (!canUseStorage()) return;
  const boards = listLocalBoards().filter((b) => b.board_id !== boardId);
  localStorage.setItem(BOARDS_KEY, JSON.stringify(boards));
  if (localStorage.getItem(ACTIVE_KEY) === boardId) {
    localStorage.removeItem(ACTIVE_KEY);
  }
}

export function getActiveBoardId(): string | null {
  if (!canUseStorage()) return null;
  return localStorage.getItem(ACTIVE_KEY);
}

export function setActiveBoardId(boardId: string): void {
  if (!canUseStorage()) return;
  localStorage.setItem(ACTIVE_KEY, boardId);
}

export function clearActiveBoardId(): void {
  if (!canUseStorage()) return;
  localStorage.removeItem(ACTIVE_KEY);
}

export function loadSettings(): ClientSettings {
  if (!canUseStorage()) return { theme: "dark" };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { theme: "dark" };
    return { theme: "dark", ...(JSON.parse(raw) as ClientSettings) };
  } catch {
    return { theme: "dark" };
  }
}

export function saveSettings(settings: ClientSettings): void {
  if (!canUseStorage()) return;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function saveBaseline(boardId: string, board: Board): void {
  if (!canUseStorage()) return;
  const raw = localStorage.getItem(BASELINE_KEY);
  const map = raw ? (JSON.parse(raw) as Record<string, Board>) : {};
  map[boardId] = board;
  localStorage.setItem(BASELINE_KEY, JSON.stringify(map));
}

export function loadBaseline(boardId: string): Board | null {
  if (!canUseStorage()) return null;
  try {
    const raw = localStorage.getItem(BASELINE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, Board>;
    return map[boardId] ?? null;
  } catch {
    return null;
  }
}
