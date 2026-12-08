import { promises as fs } from "fs";
import path from "path";
import type { ApplyPayload, Board, BoardMeta } from "./types";
import { boardSchema } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const BOARDS_DIR = path.join(DATA_DIR, "boards");
const APPLIED_DIR = path.join(DATA_DIR, "applied");

async function ensureDirs(): Promise<void> {
  await fs.mkdir(BOARDS_DIR, { recursive: true });
  await fs.mkdir(APPLIED_DIR, { recursive: true });
}

function boardPath(boardId: string): string {
  const safe = boardId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(BOARDS_DIR, `${safe}.json`);
}

function appliedPath(boardId: string): string {
  const safe = boardId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(APPLIED_DIR, `${safe}.json`);
}

export async function saveBoardSnapshot(board: Board): Promise<Board> {
  await ensureDirs();
  const parsed = boardSchema.parse(board);
  await fs.writeFile(boardPath(parsed.board_id), JSON.stringify(parsed, null, 2), "utf8");
  return parsed;
}

export async function loadBoardSnapshot(boardId: string): Promise<Board | null> {
  try {
    const raw = await fs.readFile(boardPath(boardId), "utf8");
    return boardSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function listBoardMetas(): Promise<BoardMeta[]> {
  await ensureDirs();
  const files = await fs.readdir(BOARDS_DIR);
  const metas: BoardMeta[] = [];
  for (const file of files) {
    if (!file.endsWith(".json")) continue;
    try {
      const raw = await fs.readFile(path.join(BOARDS_DIR, file), "utf8");
      const board = boardSchema.parse(JSON.parse(raw));
      metas.push({
        board_id: board.board_id,
        name: board.name,
        revision: board.revision,
        last_applied_revision: board.last_applied_revision,
        updated_at: board.updated_at,
        node_count: board.nodes.length,
        edge_count: board.edges.length,
      });
    } catch {
      // skip corrupt
    }
  }
  return metas.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export type AppliedRecord = {
  board_id: string;
  revision: number;
  applied_at: string;
  payload: ApplyPayload;
  webhook_status: number;
  message: string;
};

export async function loadAppliedRecord(boardId: string): Promise<AppliedRecord | null> {
  try {
    const raw = await fs.readFile(appliedPath(boardId), "utf8");
    return JSON.parse(raw) as AppliedRecord;
  } catch {
    return null;
  }
}

export async function saveAppliedRecord(record: AppliedRecord): Promise<void> {
  await ensureDirs();
  await fs.writeFile(appliedPath(record.board_id), JSON.stringify(record, null, 2), "utf8");
}
