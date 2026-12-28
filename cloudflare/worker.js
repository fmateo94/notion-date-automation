// Cloudflare Worker: starts the "Daily Notion Date Update" GitHub Actions
// workflow at 1 AM Toronto time, every night.
//
// GitHub's own schedule can start runs late on busy nights. A Cloudflare
// Cron Trigger fires on time and asks GitHub to run the workflow right away
// (a workflow_dispatch event).
//
// Needs one secret on the Worker:
//   GITHUB_TOKEN = fine-grained GitHub token with Actions: Read and write,
//                  limited to fmateo94/notion-date-automation only.
//
// Cron Trigger (UTC): 0 5,6 * * *
// Cloudflare crons run in UTC, and Toronto switches between UTC-5 and UTC-4.
// The Worker fires at both 05:00 and 06:00 UTC and only acts on the one that
// is 1 AM in Toronto, so it stays at 1 AM all year with no edits at the
// daylight-saving changes.

const OWNER = "fmateo94";
const REPO = "notion-date-automation";
const WORKFLOW_FILE = "daily_date_update.yml";
const BRANCH = "main";
const TARGET_HOUR = 1; // 1 AM America/Toronto

function torontoHour(now = new Date()) {
  const hour = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    hour: "numeric",
    hourCycle: "h23",
  }).format(now);
  return Number(hour);
}

async function dispatchWorkflow(env) {
  const url = `https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW_FILE}/dispatches`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "notion-date-automation-worker",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ref: BRANCH }),
  });
  if (!res.ok) {
    // Throwing marks the cron run as failed in the Worker's logs.
    throw new Error(`GitHub dispatch failed: ${res.status} ${await res.text()}`);
  }
  console.log(`Dispatched ${WORKFLOW_FILE} on ${BRANCH} (HTTP ${res.status})`);
}

// Add this function to your existing Worker's `export default { ... }`,
// next to its fetch handler. Do not add a second `export default`.
async function scheduled(event, env, ctx) {
  // A manual test (see README) passes cron=manual and skips the hour check.
  if (event.cron !== "manual" && torontoHour() !== TARGET_HOUR) {
    console.log(`Skipping: it is ${torontoHour()}:00 in Toronto, not ${TARGET_HOUR}:00`);
    return;
  }
  ctx.waitUntil(dispatchWorkflow(env));
}

// Stand-alone version, for a Worker that only does this job.
export default { scheduled };
