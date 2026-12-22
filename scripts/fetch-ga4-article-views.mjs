import fs from 'node:fs';
import crypto from 'node:crypto';

const raw = process.env.GA4_SERVICE_ACCOUNT_JSON;
const output = process.env.GA4_OUTPUT || 'site-src/public/article-views.json';
if (!raw) throw new Error('GA4_SERVICE_ACCOUNT_JSON is not configured');
const account = JSON.parse(raw);
if (!account.client_email || !account.private_key) throw new Error('Service account JSON is missing client_email or private_key');

const b64url = value => Buffer.from(value).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
const claims = b64url(JSON.stringify({
  iss: account.client_email,
  scope: 'https://www.googleapis.com/auth/analytics.readonly',
  aud: 'https://oauth2.googleapis.com/token',
  iat: now,
  exp: now + 3600
}));
const unsigned = header + '.' + claims;
const signature = crypto.sign('RSA-SHA256', Buffer.from(unsigned), account.private_key).toString('base64url');
const assertion = unsigned + '.' + signature;
const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })
});
if (!tokenResponse.ok) throw new Error('Google OAuth token request failed: HTTP ' + tokenResponse.status);
const { access_token: accessToken } = await tokenResponse.json();
const propertyId = process.env.GA4_PROPERTY_ID || '571255525';
const today = new Date();
const monthStart = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-01';
const date = today.toISOString().slice(0, 10);

async function report(startDate) {
  const response = await fetch('https://analyticsdata.googleapis.com/v1beta/properties/' + propertyId + ':runReport', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + accessToken, 'content-type': 'application/json' },
    body: JSON.stringify({
      dateRanges: [{ startDate, endDate: 'today' }],
      dimensions: [{ name: 'pagePath' }],
      metrics: [{ name: 'screenPageViews' }],
      dimensionFilter: {
        filter: {
          fieldName: 'pagePath',
          stringFilter: { matchType: 'BEGINS_WITH', value: '/articles/' }
        }
      },
      limit: 100000
    })
  });
  if (!response.ok) throw new Error('GA4 Data API failed: HTTP ' + response.status + ' ' + (await response.text()).slice(0, 1000));
  const data = await response.json();
  const result = new Map();
  for (const row of data.rows || []) {
    const path = row.dimensionValues?.[0]?.value || '';
    const match = path.match(/\\/articles\\/([^/?#]+)(?:\\/|$)/);
    if (!match) continue;
    const count = Number(row.metricValues?.[0]?.value || 0);
    result.set(match[1], (result.get(match[1]) || 0) + count);
  }
  return result;
}
const [total, month] = await Promise.all([report('2020-01-01'), report(monthStart)]);
const slugs = new Set([...total.keys(), ...month.keys()]);
const articles = Object.fromEntries([...slugs].map(slug => [slug, {
  total: total.get(slug) || 0,
  month: month.get(slug) || 0
}]));
fs.mkdirSync(new URL('../', 'file://' + process.cwd() + '/'), { recursive: true });
fs.mkdirSync(output.slice(0, output.lastIndexOf('/')), { recursive: true });
fs.writeFileSync(output, JSON.stringify({ updatedAt: new Date().toISOString(), month: monthStart.slice(0, 7), articles }, null, 2) + '\\n');
console.log('Generated GA4 article views for ' + slugs.size + ' article slugs.');
