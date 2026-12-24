// First step of every run: ask for one job. Costs a few seconds when idle.
// The job's text is written to a private file, never to the public log.
import fs from 'node:fs';
import { call } from './api.mjs';

const { job, reports = [], auto_publish = false, skills = [], library = [], files = [], others = [] } = await call('claim', { slot: Number(process.env.SLOT) || 1 });
if (job) {
  fs.writeFileSync(process.env.JOB_FILE, JSON.stringify({ job, reports, auto_publish, skills, library, files, others }));
  // Links to private files must not appear in the public log.
  for (const f of files) console.log(`::add-mask::${f.url}`);
  console.log(`job ${job.id} (${job.kind}, ${job.agent}, try ${job.attempts})`);
} else console.log('nothing to do');
fs.appendFileSync(process.env.GITHUB_OUTPUT, `job_id=${job?.id || ''}\nneeds_maps=${reports.some((r) => r.stack) && !job?.approved && !job?.rebase}\n`);
