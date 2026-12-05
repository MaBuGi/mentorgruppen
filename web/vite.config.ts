import { defineConfig, type Plugin } from 'vite';
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Uden VITE_MOCK=1 erstattes src/mock.ts af en tom stub, så hverken PGlite eller seed.sql (med svarene) kommer med i bygget.
function noMock(): Plugin {
  return {
    name: 'no-mock',
    enforce: 'pre',
    resolveId(id) {
      return process.env.VITE_MOCK !== '1' && /(^|\/)mock$/.test(id) ? '\0no-mock' : null;
    },
    load(id) {
      return id === '\0no-mock' ? 'export function mockApi() { throw new Error("mock er ikke med i dette bygge"); }' : null;
    },
  };
}

// Kun i dev:mock: Runde 2-videoerne i ../media/runde2 (gitignored) serveres som ./r2-media/<slug>/<opgave|loesning>.mp4,
// og ./r2-media/index.json lister dem. I det rigtige bygge kommer de fra den private bucket 'r2_media' (signerede links),
// så de hverken ligger i web/public eller i bygget.
function mockMedia(): Plugin {
  const dir = fileURLToPath(new URL('../media/runde2', import.meta.url));
  return {
    name: 'mock-r2-media',
    apply: 'serve',
    configureServer(server) {
      if (process.env.VITE_MOCK !== '1') return;
      server.middlewares.use('/r2-media', (req, res, next) => {
        const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
        if (url === '/index.json') {
          const list = existsSync(dir) ? readdirSync(dir).flatMap((slug) =>
            slug === 'koncept'
              // Koncept-videoer: koncept/<id>/<navn>.mp4
              ? readdirSync(join(dir, slug)).flatMap((id) => readdirSync(join(dir, slug, id)).filter((f) => f.endsWith('.mp4')).map((f) => `koncept/${id}/${f}`))
              : readdirSync(join(dir, slug)).filter((f) => /^(opgave|loesning(_\d\d)?)\.mp4$/.test(f)).map((f) => `${slug}/${f}`)) : [];
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(list));
          return;
        }
        const file = resolve(dir, '.' + url);
        if (!file.startsWith(dir + '/') || !file.endsWith('.mp4') || !existsSync(file)) return next();
        const size = statSync(file).size;
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'no-cache');
        const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
        if (m) {
          const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
          const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
          res.statusCode = 206;
          res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
          res.setHeader('Content-Length', String(end - start + 1));
          createReadStream(file, { start, end }).pipe(res);
        } else {
          res.setHeader('Content-Length', String(size));
          createReadStream(file).pipe(res);
        }
      });
    },
  };
}

// base './' så siden virker fra en undermappe på GitHub Pages (fx mabugi.github.io/mentorgruppen/).
export default defineConfig({
  base: './',
  plugins: [noMock(), mockMedia(), react(), tailwindcss()],
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  build: { chunkSizeWarningLimit: 1200 },
});
