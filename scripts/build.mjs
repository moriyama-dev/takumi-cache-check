import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const PUBLIC = join(ROOT, 'public');

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

if (!existsSync(join(PUBLIC, 'icons', 'icon128.png'))) {
  const { writeIcons } = await import('./make-icons.mjs');
  writeIcons();
}

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

await build({
  entryPoints: {
    'background/service-worker': join(ROOT, 'src', 'background', 'service-worker.ts'),
    'popup/popup': join(ROOT, 'src', 'popup', 'popup.ts'),
  },
  outdir: DIST,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  // Matches minimum_chrome_version in the manifest.
  target: 'chrome116',
  // Deliberately unminified: the functions in popup/in-page.ts are sent to the
  // page as source text, and a bundler that moves a shared helper out of one
  // of them would break it silently.
  minify: false,
  legalComments: 'none',
  logLevel: 'info',
});

// Finder on macOS drops a .DS_Store into every folder it shows; it must not
// end up in the package.
cpSync(PUBLIC, DIST, {
  recursive: true,
  filter: (source) => basename(source) !== '.DS_Store',
});

// The store rejects a package whose manifest version drifts from the release,
// so package.json stays the single source of truth.
const manifestPath = join(DIST, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
manifest.version = pkg.version;
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

console.log(`built ${pkg.name} ${pkg.version} into dist/`);
