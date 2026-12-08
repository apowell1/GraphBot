import { NextResponse } from "next/server";
import { listBoardMetas, saveBoardSnapshot } from "@/lib/server-store";
import { boardSchema } from "@/lib/types";

export async function GET() {
  const boards = await listBoardMetas();
  return NextResponse.json({ boards });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const board = boardSchema.parse(body);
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
