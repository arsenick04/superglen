import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Build id: git short hash + timestamp (unique per build). */
export function makeBuildId() {
  let hash = 'nogit';
  try {
    hash = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || hash;
  } catch {
    // not a git checkout
  }
  const t = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  return `${hash}-${t}`;
}

/**
 * Build id guard: emits `version.json` ({ "id": "<build id>" }) into dist/, stamps `dist/sw.js` with the build id
 * plus content-hashed core & lazy level chunk manifests so PWA offline caches persist unchanged vendor chunks across
 * deploys and prune stale chunks cleanly, and serves `version.json` in dev (see src/core/VersionGuard.ts).
 */
export function versionPlugin(id) {
  const body = JSON.stringify({ id });
  return {
    name: 'superglen-version',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0];
        if (!url.endsWith('/version.json')) return next();
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(body);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: body });
    },
    writeBundle(opts, bundle) {
      const dir = opts.dir ?? 'dist';
      const sw = path.join(dir, 'sw.js');
      if (!fs.existsSync(sw)) return;
      const core = [];
      const levels = [];
      for (const fileName of Object.keys(bundle ?? {})) {
        if (!/^assets\/.*\.(?:js|css)$/i.test(fileName)) continue;
        const rel = `./${fileName}`;
        if (/^assets\/(?:index-|vendor-|quiz-data-)/i.test(fileName)) core.push(rel);
        else levels.push(rel);
      }
      core.sort();
      levels.sort();
      const stamped = fs
        .readFileSync(sw, 'utf8')
        .replaceAll('__BUILD_ID__', id)
        .replace('/*__CORE_ASSETS__*/[]', JSON.stringify(core))
        .replace('/*__LEVEL_CHUNKS__*/[]', JSON.stringify(levels));
      fs.writeFileSync(sw, stamped);
    },
  };
}
