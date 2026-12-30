import type { Context } from '@netlify/functions';

const MUNICIPAL_BALANCES_URL = 'https://carlostejedor.gob.ar/balances/';
const ALLOWED_HOST = 'carlostejedor.gob.ar';
const ALLOWED_PATH_PREFIX = '/wp-content/uploads/';
const USER_AGENT = 'UCR-Carlos-Tejedor-Observatorio/1.0 (+https://carlostejedor.gob.ar/balances/)';
const MAX_PDF_BYTES = 5_800_000; // Netlify Function response limit safeguard (~6 MB)

interface DiscoveredPdfLink {
  url: string;
  label: string;
  filename: string;
  inferredYear: number | null;
}

function isAllowedMunicipalPdfUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return (
      u.protocol === 'https:' &&
      u.hostname === ALLOWED_HOST &&
      u.pathname.startsWith(ALLOWED_PATH_PREFIX) &&
      u.pathname.toLowerCase().endsWith('.pdf')
    );
  } catch {
    return false;
  }
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, '-')
    .replace(/&#186;|&ordm;/g, '°')
    .replace(/&#176;|&deg;/g, '°')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPdfLinksFromHtml(html: string, yearFilter?: number): DiscoveredPdfLink[] {
  const regex = /<a\s+[^>]*href=["']([^"']+\.pdf(?:\?[^"']*)?)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const seenUrls = new Set<string>();
  const results: DiscoveredPdfLink[] = [];

  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    let rawUrl = match[1].trim();
    if (rawUrl.startsWith('/')) {
      rawUrl = `https://${ALLOWED_HOST}${rawUrl}`;
    }
    if (!isAllowedMunicipalPdfUrl(rawUrl)) continue;

    const label = decodeHtmlEntities(match[2] || '');
    const filename = decodeURIComponent(rawUrl.split('/').pop()?.split('?')[0] ?? 'documento.pdf');

    // Informational year hint only: if a PDF has NO year in its filename/label, KEEP it so
    // the client-side RAFAM header classifier determines its true fiscal year!
    const yearMatch = `${filename} ${label}`.match(/\b(202\d|203\d)\b/);
    const inferredYear = yearMatch ? Number(yearMatch[1]) : null;

    if (yearFilter && inferredYear !== null && inferredYear !== yearFilter) continue;
    if (seenUrls.has(rawUrl)) continue;
    seenUrls.add(rawUrl);

    results.push({
      url: rawUrl,
      label: label || filename,
      filename,
      inferredYear,
    });
  }

  return results;
}

export default async (req: Request, _context: Context) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': req.headers.get('origin') ?? '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(req.url);
  const mode = url.searchParams.get('mode') ?? 'list';

  try {
    if (mode === 'list') {
      const yearParam = url.searchParams.get('year');
      const yearFilter = yearParam ? Number(yearParam) : undefined;

      const res = await fetch(MUNICIPAL_BALANCES_URL, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        return Response.json(
          { error: `No se pudo consultar carlostejedor.gob.ar/balances/ (HTTP ${res.status})` },
          { status: 502, headers: corsHeaders },
        );
      }

      const html = await res.text();
      const links = extractPdfLinksFromHtml(html, yearFilter);

      return Response.json(
        {
          sourceUrl: MUNICIPAL_BALANCES_URL,
          fetchedAt: new Date().toISOString(),
          year: yearFilter ?? null,
          count: links.length,
          links,
        },
        { status: 200, headers: corsHeaders },
      );
    }

    if (mode === 'proxy') {
      const targetUrl = url.searchParams.get('url') ?? '';
      // Strict URL validation: HTTPS + exact host carlostejedor.gob.ar + /wp-content/uploads/*.pdf
      if (!isAllowedMunicipalPdfUrl(targetUrl)) {
        return Response.json(
          { error: 'URL no permitida. Solo se permiten PDFs oficiales de carlostejedor.gob.ar.' },
          { status: 400, headers: corsHeaders },
        );
      }

      const pdfRes = await fetch(targetUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(15000),
      });

      if (!pdfRes.ok) {
        return Response.json(
          { error: `Error descargando PDF oficial (HTTP ${pdfRes.status})` },
          { status: 502, headers: corsHeaders },
        );
      }

      const contentLen = Number(pdfRes.headers.get('content-length') ?? '0');
      if (contentLen > MAX_PDF_BYTES) {
        return Response.json(
          {
            error:
              'El PDF supera el límite de 5,8 MB del sincronizador. Descargalo del sitio municipal y subilo con el botón "Respaldo manual".',
          },
          { status: 413, headers: corsHeaders },
        );
      }

      const buf = await pdfRes.arrayBuffer();
      if (buf.byteLength > MAX_PDF_BYTES) {
        return Response.json(
          {
            error:
              'El PDF supera el límite de 5,8 MB del sincronizador. Subilo con el botón "Respaldo manual".',
          },
          { status: 413, headers: corsHeaders },
        );
      }

      return new Response(buf, {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/pdf',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    return Response.json({ error: 'Modo inválido (use list o proxy)' }, { status: 400, headers: corsHeaders });
  } catch (err) {
    return Response.json(
      { error: `Error al conectar con el sitio municipal: ${(err as Error).message}` },
      { status: 500, headers: corsHeaders },
    );
  }
};
