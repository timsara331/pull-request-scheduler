# PRR — GitHub PR Reviewer

A local tool for reviewing GitHub pull requests across all your repos and scheduling auto-merges once approval and CI conditions are met.

- **Web UI** at `http://localhost:3847` — browse PRs, view diffs, schedule merges
- **CLI** — all the same actions from the terminal
- **Scheduler** — runs inside the web server; checks every minute and merges when conditions are met

---

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Create a GitHub OAuth App

1. Go to https://github.com/settings/developers → **New OAuth App**
2. Fill in:
   - **Application name**: PRR (or anything you like)
   - **Homepage URL**: `http://localhost:3847`
   - **Authorization callback URL**: `http://localhost:3847/auth/callback`
3. Click **Register application**
4. On the next page, scroll down and enable **Device Flow**
5. Copy the **Client ID**

### 3. Configure your environment

```bash
cp .env.example .env
```

Open `.env` and set your Client ID:

```
GITHUB_CLIENT_ID=your_client_id_here
```

### 4. Build

```bash
npm run build
```

### 5. Authenticate

The first time you run any command, a browser window will open to `https://github.com/login/device`. Enter the code shown in your terminal and click **Authorize**.

The token is cached at `~/.config/prr/token.json` — you won't be prompted again until it expires.

> **Org SSO**: If your GitHub org uses SAML SSO, go to  
> `https://github.com/settings/connections/applications/<your-client-id>`  
> and click **Grant** next to your org after authorizing.

---

## Running the app

### Web UI (recommended)

```bash
node dist/index.js web
```

Opens `http://localhost:3847` in your browser. The merge scheduler runs automatically inside the same process — no separate daemon needed.

### Install globally for shorter commands

```bash
npm install -g .
prr web
```

---

## CLI Commands

All commands authenticate automatically on first run.

### `prr list`

List all open pull requests you authored or are involved in, across all repos.

```
prr list
```

### `prr review <owner/repo#number>`

Show diff, reviews, CI checks, and comments for a specific PR in the terminal.

```
prr review timsara331/my-repo#42
```

### `prr schedule <owner/repo#number> <datetime>`

Schedule a PR to be automatically merged at a specific time. The merge only fires if all configured conditions are met at that time.

```
prr schedule timsara331/my-repo#42 2025-06-15T09:00:00
```

**Options:**

| Flag | Default | Description |
|------|---------|-------------|
| `-m, --method <method>` | `merge` | Merge method: `merge`, `squash`, or `rebase` |
| `-a, --approvals <n>` | `1` | Minimum number of approvals required |
| `--no-checks` | — | Skip the CI checks requirement |

```bash
# Squash merge with no approval or CI requirements
prr schedule timsara331/my-repo#42 2025-06-15T09:00:00 --method squash --approvals 0 --no-checks
```

> The datetime must be in ISO 8601 format: `YYYY-MM-DDTHH:MM:SS`  
> Times are interpreted as your local timezone.

### `prr status`

Show all scheduled merges and their current status.

```
prr status
```

Filter by status:

```bash
prr status --filter pending
prr status --filter merged
prr status --filter failed
prr status --filter cancelled
```

### `prr cancel <id>`

Cancel a pending scheduled merge. The ID is shown in `prr status` (first 8 characters are enough if unique).

```
prr cancel 314bcfe7
```

### `prr daemon`

Run the merge scheduler as a standalone background process (alternative to `prr web` if you only want the scheduler without the UI).

```
prr daemon
```

The daemon checks every minute for due schedules and merges PRs that meet all conditions. Logs to stdout.

### `prr web`

Start the web UI and open it in your browser. The scheduler runs inside this process automatically.

```
prr web
prr web --port 4000   # custom port
```

---

## Scheduled merge conditions

When a scheduled merge fires, the engine re-checks all conditions fresh from the GitHub API before merging:

| Condition | What is checked |
|-----------|----------------|
| PR is open | The PR hasn't already been merged or closed |
| Not a draft | Draft PRs are skipped |
| Min approvals | At least N approving reviews with no outstanding change requests |
| All CI checks pass | Every check run is `completed` with `success` or `skipped` conclusion |
| No merge conflicts | GitHub reports the PR as mergeable |

If any condition fails at merge time, the schedule is marked **failed** with a reason — it will not retry automatically. You can create a new schedule if needed.

---

## Project structure

```
src/
├── auth/          GitHub OAuth Device Flow, token cache
├── github/        PR listing, PR detail, merge validation + execution
├── scheduler/     SQLite store, node-cron daemon engine
├── commands/      CLI command handlers
└── web/           Express server, API routes, browser UI (index.html)
data/              SQLite database (created at runtime, gitignored)
dist/              Compiled output (gitignored)
```

---

## Development

Run without building (uses `tsx` to run TypeScript directly):

```bash
npm run dev -- web
npm run dev -- list
```

Rebuild after making changes:

```bash
npm run build
```
