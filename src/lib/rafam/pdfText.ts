import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

let workerConfigured = false;

export function configurePdfWorker() {
  if (workerConfigured) return;
  workerConfigured = true;
  if (typeof window !== 'undefined') {
    // Browser / Web Worker environment: bundle worker via Vite asset URL
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/legacy/build/pdf.worker.mjs',
      import.meta.url,
    ).toString();
  }
}

export interface PdfLine {
  y: number;
  text: string;
  items: { x: number; str: string }[];
}

export interface PdfPageLines {
  pageNumber: number;
  lines: PdfLine[];
  rawText: string;
}

/**
 * Fix frequent RAFAM PDF mojibake/accent/font-encoding issues
 * (e.g. Ańo, PerÃ-odo, Polķtica, Programįtica, Pśblicos, Secretarķa)
 */
export function cleanRafamText(input: string): string {
  return input
    .replace(/į/g, 'á')
    .replace(/Į/g, 'Á')
    .replace(/ķ/g, 'í')
    .replace(/Ķ/g, 'Í')
    .replace(/ś/g, 'ú')
    .replace(/Ś/g, 'Ú')
    .replace(/ń/g, 'ñ')
    .replace(/Ń/g, 'Ñ')
    .replace(/PerÃ-odo/g, 'Período')
    .replace(/EconÃ³mica/g, 'Económica')
    .replace(/FunciÃ³n/g, 'Función')
    .replace(/TesorerÃ-a/g, 'Tesorería')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strip Argentine or US formatted monetary tokens from a description label
 */
export function stripMonetaryTokens(input: string): string {
  return input.replace(
    /-?(?:\d{1,3}(?:\.\d{3})+,\d{2}|\d{1,3}(?:,\d{3})+\.\d{2}|\d+,\d{2}|(?<![.\d])\d+\.\d{2}(?![.\d]))/g,
    '',
  );
}

/**
 * Accent-free, lowercase string for resilient matching across RAFAM quirks
 */
export function norm(input: string): string {
  return cleanRafamText(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Parse monetary numbers in either Argentine format (18.690.891.290,22)
 * or US format (19,774,154,200.42), which RAFAM sometimes mixes on the same page.
 */
export function parseRafamNumber(raw: string): number | null {
  const s = raw.trim().replace(/^\$\s*/, '');
  if (!s) return null;

  // Argentine format: optional minus, digits with dot thousand separators, comma decimal (2 digits)
  if (/^-?\d{1,3}(\.\d{3})*,\d{2}$/.test(s) || /^-?\d+,\d{2}$/.test(s)) {
    const normalized = s.replace(/\./g, '').replace(',', '.');
    const val = Number(normalized);
    return Number.isFinite(val) ? val : null;
  }

  // US format: optional minus, digits with comma thousand separators, dot decimal (2 digits)
  if (/^-?\d{1,3}(,\d{3})*\.\d{2}$/.test(s) || /^-?\d+\.\d{2}$/.test(s)) {
    const normalized = s.replace(/,/g, '');
    const val = Number(normalized);
    return Number.isFinite(val) ? val : null;
  }

  return null;
}

/**
 * Extract all monetary tokens from a text string (supports glued numbers like "0,0012.271.799.862,13"
 * or "2.736.889.247,97-1.557.113.415,53" that RAFAM occasionally produces),
 * while NEVER mistaking RAFAM dotted codes like "01.01.00" or "12.1.03.01" for US-formatted decimals!
 */
export function extractAmounts(text: string): number[] {
  // First strip RAFAM dotted structural codes (XX.YY.ZZ, XX.Y.ZZ.WW, X.Y.Z.W)
  const sanitized = text
    .replace(/\b\d{2}\.\d\.\d{2}\.\d{2}\b/g, ' ')
    .replace(/\b\d{2}\.\d{2}\.\d{2}\b/g, ' ')
    .replace(/\b[1-7]\.\d\.\d\.\d\b/g, ' ');

  const regex =
    /-?(?:\d{1,3}(?:\.\d{3})+,\d{2}|\d{1,3}(?:,\d{3})+\.\d{2}|\d+,\d{2}|(?<![.\d])\d+\.\d{2}(?![.\d]))/g;
  const matches = sanitized.match(regex) ?? [];
  const nums: number[] = [];
  for (const m of matches) {
    const n = parseRafamNumber(m);
    if (n !== null) nums.push(n);
  }
  return nums;
}

/**
 * Extract structured Y-grouped, X-sorted lines from a PDF byte array.
 * Processes page-by-page with an optional callback so 457-page PDFs stay fast and light.
 */
export async function readPdfPages(
  data: Uint8Array,
  options?: {
    maxPages?: number;
    onProgress?: (page: number, total: number) => void;
    onPage?: (page: PdfPageLines) => void;
  },
): Promise<{ pageCount: number; pages: PdfPageLines[] }> {
  configurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({
    data: data.slice(), // pdf.js detaches the buffer internally
    useSystemFonts: true,
    isEvalSupported: false,
    verbosity: 0,
  });

  const doc = await loadingTask.promise;
  const pageCount = doc.numPages;
  const limit = options?.maxPages ? Math.min(pageCount, options.maxPages) : pageCount;
  const pages: PdfPageLines[] = [];

  for (let p = 1; p <= limit; p++) {
    const page = await doc.getPage(p);
    // Use viewport transform so 90°/270° rotated landscape RAFAM PDFs map cleanly to visual (x, y)!
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();

    const rawItems: { x: number; y: number; str: string }[] = [];
    for (const item of content.items) {
      if ('str' in item && item.str.trim().length > 0) {
        const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
        rawItems.push({
          x: tx[4],
          y: tx[5], // In viewport space, y increases top-to-bottom!
          str: item.str,
        });
      }
    }

    // Group by visual Y coordinate (ascending = top to bottom on page)
    rawItems.sort((a, b) => a.y - b.y || a.x - b.x);
    const lines: PdfLine[] = [];
    const Y_TOL = 2.8;

    for (const it of rawItems) {
      const existing = lines.find((l) => Math.abs(l.y - it.y) <= Y_TOL);
      if (existing) {
        existing.items.push({ x: it.x, str: it.str });
      } else {
        lines.push({ y: it.y, text: '', items: [{ x: it.x, str: it.str }] });
      }
    }

    for (const line of lines) {
      line.items.sort((a, b) => a.x - b.x);
      line.text = cleanRafamText(line.items.map((i) => i.str).join(' '));
    }

    const pageObj: PdfPageLines = {
      pageNumber: p,
      lines,
      rawText: lines.map((l) => l.text).join('\n'),
    };

    if (options?.onPage) {
      options.onPage(pageObj);
    } else {
      pages.push(pageObj);
    }

    options?.onProgress?.(p, pageCount);
    page.cleanup();
  }

  await doc.destroy();
  return { pageCount, pages };
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buf).set(bytes);
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}-${bytes.length}`;
}
