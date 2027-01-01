# Creator Cockpit

Creator Cockpit is an open-source, self-hostable dashboard for X creators. Clone the repo, click **Connect X**, and authorize the account. The dashboard then shows followers, posts, impressions, engagements, and a local content pipeline.

No hosted account is required. If you start the app with no credentials, it opens in a clearly labeled **sample-data** mode so you can try the full layout immediately.

![Creator Cockpit demo dashboard](docs/screenshots/demo-overview.png)

![Creator Cockpit content pipeline](docs/screenshots/demo-pipeline.png)

![Creator Cockpit analytics breakdown](docs/screenshots/demo-analytics.png)

![Creator Cockpit bot activity, inbox, and calendar](docs/screenshots/demo-live-panels.png)

![Creator Cockpit team, goals, and top posts](docs/screenshots/demo-team-goals.png)

## Features

- White app layout with an icon sidebar, search, live/sample indicator, last-updated time, and the connected @username in the top-right corner
- Four KPI cards at the top: impressions today, new followers, ideas generated, and posts scheduled
- Area chart with impressions, engagement, follows, and unfollows, plus 7 / 14 / 30 day ranges
- Engagement breakdown inside the graph hover details
- Pipeline columns directly under the graph: Queue, Working, Ready, Approve, Scheduled
- Filterable activity feed (All / Posts / Replies) plus a top-posts list
- Kanban content pipeline: Queue, Working, Ready, Approve, Scheduled — drag and drop, add cards, progress, and local persistence
- Icon sidebar for the main sections
- Live bot-activity feed, week content calendar, and idea inbox / swipe file
- Configurable team panel (names and roles) stored on disk
- Follower goal with a progress bar, also stored locally
- Dynamically changing dashboard: sample mode simulates live movement; live mode polls for fresh X reads
- Pause / Resume control for the live updates
- Connect X with the official X authorization screen, so people sign in instead of pasting API keys
- Official X API v2 reads for the authorized account
- Response caching, rate-limit handling, and empty states instead of invented live numbers
- Sample-data mode with no credentials

## Use it in your own Grok Bot

The public source is on GitHub. Download or clone it, open that folder in your Grok Bot, and ask the Bot to run or deploy Creator Cockpit. Each copy is separate. Your cards, calendar, and inbox stay in your own app.

```bash
git clone https://github.com/aliagenticai0/creator-cockpit.git
```

With no X credentials, the dashboard opens in sample-data mode. Live X reads use that copy's own X API access.

## Quick start

Requirements: Node.js 20.9 or newer.

```bash
git clone https://github.com/aliagenticai0/creator-cockpit.git
cd creator-cockpit
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). With no X app configured, the dashboard runs in sample-data mode. After `X_CLIENT_ID` is set, **Connect X** sends the visitor to X to authorize the account.

To use a production build:

```bash
npm run build
npm start
```

## Connect X

People using the dashboard should not paste API keys. The host sets up one X app, and each person authorizes that app.

1. Create a project and app in the [X Developer Console](https://developer.x.com/en/portal/dashboard).
2. Turn on OAuth 2.0. A Web App can keep a client secret on the server. A Native App can use PKCE with only the Client ID.
3. Register the callback URL exactly, including host and port:
   - `http://localhost:3000/api/auth/x/callback`
   - `http://127.0.0.1:3000/api/auth/x/callback`
   - the public callback, such as `https://your-host.example/api/auth/x/callback`
4. Put the OAuth 2.0 Client ID in `X_CLIENT_ID`. Put the Client Secret in `X_CLIENT_SECRET` when the app has one.
5. Open the dashboard and click **Connect X**. X shows its own authorization screen. After approval, Creator Cockpit reads that account.

The requested scopes are `tweet.read`, `users.read`, and `offline.access`. Access tokens stay on the server in an HttpOnly cookie session. They are not shown in the browser.

