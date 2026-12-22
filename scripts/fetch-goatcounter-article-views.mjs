import fs from 'node:fs';
import path from 'node:path';

const token = process.env.GOATCOUNTER_API_TOKEN;
if (!token) throw new Error('GOATCOUNTER_API_TOKEN is not configured');

const base = 'https://kumarism.goatcounter.com/api/v0';
const output = process.env.GOATCOUNTER_OUTPUT || 'site-src/public/article-views.json';

function tokyoParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', hourCycle: 'h23'
  }).formatToParts(date);
  return Object.fromEntries(parts.filter(p => p.type !== 'literal').map(p => [p.type, p.value]));
}

const now = tokyoParts();
const monthStart = now.year + '-' + now.month + '-01';
const end = now.year + '-' + now.month + '-' + now.day + 'T' + now.hour + ':00:00+09:00';

async function getPathStats(start) {
  const counts = new Map();
  const excluded = new Set();

  for (let page = 0; page < 100; page++) {
    const url = new URL(base + '/stats/hits');
    url.searchParams.set('start', start);
    url.searchParams.set('end', end);
    url.searchParams.set('group', 'day');
    url.searchParams.set('limit', '100');
    for (const id of excluded) url.searchParams.append('exclude_paths', String(id));

    const response = await fetch(url, {
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      throw new Error('GoatCounter API failed: HTTP ' + response.status + ' ' + detail);
    }

    const data = await response.json();
    const hits = Array.isArray(data.hits) ? data.hits : [];
    for (const hit of hits) {
      const match = String(hit.path || '').match(/\/(?:kumarism\/)?articles\/([^/?#]+)(?:\/|$)/);
      if (!match) continue;
      let slug = match[1];
      try { slug = decodeURIComponent(slug); } catch {}
      counts.set(slug, (counts.get(slug) || 0) + Number(hit.count || 0));
    }

    if (!data.more || !hits.length) return counts;
    for (const hit of hits) if (hit.path_id != null) excluded.add(hit.path_id);
    if (excluded.size === 0) return counts;
  }

  throw new Error('GoatCounter path statistics pagination exceeded the safety limit.');
}

const [total, month] = await Promise.all([
  getPathStats('2020-01-01T00:00:00+09:00'),
  getPathStats(monthStart + 'T00:00:00+09:00')
]);

const slugs = new Set([...total.keys(), ...month.keys()]);
const articles = Object.fromEntries([...slugs].map(slug => [slug, {
  total: total.get(slug) || 0,
  month: month.get(slug) || 0
}]));

fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify({
  updatedAt: new Date().toISOString(),
  month: monthStart.slice(0, 7),
  metric: 'unique_visitors',
  articles
}, null, 2) + '\n');

console.log('Generated GoatCounter article visitor statistics for ' + slugs.size + ' article slugs.');
