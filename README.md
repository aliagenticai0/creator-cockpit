# Creator Cockpit

Creator Cockpit is an open-source, self-hostable dashboard for X creators. Clone the repo, add your own X API credentials, and run a private overview of followers, posts, impressions, engagements, and a local content pipeline.

No hosted account is required. If you start the app with no credentials, it opens in a clearly labeled **sample-data** mode so you can try the full layout immediately.

![Creator Cockpit demo dashboard](docs/screenshots/demo-overview.png)

![Creator Cockpit content pipeline](docs/screenshots/demo-pipeline.png)

![Creator Cockpit analytics breakdown](docs/screenshots/demo-analytics.png)

![Creator Cockpit bot activity, inbox, and calendar](docs/screenshots/demo-live-panels.png)

![Creator Cockpit team, goals, and top posts](docs/screenshots/demo-team-goals.png)

## Features

- White app layout with an icon sidebar, search, live/sample indicator, last-updated time, and the connected @username in the top-right corner
- Four KPI cards: impressions today, new followers, ideas generated, and posts scheduled
- Area chart with impressions, engagement, follows, and unfollows, plus 7 / 14 / 30 day ranges
- Engagement breakdown inside the graph, with the four KPI cards directly underneath. Live demographics stay empty because X API v2 does not return them
- Filterable activity feed (All / Posts / Replies) plus a top-posts list
- Kanban content pipeline: Queue, Working, Ready, Approve, Scheduled — drag and drop, add cards, progress, and local persistence
- Icon sidebar for the main sections
- Live bot-activity feed, week content calendar, and idea inbox / swipe file
- Configurable team panel (names and roles) stored on disk
- Follower goal with a progress bar, also stored locally
- Dynamically changing dashboard: sample mode simulates live movement; live mode polls for fresh X reads
- Pause / Resume control for the live updates
- Official X API v2 reads using **your** credentials
- Response caching, rate-limit handling, and empty states instead of invented live numbers
- Sample-data mode with no credentials

## Quick start

Requirements: Node.js 20.9 or newer.

```bash
git clone https://github.com/aliagenticai0/creator-cockpit.git
cd creator-cockpit
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). With empty credentials the dashboard runs in sample-data mode.

To use a production build:

```bash
npm run build
npm start
```

## How to get X API credentials

1. Create a project and app in the [X Developer Console](https://developer.x.com/en/portal/dashboard).
2. Enable OAuth and generate keys for the access level your app has. Read-only dashboard use needs permission to read users and posts.
3. Choose one auth option:

**App-only Bearer Token (simplest read-only setup)**  
Copy the Bearer Token and the handle you want to read.

**OAuth 2.0 user access token**  
Generate a user token with `tweet.read` and `users.read`. Creator Cockpit will call `GET /2/users/me`.

**OAuth 1.0a user context**  
Use the API key, API secret, access token, and access token secret from the app’s Keys and tokens page.

X API access, pricing, and rate limits are controlled by X and can change. Check the current docs at [https://docs.x.com](https://docs.x.com) before relying on a specific plan.

## Environment variables

Copy `.env.example` to `.env.local`.

| Variable | Purpose |
| --- | --- |
| `X_BEARER_TOKEN` | App-only Bearer Token |
| `X_USERNAME` | Handle to read when using a Bearer Token (no `@`) |
| `X_ACCESS_TOKEN` | OAuth 2.0 user token, or the OAuth 1.0a access token |
| `X_API_KEY` | OAuth 1.0a API key |
| `X_API_SECRET` | OAuth 1.0a API secret |
| `X_ACCESS_TOKEN_SECRET` | OAuth 1.0a access token secret |
| `CREATOR_COCKPIT_DEMO` | Set to `true` to force sample-data mode |
| `CREATOR_COCKPIT_TZ` | IANA timezone for grouping posts by day |
| `CREATOR_COCKPIT_CACHE_TTL_SECONDS` | Cache lifetime for successful X reads (default `600`) |
| `CREATOR_COCKPIT_DATA_DIR` | Directory for local JSON storage (default `./data`) |

Live mode starts when credentials are present and `CREATOR_COCKPIT_DEMO` is not set. A Bearer Token also needs `X_USERNAME`. If a live read fails, the dashboard shows the error and empty metrics. It does not fill the gap with sample numbers.

## What is stored locally

The `data/` directory (gitignored) keeps:

- `workspace.json` — pipeline cards, calendar slots, idea inbox, team members, and goals
- `followers.json` — daily follower snapshots, because the posts API does not return follower history
- `cache-dashboard.json` — the last successful X response

Delete `data/` to reset local state.

## Deployment notes

Creator Cockpit is a Next.js app. Any host that can run Node.js can serve it:

- Set the environment variables on the host. Do not commit `.env.local`.
- Persist the `data/` directory if you want pipeline cards, goals, and the team list to survive restarts.
- The process needs outbound HTTPS access to `api.x.com`.
- Keep the app private. It uses your X credentials on the server and does not include its own login screen.

This repository is meant to be cloned and run by the account owner. It is not a multi-tenant SaaS.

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
