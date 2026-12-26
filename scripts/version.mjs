// Zero-dependency SemVer 2.0.0 bump helper.
// Usage:
//   node scripts/version.mjs <patch|minor|major|prerelease|x.y.z[-pre]> [--no-build]
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const pkgPath = path.join(rootDir, 'package.json');

const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

const args = process.argv.slice(2);
const noBuild = args.includes('--no-build');
const target = args.find((a) => !a.startsWith('--'));

if (!target) {
  console.error('Usage: node scripts/version.mjs <patch|minor|major|prerelease|x.y.z> [--no-build]');
  process.exit(1);
}

const rawPkg = fs.readFileSync(pkgPath, 'utf8');
const pkg = JSON.parse(rawPkg);
const current = String(pkg.version || '0.0.0');
const match = SEMVER_RE.exec(current);

if (!match) {
  console.error(`Current package.json version "${current}" is not valid SemVer 2.0.0.`);
  process.exit(1);
}

let major = Number(match[1]);
let minor = Number(match[2]);
let patch = Number(match[3]);
let pre = match[4] || '';
let next = '';

if (target === 'major') {
  next = `${major + 1}.0.0`;
} else if (target === 'minor') {
  next = `${major}.${minor + 1}.0`;
} else if (target === 'patch') {
  next = `${major}.${minor}.${patch + 1}`;
} else if (target === 'prerelease') {
  if (pre) {
    const parts = pre.split('.');
    const last = parts[parts.length - 1];
    if (/^\d+$/.test(last)) {
      parts[parts.length - 1] = String(Number(last) + 1);
      pre = parts.join('.');
    } else {
      pre = `${pre}.1`;
    }
    next = `${major}.${minor}.${patch}-${pre}`;
  } else {
    next = `${major}.${minor}.${patch + 1}-alpha.0`;
  }
} else if (SEMVER_RE.test(target)) {
  next = target;
} else {
  console.error(`Invalid bump target "${target}". Expected patch, minor, major, prerelease, or valid SemVer.`);
  process.exit(1);
}

pkg.version = next;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
console.log(`[version] ${current} -> ${next}`);

if (!noBuild) {
  console.log('[version] Running npm run build to regenerate root index.html...');
  execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
}

console.log(`[version] Done. Update CHANGELOG.md and optionally run: git tag v${next}`);
