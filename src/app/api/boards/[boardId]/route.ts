import { NextResponse } from "next/server";
import { loadBoardSnapshot, saveBoardSnapshot } from "@/lib/server-store";
import { boardSchema } from "@/lib/types";

type Params = { params: Promise<{ boardId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { boardId } = await params;
  const board = await loadBoardSnapshot(boardId);
  if (!board) {
    return NextResponse.json({ error: "Board not found" }, { status: 404 });
  }
  return NextResponse.json({ board });
}

export async function PUT(request: Request, { params }: Params) {
  const { boardId } = await params;
  try {
    const body = await request.json();
    const board = boardSchema.parse({ ...body, board_id: boardId });
    const saved = await saveBoardSnapshot(board);
    return NextResponse.json({ board: saved });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Invalid board payload",
      },
      { status: 400 },
    );
  }
}
