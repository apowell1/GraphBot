# Two-way Grok Bot Graph

## Goal

Ship a web app that lets Aaron **draw** a Grok Bot team graph and **Apply** a batch of edits so a Grok Bot updates real orchestration (bots, routines, groups/handoffs). Not live sync — draft on the canvas, click **Apply**, then webhook → bot tools.

Reference UI to steal from (view/draw only today): https://grok-bot-graph.vercel.app/

## Why this shape

- There is **no public HTTP CreateAgent API**. Official external door is a **routine webhook** (`POST` + `Authorization: Bearer <key>`).
- A running Grok Bot **can** call CreateAgent / UpdateAgent / UpdateRoutine / group setup (same path [dr eggbot](https://cursor.com) uses).
- “Handoffs” are not one API — they are prompt/skill text + group membership. Apply bot translates graph edges into those.
- Custom MCP is **optional** (Import / pull graph). **Not required** for Apply.

## Non-goals (MVP)

- Live two-way sync on every drag
- Dumping or depending on undocumented internal tool catalogs
- Deleting bots without an explicit confirm step in the UI + bot prompt
- Full roster import without a cartographer bot push (no official roster API)
- Pixel-perfect clone of every Graph Skill feature on day one

## Architecture

```
┌─────────────────────────────┐
│  Graph UI (Vercel)          │
│  - nodes: human, bot, group │
│  - edges: reports_to,       │
│    member_of, handoff       │
│  - local draft state        │
│  - Apply → POST apply.json  │
└──────────────┬──────────────┘
               │ webhook + Bearer
               ▼
┌─────────────────────────────┐
│  Grok Bot routine           │
│  “Apply Graph”              │
│  - validate payload         │
│  - diff vs last applied rev │
│  - CreateAgent / Update*    │
│  - routines / groups        │
│  - report result in chat    │
└─────────────────────────────┘
```

Optional later: MCP on the site (`get_graph`, `list_pending`) so a bot can Import without the human pasting JSON.

## Apply payload (v1)

Idempotent, revisioned JSON the webhook body carries:

```json
{
  "schema_version": 1,
  "board_id": "default",
  "revision": 12,
  "ops": [
    {
      "op": "upsert_bot",
      "id": "grad-helper",
      "name": "Grad Helper",
      "description": "…",
      "status": "active"
    },
    {
      "op": "upsert_group",
      "id": "grad-apps",
      "name": "Grad apps coordination",
      "member_ids": ["grad-helper", "grad-school"]
    },
    {
      "op": "upsert_routine",
      "bot_id": "grad-helper",
      "name": "Apply Graph",
      "trigger": "webhook",
      "prompt": "…"
    },
    {
      "op": "set_handoff",
      "from": "grad-helper",
      "to": "grad-school",
      "note": "CMU track ownership"
    },
    {
      "op": "hide_bot",
      "id": "old-bot",
      "confirm": true
    }
  ]
}
```

Rules:

- Apply is **ops-based** (not “replace entire account”) so partial failures are recoverable.
- Destructive ops (`hide_bot`, delete routine) require `confirm: true` from the UI checkbox.
- Bot matches nodes by stable `id` (slug); create if missing, update if present.
- Routine prompt for Apply must instruct: only perform ops in the payload; report what succeeded/failed; never invent extra bots.

## Product UX

1. Open board → Import team (paste JSON or load last snapshot) **or** blank canvas.
2. Edit nodes/edges (same canvas feel as Grok Bot Graph).
3. Settings: paste webhook URL + store Bearer key in env / local secure settings (never commit keys).
4. **Apply** button → confirm summary of ops → POST → show “accepted (200)” vs error; remind user to check the Apply bot’s chat for the real result.
5. Status panel: last revision, last apply time, last result summary (if bot POSTs back to `/api/apply-result` later — optional v1.1).

## Tech stack

- **App:** Next.js (App Router) + TypeScript on Vercel
- **Graph:** canvas DAG (reuse patterns from eye-of-grok / grok-bot-graph UX: nodes, edges, board persistence)
- **Storage:** Vercel KV or Neon for boards + revisions (board JSON, not secrets)
- **Secrets:** `APPLY_WEBHOOK_URL` is user-provided per deploy or per-browser settings; never log Bearer tokens
- **Models for Grok Build:** use Grok coding models as requested for implementation agents

Closest open source to learn from (one-way roster map, not Apply): https://github.com/supe-log/eye-of-grok  
Public Graph UI (no open source found for the Vercel Graph app itself): https://grok-bot-graph.vercel.app/

## Implementation phases

### Phase 0 — Repo + plan (this file)

- [x] `plan.md` (this document)
- [ ] Scaffold Next.js app, README, env example
- [ ] Deploy stub to Vercel (or Origin → Vercel when ready)

### Phase 1 — Graph editor MVP

- [ ] Board model: nodes (`human` | `bot` | `group`), edges (`reports_to` | `member_of` | `handoff`)
- [ ] Canvas: create/move/edit/delete nodes; draw edges
- [ ] Persist board locally + server snapshot by `board_id`
- [ ] Export / import JSON (same shape as Apply ops source)
- [ ] Theme + basic empty states

### Phase 2 — Apply pipeline

- [ ] Diff engine: current board vs `last_applied_revision` → ordered `ops[]`
- [ ] Apply confirm modal (list creates/updates/hides)
- [ ] `POST /api/apply` server route that forwards to user webhook with Bearer (so the key can stay server-side) **or** client POST if user prefers local-only key
- [ ] Document routine prompt template in `docs/APPLY_BOT.md` for the human to paste into Grok Bot
- [ ] Idempotency: store revision; reject stale/out-of-order applies unless `force`

### Phase 3 — Apply bot kit

- [ ] `docs/APPLY_BOT.md`: exact routine name, webhook setup steps, prompt that maps each `op` to bot actions (CreateAgent, UpdateAgent, UpdateRoutine, groups)
- [ ] Sample payload fixtures + expected chat report format
- [ ] Safety: refuse ops without confirm; cap max ops per apply (e.g. 25)

### Phase 4 — Polish / optional

- [ ] Result callback endpoint (`/api/apply-result`) + UI badge
- [ ] MCP server for Import (`get_graph`, `get_revision`) — only if needed
- [ ] Graph Skill paste prompt for cartographer push (read path)
- [ ] Multi-board, share links

## Grok Build execution plan

Run as a **new Origin repo** via Grok Build (Grok models).

1. **Agent A (scaffold):** Next.js + canvas board CRUD + this `plan.md` committed. Done when `npm run build` passes and a board can be edited and exported as JSON.
2. **Agent B (Apply):** Diff → ops → confirm → webhook forward + `docs/APPLY_BOT.md`. Done when a fixture POST is accepted by a mock webhook and UI shows success/failure.
3. **Human:** Create “Apply Graph” routine on a Grok Bot, paste webhook into app settings, run one dry-run Apply with a single `upsert_bot` op.
4. **Agent C (harden):** idempotency, confirm flags, rate/size limits, README quickstart.

Prefer one cloud agent that completes Phase 0–2 in one pass if context allows; split only if the run stalls.

## Success criteria

- User can draw ≥5 bots + 1 group + handoff edges and save the board.
- **Apply** produces a valid `ops` payload and returns webhook `200` against a test endpoint.
- `docs/APPLY_BOT.md` is enough for Aaron to wire a real Grok Bot routine without reading internal tool dumps.
- No secrets in git; Bearer key only in env / local settings.
- Destructive actions cannot fire without UI confirm + `confirm: true` in the op.

## Risks

| Risk | Mitigation |
|------|------------|
| Graph site source not public | Rebuild canvas from eye-of-grok patterns + observed Grok Bot Graph UX; do not block on forking closed source |
| Bot apply is async; UI only sees webhook accept | Document clearly; optional result callback in Phase 4 |
| Routine changes may need user confirm cards | Prompt tells bot to stop and ask in chat when blocked |
| Over-applying / accidental mass create | Diff + confirm modal + max ops |
| No roster API for Import | Cartographer push / paste JSON for MVP |

## Out of scope notes for implementers

- Do **not** attempt to call CreateAgent over HTTP from the website.
- Do **not** require a custom connector for MVP Apply.
- Do **not** store Grok Bot passwords or vault secrets in the graph DB.

## References

- Routine webhooks: https://docs.grok.com/grok-bot/routine-triggers
- Grok Bot Graph (draw-only): https://grok-bot-graph.vercel.app/
- Eye of Grok (one-way org map, open source): https://github.com/supe-log/eye-of-grok
