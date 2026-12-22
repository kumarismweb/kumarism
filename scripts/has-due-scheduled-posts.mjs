import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] || 'site-src';
const lastDeploy = new Date(process.argv[3] || '1970-01-01T00:00:00Z').getTime();
const now = Date.now();
// If the public source repository has new commits since the last Pages deploy,
// rebuild even when an article uses a backdated publication date. This is the
// hourly fallback when repository_dispatch credentials are unavailable.
import { execFileSync } from 'node:child_process';
let sourceChanged = false;
try {
  const latestSourceCommit = Number(execFileSync('git', ['-C', root, 'log', '-1', '--format=%ct'], { encoding: 'utf8' }).trim()) * 1000;
  sourceChanged = Number.isFinite(latestSourceCommit) && latestSourceCommit > lastDeploy;
} catch (error) {
  console.warn('Could not compare source revision with the last deployment:', error.message);
}
if (sourceChanged) console.log('Public source repository changed since the last Pages deployment.');
const postsDir = path.join(root, 'src/content/posts');
const scalar = (value) => {
  const v = value.trim();
  if (v.startsWith('"')) { try { return JSON.parse(v); } catch {} }
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1);
  if (v === 'true') return true;
  if (v === 'false') return false;
  return v;
};
const analyticsEnabled = process.env.GOATCOUNTER_ENABLED === 'true';
const analyticsStale = analyticsEnabled && (!Number.isFinite(lastDeploy) || now - lastDeploy >= 24 * 60 * 60 * 1000);
if (analyticsStale) console.log('GoatCounter article visitor data is due for its daily refresh.');
let due = sourceChanged || analyticsStale;
for (const name of fs.readdirSync(postsDir).filter(n => n.endsWith('.md'))) {
  const raw = fs.readFileSync(path.join(postsDir, name), 'utf8');
  const match = raw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/);
  if (!match) continue;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) fields[line.slice(0, i).trim()] = scalar(line.slice(i + 1));
  }
  if (fields.draft === true) continue;
  const publishedAt = new Date(fields.publishedAt).getTime();
  if (Number.isFinite(publishedAt) && publishedAt > lastDeploy && publishedAt <= now) {
    due = true;
    console.log('Scheduled post is due: ' + (fields.slug || name));
    break;
  }
}
fs.appendFileSync(process.env.GITHUB_OUTPUT, 'due=' + due + '\n');
console.log('due=' + due);