X MCP at `https://api.x.com/mcp` is for AI tools such as Grok and Cursor. It still needs an X app Client ID, and a website cannot reuse someone else’s Grok Bot or Cursor X login. Creator Cockpit uses the same X authorization screen directly, which is the path a person can complete in the dashboard.

Optional server credentials still work for a private single-account install: a Bearer Token plus handle, a user access token, or OAuth 1.0a keys. Those are host settings, not something each visitor should enter.

X API access, pricing, and rate limits are controlled by X and can change. Check the current docs at [https://docs.x.com](https://docs.x.com) before relying on a specific plan.

## Environment variables

Copy `.env.example` to `.env.local`.

| Variable | Purpose |
| --- | --- |
| `X_CLIENT_ID` | OAuth 2.0 Client ID for Connect X |
| `X_CLIENT_SECRET` | OAuth 2.0 Client Secret for a confidential Web App |
| `X_REDIRECT_URI` | Optional exact callback URL. Defaults to the current origin plus `/api/auth/x/callback` |
| `X_BEARER_TOKEN` | Optional app-only Bearer Token for a private host install |
| `X_USERNAME` | Handle to read when using a Bearer Token (no `@`) |
| `X_ACCESS_TOKEN` | OAuth 2.0 user token, or the OAuth 1.0a access token |
| `X_API_KEY` | OAuth 1.0a API key |
| `X_API_SECRET` | OAuth 1.0a API secret |
| `X_ACCESS_TOKEN_SECRET` | OAuth 1.0a access token secret |
| `CREATOR_COCKPIT_DEMO` | Set to `true` to force sample-data mode |
| `CREATOR_COCKPIT_TZ` | IANA timezone for grouping posts by day |
| `CREATOR_COCKPIT_CACHE_TTL_SECONDS` | Cache lifetime for successful X reads (default `600`) |
| `CREATOR_COCKPIT_DATA_DIR` | Directory for local JSON storage (default `./data`) |

Live mode starts after someone connects X, or when host credentials are present and `CREATOR_COCKPIT_DEMO` is not set. A Bearer Token also needs `X_USERNAME`. If a live read fails, the dashboard shows the error and empty metrics. It does not fill the gap with sample numbers.

## What is stored locally

Local runs keep workspace data in `.pglite/`. A published Grok Bot app keeps the same data in its own Postgres database. The stored records are:

- pipeline cards, calendar slots, idea inbox, team members, and goals
- daily follower snapshots, because the posts API does not return follower history
- server-side X authorization sessions
- the last successful X response cache

Delete `.pglite/` to reset local state. The `data/` directory is only read once, to import an older local install.

## Deployment notes

The source lives on GitHub at [aliagenticai0/creator-cockpit](https://github.com/aliagenticai0/creator-cockpit). GitHub Pages cannot run this app: Connect X, the X API reads, and local workspace saves need a Node.js server.

Any host that can run Node.js can serve it:

- Set `X_CLIENT_ID` and, for a Web App, `X_CLIENT_SECRET` on the host. Do not commit `.env.local`.
- Register the public callback URL in the X app.
- Persist the `data/` directory if you want pipeline cards, goals, sessions, and the team list to survive restarts.
- The process needs outbound HTTPS access to `api.x.com` and `x.com`.

Each visitor who clicks **Connect X** authorizes their own account. Workspace cards stay on the host disk.

## Development

```bash
npm run lint
npm test
npm run build
```

`npm test` covers mode detection, post aggregation, sample-data labeling, and mocked X API v2 success / 401 / 429 responses.

## Contributing

Issues and pull requests are welcome.

1. Fork the repo and create a branch.
2. Keep sample data clearly labeled, and do not add real account exports or credentials.
3. Run `npm run lint`, `npm test`, and `npm run build` before opening a pull request.
4. Describe the user-facing change and how you verified it.

Please do not copy X’s product interface or branding into this project.

## License

MIT. See [LICENSE](LICENSE).
