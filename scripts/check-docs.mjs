// Checks the documentation: relative links, headings they point to, and requirement IDs.
// No dependencies, so it runs before the project has any.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? '.');
const skip = new Set(['node_modules', '.git', 'dist', 'dist-demo', 'coverage']);
const errors = new Set();

function markdownFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (skip.has(entry.name)) return [];
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.name.endsWith('.md') ? [path] : [];
  });
}

const withoutBlocks = (text) => text.replace(/^```[\s\S]*?^```/gm, '');
const withoutCode = (text) => withoutBlocks(text).replace(/`[^`\n]*`/g, '');

// The same rule as GitHub: lower case, no punctuation, spaces become hyphens.
function anchors(text) {
  const seen = new Map();
  const slugs = new Set();
  for (const [, title] of withoutBlocks(text).matchAll(/^#{1,6} (.+)$/gm)) {
    const slug = title
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .trim()
      .replace(/\s/g, '-');
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    slugs.add(count ? `${slug}-${count}` : slug);
  }
  return slugs;
}

const files = markdownFiles(root).map((path) => ({
  path,
  name: relative(root, path),
  text: readFileSync(path, 'utf8'),
}));

for (const { path, name, text } of files) {
  for (const [, target] of withoutCode(text).matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z][a-z+.-]*:/i.test(target)) continue;
    const [file, anchor] = target.split('#');
    const goal = file ? resolve(dirname(path), decodeURIComponent(file)) : path;
    if (!existsSync(goal)) {
      errors.add(`${name}: ${target} does not exist`);
    } else if (
      anchor &&
      statSync(goal).isFile() &&
      !anchors(readFileSync(goal, 'utf8')).has(anchor)
    ) {
      errors.add(`${name}: ${target} has no such heading`);
    }
  }
}

const spec = readFileSync(join(root, 'docs/spec.md'), 'utf8');
const known = new Set();
for (const [, id] of spec.matchAll(/^\| ([A-Z][A-Z0-9]*-\d+) \|/gm)) {
  if (known.has(id)) errors.add(`docs/spec.md: ${id} exists twice`);
  known.add(id);
}
if (known.size === 0) {
  errors.add('docs/spec.md: no requirements found');
} else {
  const prefixes = [...new Set([...known].map((id) => id.replace(/-\d+$/, '')))].join('|');
  for (const { name, text } of files) {
    for (const [id] of text.matchAll(new RegExp(`\\b(?:${prefixes})-\\d+\\b`, 'g'))) {
      if (!known.has(id)) errors.add(`${name}: ${id} is not in docs/spec.md`);
    }
  }
}

for (const error of errors) console.error(error);
console.log(`${files.length} files, ${known.size} requirements, ${errors.size} problems`);
process.exit(errors.size ? 1 : 0);
