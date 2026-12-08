import { NextResponse } from "next/server";
import { applyPayloadSchema } from "@/lib/types";

/**
 * Local stand-in for a Grok Bot routine webhook.
 * Accepts Bearer / X-Automation-Key and echoes a structured accept/fail.
 */
export async function POST(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const automationKey = request.headers.get("x-automation-key") ?? "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const expected =
    process.env.APPLY_WEBHOOK_KEY ||
    process.env.AUTOMATION_KEY ||
    "mock-key";

  if (bearer !== expected && automationKey !== expected) {
    return NextResponse.json(
      {
        ok: false,
        error: "Unauthorized — Bearer or X-Automation-Key mismatch",
      },
      { status: 401 },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = applyPayloadSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Payload failed schema validation",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const payload = parsed.data;

  // Simulate a controlled failure path for tests.
  if (payload.ops.some((op) => "id" in op && op.id === "force-fail")) {
    return NextResponse.json(
      {
        ok: false,
        error: "Simulated failure for fixture id=force-fail",
        board_id: payload.board_id,
        revision: payload.revision,
      },
      { status: 422 },
    );
  }

  return NextResponse.json({
    ok: true,
    accepted: true,
    board_id: payload.board_id,
    revision: payload.revision,
    op_count: payload.ops.length,
    ops: payload.ops.map((op) => op.op),
    message:
      "Mock webhook accepted. A real Grok Bot routine would now run CreateAgent/Update* in chat.",
  });
}
