# Apply Graph — Grok Bot routine kit

This site **never** calls `CreateAgent` over HTTP. Official external door is a
**routine webhook**. A Grok Bot with an “Apply Graph” routine receives the ops
batch and performs CreateAgent / UpdateAgent / UpdateRoutine / group setup
inside the Grok Bot product.

## 1. Create the routine

In Grok Bot chat with your coordinator bot (often Chief of Staff):

1. Ask it to create a routine named **Apply Graph**.
2. Set the trigger to **Webhook**.
3. Open the routine → copy:
   - Webhook **URL**
   - **Authorization: Bearer \<key\>** (also used as `X-Automation-Key`)

## 2. Wire this app

Option A — server env (recommended for deploy):

```bash
APPLY_WEBHOOK_URL=https://your-routine-webhook-url
APPLY_WEBHOOK_KEY=the-key-from-the-routine
```

Option B — local mock (no real bot):

```bash
USE_MOCK_WEBHOOK=true
APPLY_WEBHOOK_KEY=mock-key
```

Option C — Settings panel overrides (local only; never commit keys).

Apply always goes through `POST /api/apply`, which forwards:

```http
POST <webhook>
Content-Type: application/json
Authorization: Bearer <key>
X-Automation-Key: <key>
```

A `200` means the routine **accepted** the request (a run started). It does
**not** mean every op finished. Check the bot’s chat for the real report.

Docs: https://docs.grok.com/grok-bot/routine-triggers

## 3. Routine prompt template

Paste this as the Apply Graph routine instruction:

```text
You are the Apply Graph routine. You receive a JSON body:

{
  "schema_version": 1,
  "board_id": "...",
  "revision": <number>,
  "force": <optional bool>,
  "ops": [ ... ]
}

Rules:
1. Only perform ops listed in `ops`. Never invent extra bots, groups, or routines.
2. Match bots/groups by stable `id` (slug). Create if missing; update if present.
3. Cap: if ops.length > 25, refuse and report the error — do not apply.
4. Destructive ops (`hide_bot`, `delete_edge`) require `"confirm": true`. If missing, skip and report.
5. Idempotency: remember the last applied revision for this board_id. If the new revision is <= last and force is not true, refuse and explain.
6. Map ops as follows:
   - upsert_bot → CreateAgent (if new) or UpdateAgent (if exists). Use id/name/description/title/status.
   - upsert_human → note only (human is the account owner; do not CreateAgent).
   - upsert_group → ensure group/space exists; set membership from member_ids (2–6 bots preferred).
   - upsert_routine → UpdateRoutine / create routine on bot_id when asked (webhook Apply Graph is usually already on the coordinator).
   - set_handoff → encode as prompt/skill text + optional group membership between from→to. There is no single Handoff API.
   - set_reports_to → encode reporting line in coordinator memory / bot descriptions.
   - hide_bot → hide the bot only when confirm:true. Never delete unless the human explicitly asks in chat after your report.
   - delete_edge → remove the corresponding handoff/membership language when confirm:true.
7. After processing, reply in chat with a report:

Applied revision <n> for board <board_id>
✓ upsert_bot grad-helper
✓ upsert_group grad-apps
✗ hide_bot old-bot — blocked (no confirm)
Done: 3 ok, 1 failed

8. If a tool action needs an in-product confirmation card, stop and ask the human in chat. Do not silently skip without saying so.
9. Never dump secrets, transcripts, or vault contents into the graph.
```

## 4. Sample dry run

1. Open the app → **Open the example team**.
2. Ensure mock mode (`USE_MOCK_WEBHOOK=true`) or paste your real webhook in Settings.
3. Click **Apply** → review ops → **Apply**.
4. Expect UI: “accepted (200)” for mock; then check bot chat for a real routine.

Fixture: `fixtures/apply-payload.json`.

## 5. Op reference

| Op | Bot action |
| --- | --- |
| `upsert_bot` | CreateAgent / UpdateAgent |
| `upsert_group` | Group/space create + membership |
| `upsert_human` | Record only (no CreateAgent) |
| `upsert_routine` | UpdateRoutine / create routine |
| `set_handoff` | Prompt/skill + membership |
| `set_reports_to` | Org line in descriptions/memory |
| `hide_bot` | Hide (requires `confirm:true`) |
| `delete_edge` | Remove edge semantics (requires `confirm:true`) |

## Safety

- UI confirm checkbox → `confirm:true` on destructive ops.
- Max **25** ops per apply.
- Revisions are monotonic; stale/out-of-order applies return **409** unless `force`.
