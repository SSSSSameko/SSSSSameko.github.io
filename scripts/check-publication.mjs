import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const rootFiles = new Set([
  '.gitattributes', '.gitignore', '.github/workflows/pages.yml', 'docs/CHANGELOG.md',
  'index.html', 'LICENSE', 'package.json', 'package-lock.json', 'README.md',
  'THIRD_PARTY_NOTICES.md', 'vite.config.mjs',
]);
const scripts = new Set([
  'check-legal-config.mjs', 'check-publication.mjs', 'check-release.mjs', 'check-site.mjs',
  'generate-third-party-notices.mjs', 'playwright-browser.mjs', 'release-info.mjs',
]);
const assets = new Set([
  'apple-touch-icon.png', 'avatar-96.webp', 'config.js', 'favicon-192.png', 'favicon-32.png',
  'favicon-512.png', 'robots.txt', 'site.webmanifest', 'third-party-notices.txt',
]);
const imported = new Set();
function visit(file) {
  if (imported.has(file)) return;
  imported.add(file);
  const source = readFileSync(file, 'utf8');
  const imports = /(?:\bfrom\s*|\bimport\s*\(?\s*|@import\s*)['"](\.[^'"]+)['"]/g;
  for (const [, specifier] of source.matchAll(imports)) {
    visit(path.posix.join(path.posix.dirname(file), specifier));
  }
}
visit('src/main.jsx');
for (const name of tracked) {
  if (rootFiles.has(name) || imported.has(name)) continue;
  if (name.startsWith('scripts/') && scripts.has(name.slice(8))) continue;
  if (name.startsWith('static/') && assets.has(name.slice(7))) continue;
  if (name.endsWith('.test.js') && imported.has(name.replace(/\.test\.js$/, '.js'))) continue;
  throw new Error(`Review before publishing: ${name}`);
}

const privateKey = /-----BEGIN (?:OPENSSH |RSA |EC |DSA |ENCRYPTED )?PRIVATE KEY-----/;
const accessToken = /\b(?:github_pat_[A-Za-z0-9_]{30,}|gh[pousr]_[A-Za-z0-9]{24,}|AKIA[0-9A-Z]{16})\b/;
function checkText(file) {
  if (/\.(?:png|webp)$/.test(file)) return;
  const content = readFileSync(file, 'utf8');
  if (privateKey.test(content) || accessToken.test(content)) throw new Error(`Credential in ${file}`);
}
tracked.forEach(checkText);
for (const name of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (!name.isFile()) continue;
  const file = path.join(name.parentPath ?? name.path, name.name);
  const relative = path.relative('dist', file).split(path.sep).join('/');
  if (!(assets.has(relative) || relative === 'index.html' || /^assets\/[\w.-]+\.(?:css|js)$/.test(relative))) {
    throw new Error(`Unexpected build output: ${relative}`);
  }
  checkText(file);
}
console.log(`Reviewed ${tracked.length} tracked files and the website build.`);
