# On-time 1 AM trigger from Cloudflare

GitHub's scheduled runs can start late. This Worker code makes Cloudflare
start the **Daily Notion Date Update** workflow at 1 AM Toronto time, using
GitHub's `workflow_dispatch` API. The workflow already accepts
`workflow_dispatch`, so nothing else in the repo has to change.

## 1. Make a GitHub token

GitHub > Settings > Developer settings > Personal access tokens >
**Fine-grained tokens** > Generate new token.

- **Repository access:** Only select repositories > `notion-date-automation`
- **Permissions:** Repository permissions > **Actions: Read and write**
  (Metadata: Read-only is added by itself)
- **Expiration:** pick one you'll remember. When it expires the nightly
  trigger stops, so put a reminder a few days before.

Copy the token. Don't put it in any file in this repo.

## 2. Add the code to your Worker

**Deploying straight from this repo** (Workers & Pages > Import a
repository, root directory `cloudflare`): nothing to copy.
`cloudflare/wrangler.toml` points to `worker.js` and sets the schedule. Its
`name` must match the Worker's name in Cloudflare.

**Adding it to a Worker you already have:** in `worker.js`, copy the constants and the `torontoHour`, `dispatchWorkflow`
and `scheduled` functions into your existing Worker. Then add `scheduled`
to its export, next to `fetch`:

```js
export default {
  async fetch(request, env, ctx) { /* your existing code */ },
  scheduled,
};
```

## 3. Add the secret and the schedule

**In the Cloudflare dashboard:** Workers & Pages > your Worker >
Settings >

- **Variables and Secrets** > Add > type **Secret**, name `GITHUB_TOKEN`,
  paste the token.
- **Trigger events** (Cron Triggers) > Add > Cron expression
  `0 5,6 * * *`.

**Or with wrangler:**

```sh
npx wrangler secret put GITHUB_TOKEN
```

The schedule is already in `cloudflare/wrangler.toml`, so a deploy from this
repo sets it. If you copy the code into a different Worker, copy the
`[triggers]` block into that Worker's own `wrangler.toml`.

The cron is in UTC on purpose. It fires at 05:00 and 06:00 UTC, and the
code only acts on the one that is 1 AM in Toronto, so daylight saving
needs no change.

## 4. Deploy

Dashboard: Save and deploy. Wrangler: `npx wrangler deploy`.

## 5. Test

Easiest: wait for the next night, then check the repo's **Actions** tab
for a run of *Daily Notion Date Update* with the event **workflow_dispatch**
starting a minute or so after 1:00 AM. The Worker's **Logs** tab shows
`Dispatched daily_date_update.yml` (or the GitHub error if the token is
wrong).

To test now with wrangler: put `GITHUB_TOKEN=...` in a `.dev.vars` file
(never commit it), run `npx wrangler dev --test-scheduled`, then in another
terminal:

```sh
curl "http://localhost:8787/__scheduled?cron=manual"
```

A new workflow_dispatch run should appear in the Actions tab within a few
seconds. Note that this really runs the date update.

### Check the deployed Worker

Open the Worker's URL with `/status` on the end (Workers & Pages > your
Worker shows the URL, ending in `workers.dev`). It shows:

- `"token_saved": true` if the GITHUB_TOKEN secret is on the Worker
- `"github_status": 200` if GitHub accepts the token for this workflow
  (401 means wrong or expired, 403 or 404 means missing access)

It never shows the token and never starts a run.

## 6. After it works

Once a Worker-started run has gone through, the `schedule:` block in
`.github/workflows/daily_date_update.yml` can be removed so the script
doesn't run twice a night. The "Keep repo alive" step only exists to stop
GitHub from switching off the schedule after 60 quiet days, so it can go
at the same time.
