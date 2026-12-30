import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const MUNICIPAL_BALANCES_URL = 'https://carlostejedor.gob.ar/balances/';
const ALLOWED_PDF_PREFIX = 'https://carlostejedor.gob.ar/wp-content/uploads/';
const USER_AGENT = 'UCR-Carlos-Tejedor-Observatorio/1.0 (+https://carlostejedor.gob.ar/balances/)';

function localSyncBalancesDevMiddleware(): Plugin {
  return {
    name: 'local-sync-balances-api',
    configureServer(server) {
      server.middlewares.use('/api/sync-balances', async (req, res) => {
        try {
          const reqUrl = new URL(req.url ?? '', 'http://localhost');
          const mode = reqUrl.searchParams.get('mode') ?? 'list';

          if (mode === 'list') {
            const yearParam = reqUrl.searchParams.get('year');
            const yearFilter = yearParam ? Number(yearParam) : undefined;
            const upstream = await fetch(MUNICIPAL_BALANCES_URL, {
              headers: { 'User-Agent': USER_AGENT },
            });
            const html = await upstream.text();
            const regex =
              /<a\s+[^>]*href=["']([^"']+\.pdf(?:\?[^"']*)?)["'][^>]*>([\s\S]*?)<\/a>/gi;
            const seen = new Set<string>();
            const links: { url: string; label: string; filename: string; inferredYear: number | null }[] = [];
            let m: RegExpExecArray | null;
            while ((m = regex.exec(html)) !== null) {
              let raw = m[1].trim();
              if (raw.startsWith('/')) raw = `https://carlostejedor.gob.ar${raw}`;
              if (!raw.startsWith(ALLOWED_PDF_PREFIX)) continue;
              const label = (m[2] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
              const filename = decodeURIComponent(raw.split('/').pop()?.split('?')[0] ?? 'doc.pdf');
              const ym = `${filename} ${label}`.match(/\b(202\d|203\d)\b/);
              const inferredYear = ym ? Number(ym[1]) : null;
              if (yearFilter && inferredYear !== null && inferredYear !== yearFilter) continue;
              if (seen.has(raw)) continue;
              seen.add(raw);
              links.push({ url: raw, label: label || filename, filename, inferredYear });
            }
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                sourceUrl: MUNICIPAL_BALANCES_URL,
                fetchedAt: new Date().toISOString(),
                year: yearFilter ?? null,
                count: links.length,
                links,
              }),
            );
            return;
          }

          if (mode === 'proxy') {
            const targetUrl = reqUrl.searchParams.get('url') ?? '';
            if (!targetUrl.startsWith(ALLOWED_PDF_PREFIX) || !targetUrl.toLowerCase().includes('.pdf')) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'URL no permitida' }));
              return;
            }
            const pdfRes = await fetch(targetUrl, { headers: { 'User-Agent': USER_AGENT } });
            const buf = Buffer.from(await pdfRes.arrayBuffer());
            res.setHeader('Content-Type', 'application/pdf');
            res.end(buf);
            return;
          }

          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Modo inválido' }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: (err as Error).message }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localSyncBalancesDevMiddleware()],
  optimizeDeps: {
    exclude: ['pdfjs-dist'],
  },
  build: {
    target: 'es2022',
  },
});
