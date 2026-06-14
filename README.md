# T4B Notification Bot

Discord.js bot monitoring T4B system metrics via WebSocket. Alerts when `totalActiveOrders` exceeds threshold.

## Setup

```bash
pnpm install
cp .env.example .env
# fill in .env values
pnpm build && pnpm start
```

## .env

| Variable | Required | Default |
|---|---|---|
| `DISCORD_BOT_TOKEN` | yes | — |
| `DISCORD_ALERT_CHANNEL_ID` | yes | — |
| `EXTERNAL_API_TOKEN` | yes | — |
| `NEXT_PUBLIC_WS_URL` | no | `https://api.t4b.top` |
| `ALERT_THRESHOLD` | no | `100` |

## Commands

| Command | Usage |
|---|---|
| `/suspend` | `/suspend duration:2h reason:"DB migration"` — pause alerts |
| `/unsuspend` | Resume alerts immediately |

## Behavior

Socket.io push every second. On breach sends `@everyone` alert, edits same msg every 60s while over. `/suspend` with reason pauses alerts. On expiry waits for threshold to clear before re-alerting. SQLite persists incident start across restarts.
