// Hands one job to the worker that runs outside Actions: the job becomes a
// GitHub issue, that worker answers with a pull request, and the admin reviews
// it there. Nothing here edits a file. Without a token the job stays queued and
// is claimed by the Actions specialist as usual, so a missing secret cannot
// strand a job.
import { REPO, patch, rows, secret } from "./core.ts";
import { isAgent, ROSTER } from "./policy.js";

const LIMIT = 6000;

export async function bridge(jobId: string) {
  const [job] = await rows(`agent_jobs?id=eq.${encodeURIComponent(jobId)}&select=*`);
  if (!job) return { skipped: "no_job" };
  if (job.worker !== "openhands") return { skipped: "other_worker" };
  if (job.issue_number) return { skipped: "already_bridged", issue: job.issue_number };

  const token = await secret("github_actions_token");
  if (!token) return { skipped: "no_token" };

  const scope = (isAgent(job.agent) && ROSTER[job.agent]?.scope) || "the whole site";
  const lines = [
    `Site team job \`${job.id}\` (${job.kind || "change"}, specialist: ${job.agent}).`,
    "",
    "**What the admin asked for**",
    "",
    String(job.request || job.title || "").slice(0, LIMIT),
    "",
    `**Where it belongs:** ${scope}`,
    `**Site:** https://lordzsx.github.io — React + Vite in \`src/\`, Arabic first.`,
  ];
  if (job.fingerprint) {
    lines.push(
      "",
      `**Reported failure:** fingerprint \`${job.fingerprint}\`.`,
      "The matching rows in `app_error_reports` hold the stack, the route and the version.",
    );
  }
  if (Array.isArray(job.skills) && job.skills.length) {
    lines.push("", `**Skills the team attached:** ${job.skills.join(", ")}`);
  }
  lines.push(
    "",
    "Open one pull request against `main`. Do not push to `main` directly.",
    "Say in the pull request what changed and how it was checked.",
  );

  const r = await fetch(`https://api.github.com/repos/${REPO}/issues`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "my-zord-site-agents",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title: String(job.title || "Site change").slice(0, 120),
      body: lines.join("\n"),
    }),
  });
  if (!r.ok) {
    console.warn("bridge failed", r.status);
    return { error: `github_${r.status}` };
  }
  const issue = await r.json();
  await patch(`agent_jobs?id=eq.${encodeURIComponent(job.id)}`, { issue_number: issue.number });
  return { ok: true, issue: issue.number };
}
