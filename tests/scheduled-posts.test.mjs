import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const script = path.resolve(import.meta.dirname, '../scripts/has-due-scheduled-posts.mjs');

function fixture(posts, commitAgeMs = 2 * 60 * 60 * 1000) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kumarism-schedule-test-'));
  const postsDir = path.join(root, 'src/content/posts');
  fs.writeFileSync(path.join(root, 'fixture.txt'), 'fixture');
  fs.mkdirSync(postsDir, { recursive: true });
  for (const [name, frontmatter] of Object.entries(posts)) {
    fs.writeFileSync(path.join(postsDir, name), '---\n' + frontmatter + '\n---\n\n本文\n');
  }
  const git = (args, env = {}) => {
    const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', env: { ...process.env, ...env } });
    assert.equal(result.status, 0, result.stderr);
  };
  git(['init', '-q']);
  git(['config', 'user.name', 'Kumarism Tests']);
  git(['config', 'user.email', 'tests@example.invalid']);
  git(['add', '.']);
  const commitDate = new Date(Date.now() - commitAgeMs).toISOString();
  git(['commit', '-q', '-m', 'fixture'], { GIT_AUTHOR_DATE: commitDate, GIT_COMMITTER_DATE: commitDate });
  return root;
}

function run(posts, lastDeployAgeMs = 60 * 60 * 1000, commitAgeMs) {
  const root = fixture(posts, commitAgeMs);
  const output = path.join(root, 'github-output.txt');
  const lastDeploy = new Date(Date.now() - lastDeployAgeMs).toISOString();
  const result = spawnSync(process.execPath, [script, root, lastDeploy], {
    encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: output }
  });
  try {
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return { stdout: result.stdout, output: fs.readFileSync(output, 'utf8') };
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

test('does not trigger a build for an old publication date', () => {
  const date = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  assert.match(run({ 'old.md': 'slug: "old"\npublishedAt: "' + date + '"\ndraft: false' }).output, /due=false/);
});

test('triggers a build when a scheduled post becomes due after the last deployment', () => {
  const date = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const result = run({ 'due.md': 'slug: "due"\npublishedAt: "' + date + '"\ndraft: false' });
  assert.match(result.output, /due=true/);
  assert.match(result.stdout, /Scheduled post is due: due/);
});

test('does not publish a due post while it is still a draft', () => {
  const date = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  assert.match(run({ 'draft.md': 'slug: "draft"\npublishedAt: "' + date + '"\ndraft: true' }).output, /due=false/);
});

test('does not trigger a build for a future publication time', () => {
  const date = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  assert.match(run({ 'future.md': 'slug: "future"\npublishedAt: "' + date + '"\ndraft: false' }).output, /due=false/);
});

test('triggers a build when the public source repository changed after deployment', () => {
  const result = run({}, 60 * 60 * 1000, 30 * 60 * 1000);
  assert.match(result.output, /due=true/);
  assert.match(result.stdout, /Public source repository changed/);
});