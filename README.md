# Grok Bot Graph

Draw a **Grok Bot** team graph (humans, bots, groups) and **Apply** a batch of ops so a Grok Bot routine updates real orchestration. Draft on the canvas, click Apply — **not** live sync.

Reference UI (draw-only): [grok-bot-graph.vercel.app](https://grok-bot-graph.vercel.app/)

## Quickstart

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

1. **New board**, **Import team** (paste JSON), or **Open the example team**
2. Add `human` / `bot` / `group` nodes; connect with `reports_to` | `member_of` | `handoff`
3. Edit selection in the Inspector; Export JSON anytime
4. **Apply** → review ops → webhook (or local mock)

Boards persist in `localStorage` and are mirrored to the server store under `/data/` when the API is reachable.

## Mock Apply (local)

With the defaults from `.env.example`:

```bash
USE_MOCK_WEBHOOK=true
APPLY_WEBHOOK_KEY=mock-key
```

`POST /api/apply` forwards to this app’s `/api/mock-webhook`, which accepts the payload without calling a real bot. Use this to exercise the draft → confirm → accept path before wiring a routine.

## Env vars

| Variable | Purpose |
| --- | --- |
| `APPLY_WEBHOOK_URL` | Routine webhook URL (leave empty when mocking) |
| `APPLY_WEBHOOK_KEY` | Bearer / `X-Automation-Key` for the webhook |
| `USE_MOCK_WEBHOOK` | When `true`, Apply posts to `/api/mock-webhook` |

Optional client overrides live in **Settings** (browser only). Never commit keys — `.env*` and `/data/` are gitignored.

See [.env.example](.env.example).

## Apply bot (real webhook)

This website **does not** call `CreateAgent` over HTTP. Official external door is a Grok Bot **routine webhook**. Paste the routine kit from:

**[docs/APPLY_BOT.md](docs/APPLY_BOT.md)**

That doc covers routine setup, prompt template, op → tool mapping, and safety rules (`confirm: true`, max 25 ops, revision idempotency).

## Graph model

- **Nodes:** `human` | `bot` | `group`
- **Edges:** `reports_to` | `member_of` | `handoff`
- **Flow:** edit draft → diff vs last-applied baseline → ordered `ops[]` → Apply modal → `POST /api/apply`

## Scripts

```bash
npm run dev      # local app
npm run build    # production build
npm run lint     # eslint
```

## Project layout

- `src/components/` — canvas, inspector, Apply modal, shell
- `src/lib/` — board model, diff/ops, flow mapping, storage
- `src/app/api/` — boards, apply, mock-webhook
- `docs/APPLY_BOT.md` — routine kit for the Apply bot
- `fixtures/` — sample payloads
- `plan.md` — product plan and phases
