import fs from 'node:fs';
import path from 'node:path';

const sourceRoot = process.argv[2] || 'site-src';
const postsDir = path.join(sourceRoot, process.env.EDITOR_POSTS_DIR || 'src/content/posts');
const publicDir = path.join(sourceRoot, 'public');

function scalar(value) {
  const v = value.trim();
  if (v.startsWith('[') || v.startsWith('{')) { try { return JSON.parse(v); } catch {} }
  if (v.startsWith('"')) {
    try { return JSON.parse(v); } catch {}
  }
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  if (v === 'true') return true;
  if (v === 'false') return false;
  return v;
}

function frontmatter(raw) {
  const match = raw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  const fields = {};
  if (!match) return fields;
  for (const line of match[1].split(/\r?\n/)) {
    const separator = line.indexOf(':');
    if (separator < 1) continue;
    fields[line.slice(0, separator).trim()] = scalar(line.slice(separator + 1));
  }
  return fields;
}

const posts = fs.readdirSync(postsDir)
  .filter(name => name.endsWith('.md'))
  .map(name => {
    const fields = frontmatter(fs.readFileSync(path.join(postsDir, name), 'utf8'));
    return {
      title: fields.title || '',
      slug: fields.slug || name.slice(0, -3),
      description: fields.description || '',
      area: fields.area || fields.category || '熊本県内全域',
      genres: Array.isArray(fields.genres) ? fields.genres : [],
      publishedAt: fields.publishedAt || '',
      thumbnail: fields.thumbnail || '',
      draft: fields.draft === true
    };
  })
  .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));

fs.mkdirSync(publicDir, { recursive: true });
fs.writeFileSync(path.join(publicDir, 'editor-posts.json'), JSON.stringify(posts));
console.log(`Generated editor index for ${posts.length} posts`);

function collectImages(directory, root = publicDir) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return collectImages(fullPath, root);
    if (!/\.(jpe?g|png|gif|webp|avif)$/i.test(entry.name)) return [];
    return [{
      path: '/' + path.relative(root, fullPath).split(path.sep).join('/'),
      name: entry.name,
      size: fs.statSync(fullPath).size
    }];
  });
}
const media = collectImages(path.join(publicDir, 'images'))
  .sort((a, b) => a.path.localeCompare(b.path, 'ja'));
fs.writeFileSync(path.join(publicDir, 'media-library.json'), JSON.stringify(media));
console.log(`Generated media library for ${media.length} images`);
