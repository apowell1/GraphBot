import { z } from "zod";

export const NODE_KINDS = ["human", "bot", "group"] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export const NODE_STATUSES = [
  "active",
  "stale",
  "hidden",
  "deprecated",
  "duplicate",
] as const;
export type NodeStatus = (typeof NODE_STATUSES)[number];

export const EDGE_KINDS = ["reports_to", "member_of", "handoff"] as const;
export type EdgeKind = (typeof EDGE_KINDS)[number];

export const MAX_OPS_PER_APPLY = 25;

export const boardNodeSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(NODE_KINDS),
  name: z.string().min(1),
  title: z.string().optional(),
  description: z.string().optional(),
  status: z.enum(NODE_STATUSES).default("active"),
  position: z.object({
    x: z.number(),
    y: z.number(),
  }),
});

export const boardEdgeSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  kind: z.enum(EDGE_KINDS),
  note: z.string().optional(),
});

export const boardSchema = z.object({
  board_id: z.string().min(1),
  name: z.string().min(1),
  revision: z.number().int().nonnegative(),
  last_applied_revision: z.number().int().nonnegative().default(0),
  nodes: z.array(boardNodeSchema),
  edges: z.array(boardEdgeSchema),
  updated_at: z.string(),
});

export type BoardNode = z.infer<typeof boardNodeSchema>;
export type BoardEdge = z.infer<typeof boardEdgeSchema>;
export type Board = z.infer<typeof boardSchema>;

export const applyOpSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("upsert_bot"),
    id: z.string(),
    name: z.string(),
    description: z.string().optional(),
    title: z.string().optional(),
    status: z.enum(NODE_STATUSES).optional(),
  }),
  z.object({
    op: z.literal("upsert_group"),
    id: z.string(),
    name: z.string(),
    member_ids: z.array(z.string()),
    status: z.enum(NODE_STATUSES).optional(),
  }),
  z.object({
    op: z.literal("upsert_human"),
    id: z.string(),
    name: z.string(),
    title: z.string().optional(),
  }),
  z.object({
    op: z.literal("upsert_routine"),
    bot_id: z.string(),
    name: z.string(),
    trigger: z.string(),
    prompt: z.string().optional(),
  }),
  z.object({
    op: z.literal("set_handoff"),
    from: z.string(),
    to: z.string(),
    note: z.string().optional(),
  }),
  z.object({
    op: z.literal("set_reports_to"),
    from: z.string(),
    to: z.string(),
  }),
  z.object({
    op: z.literal("hide_bot"),
    id: z.string(),
    confirm: z.literal(true),
  }),
  z.object({
    op: z.literal("delete_edge"),
    id: z.string(),
    confirm: z.literal(true),
  }),
]);

export type ApplyOp = z.infer<typeof applyOpSchema>;

export const applyPayloadSchema = z.object({
  schema_version: z.literal(1),
  board_id: z.string(),
  revision: z.number().int().positive(),
  force: z.boolean().optional(),
  ops: z.array(applyOpSchema).max(MAX_OPS_PER_APPLY),
});

export type ApplyPayload = z.infer<typeof applyPayloadSchema>;

export type ApplyResult = {
  ok: boolean;
  accepted: boolean;
  status: number;
  message: string;
  revision?: number;
  op_count?: number;
  webhook_body?: unknown;
};

export type BoardMeta = {
  board_id: string;
  name: string;
  revision: number;
  last_applied_revision: number;
  updated_at: string;
  node_count: number;
  edge_count: number;
};
