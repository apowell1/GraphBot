import { NextResponse } from "next/server";
import {
  loadAppliedRecord,
  loadBoardSnapshot,
  saveAppliedRecord,
  saveBoardSnapshot,
} from "@/lib/server-store";
import { applyPayloadSchema, boardSchema, MAX_OPS_PER_APPLY } from "@/lib/types";
import { z } from "zod";

const applyRequestSchema = z.object({
  payload: applyPayloadSchema,
  board: boardSchema.optional(),
  /** Optional runtime overrides — never logged. Prefer server env. */
  webhookUrl: z.string().url().optional(),
  webhookKey: z.string().min(1).optional(),
  force: z.boolean().optional(),
});

function resolveWebhook(overrides?: {
  webhookUrl?: string;
  webhookKey?: string;
}): { url: string; key: string } | { error: string } {
  const url =
    overrides?.webhookUrl ||
    process.env.APPLY_WEBHOOK_URL ||
    (process.env.USE_MOCK_WEBHOOK === "true"
      ? undefined
      : undefined);

  // Prefer absolute mock when USE_MOCK_WEBHOOK is set and no URL given.
  const resolvedUrl =
    overrides?.webhookUrl ||
    process.env.APPLY_WEBHOOK_URL ||
    (process.env.USE_MOCK_WEBHOOK === "true" ? "__mock__" : "");

  const key =
    overrides?.webhookKey ||
    process.env.APPLY_WEBHOOK_KEY ||
    process.env.AUTOMATION_KEY ||
    (process.env.USE_MOCK_WEBHOOK === "true" ? "mock-key" : "");

  if (!resolvedUrl) {
    return {
      error:
        "No webhook URL. Set APPLY_WEBHOOK_URL, enable USE_MOCK_WEBHOOK=true, or pass webhookUrl in the request.",
    };
  }
  if (!key) {
    return {
      error:
        "No webhook key. Set APPLY_WEBHOOK_KEY (or AUTOMATION_KEY), or pass webhookKey for local testing.",
    };
  }

  void url;
  return { url: resolvedUrl, key };
}

export async function POST(request: Request) {
  let body: z.infer<typeof applyRequestSchema>;
  try {
    body = applyRequestSchema.parse(await request.json());
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        accepted: false,
        status: 400,
        message: error instanceof Error ? error.message : "Invalid apply request",
      },
      { status: 400 },
    );
  }

  const { payload } = body;
  const force = body.force === true || payload.force === true;

  if (payload.ops.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        accepted: false,
        status: 400,
        message: "Empty ops array",
      },
      { status: 400 },
    );
  }

  if (payload.ops.length > MAX_OPS_PER_APPLY) {
    return NextResponse.json(
      {
        ok: false,
        accepted: false,
        status: 400,
        message: `Ops cap exceeded (${payload.ops.length} > ${MAX_OPS_PER_APPLY})`,
      },
      { status: 400 },
    );
  }

  for (const op of payload.ops) {
    if (
      (op.op === "hide_bot" || op.op === "delete_edge") &&
      !("confirm" in op && op.confirm === true)
    ) {
      return NextResponse.json(
        {
          ok: false,
          accepted: false,
          status: 400,
          message: `Destructive op ${op.op} requires confirm:true`,
        },
        { status: 400 },
      );
    }
  }

  const prior = await loadAppliedRecord(payload.board_id);
  if (prior && !force) {
    if (payload.revision <= prior.revision) {
      return NextResponse.json(
        {
          ok: false,
          accepted: false,
          status: 409,
          message: `Stale revision ${payload.revision}; last applied is ${prior.revision}. Pass force to override.`,
          revision: prior.revision,
        },
        { status: 409 },
      );
    }
    if (payload.revision !== prior.revision + 1 && payload.revision !== prior.revision) {
      // Allow jumping ahead by 1 from board revision tracking; reject out-of-order drops.
      if (payload.revision < prior.revision) {
        return NextResponse.json(
          {
            ok: false,
            accepted: false,
            status: 409,
            message: `Out-of-order revision ${payload.revision}; last applied is ${prior.revision}.`,
            revision: prior.revision,
          },
          { status: 409 },
        );
      }
    }
  }

  const target = resolveWebhook({
    webhookUrl: body.webhookUrl,
    webhookKey: body.webhookKey,
  });
  if ("error" in target) {
    return NextResponse.json(
      {
        ok: false,
        accepted: false,
        status: 400,
        message: target.error,
      },
      { status: 400 },
    );
  }

  const origin = new URL(request.url).origin;
  const webhookUrl =
    target.url === "__mock__" ? `${origin}/api/mock-webhook` : target.url;

  let webhookStatus = 0;
  let webhookBody: unknown = null;
  let message = "";

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${target.key}`,
        "X-Automation-Key": target.key,
      },
      body: JSON.stringify(payload),
    });
    webhookStatus = response.status;
    const text = await response.text();
    try {
      webhookBody = text ? JSON.parse(text) : null;
    } catch {
      webhookBody = text;
    }
    message = response.ok
      ? "Webhook accepted (200). Check the Apply bot chat for the real result."
      : `Webhook rejected (${response.status})`;
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        accepted: false,
        status: 502,
        message:
          error instanceof Error
            ? `Webhook forward failed: ${error.message}`
            : "Webhook forward failed",
      },
      { status: 502 },
    );
  }

  const accepted = webhookStatus >= 200 && webhookStatus < 300;

  if (accepted) {
    await saveAppliedRecord({
      board_id: payload.board_id,
      revision: payload.revision,
      applied_at: new Date().toISOString(),
      payload,
      webhook_status: webhookStatus,
      message,
    });

    if (body.board) {
      const nextBoard = {
        ...body.board,
        revision: payload.revision,
        last_applied_revision: payload.revision,
        updated_at: new Date().toISOString(),
      };
      await saveBoardSnapshot(nextBoard);
    } else {
      const existing = await loadBoardSnapshot(payload.board_id);
      if (existing) {
        await saveBoardSnapshot({
          ...existing,
          revision: Math.max(existing.revision, payload.revision),
          last_applied_revision: payload.revision,
          updated_at: new Date().toISOString(),
        });
      }
    }
  }

  return NextResponse.json(
    {
      ok: accepted,
      accepted,
      status: webhookStatus,
      message,
      revision: payload.revision,
      op_count: payload.ops.length,
      webhook_body: webhookBody,
    },
    { status: accepted ? 200 : 502 },
  );
}
