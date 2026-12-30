import JSZip from 'jszip';
import type { QuarterlyExecution, SourceDocumentRef } from '../../types/budget';
import { classifyRafamPdf, quarterLabel } from './classifier';
import { cleanRafamText, extractAmounts, norm, readPdfPages, sha256Hex, stripMonetaryTokens } from './pdfText';
import { round2 } from './budgetParser';

interface ExecutionTriple {
  approved: number;
  current: number;
  accrued: number;
  paid: number;
}

function addTriple(target: ExecutionTriple, add: ExecutionTriple) {
  target.approved = round2(target.approved + add.approved);
  target.current = round2(target.current + add.current);
  target.accrued = round2(target.accrued + add.accrued);
  target.paid = round2(target.paid + add.paid);
}

/**
 * Parse "Gastos-Xo-Trimestre" (the full 457-page RAFAM execution detail report).
 * Streams page-by-page using onPage to keep memory minimal while capturing:
 *   byArea -> byProgram -> byActivity AND byInciso + Servicios Extraordinarios (1.3.x.x)
 */
async function parseExpensesDetailPdf(
  bytes: Uint8Array,
  onProgress?: (page: number, total: number) => void,
): Promise<{
  totals: QuarterlyExecution['totals'];
  byArea: QuarterlyExecution['byArea'];
  byInciso: QuarterlyExecution['byInciso'];
  extraordinaryServicesAccrued: number;
  professionalServicesAccrued: number;
}> {
  const byArea: QuarterlyExecution['byArea'] = {};
  const byInciso: QuarterlyExecution['byInciso'] = {};
  let extraordinaryServicesAccrued = 0;
  let professionalServicesAccrued = 0;

  let curJurCode: string | null = null;
  let curProgCode: string | null = null;
  let curActCode: string | null = null;

  let totalApproved = 0;
  let totalMod = 0;
  let totalCurrent = 0;
  let totalCommitted = 0;
  let totalAccrued = 0;
  let totalPaid = 0;
  let totalUnpaid = 0;

  const ensureArea = (jur: string) => {
    if (!byArea[jur]) {
      byArea[jur] = {
        approved: 0,
        current: 0,
        accrued: 0,
        paid: 0,
        byProgram: {},
        byInciso: {},
      };
    }
    return byArea[jur];
  };

  const ensureProgram = (jur: string, prog: string) => {
    const a = ensureArea(jur);
    if (!a.byProgram[prog]) {
      a.byProgram[prog] = {
        approved: 0,
        current: 0,
        accrued: 0,
        paid: 0,
        byActivity: {},
        byInciso: {},
      };
    }
    return a.byProgram[prog];
  };

  const ensureActivity = (jur: string, prog: string, act: string) => {
    const p = ensureProgram(jur, prog);
    if (!p.byActivity[act]) {
      p.byActivity[act] = { approved: 0, current: 0, accrued: 0, paid: 0 };
    }
    return p.byActivity[act];
  };

  const ensureInciso = (map: Record<string, ExecutionTriple>, code: string) => {
    if (!map[code]) {
      map[code] = { approved: 0, current: 0, accrued: 0, paid: 0 };
    }
    return map[code];
  };

  await readPdfPages(bytes, {
    onProgress,
    onPage: (page) => {
      for (const line of page.lines) {
        const text = line.text;
        if (!text) continue;

        // Jurisdiction header: "Jurisdicción: 1110101000 - Conduccion Superior"
        const jurMatch = text.match(/Jurisdicci[oó]n:\s*(\d{10})\s*-\s*(.+)$/i);
        if (jurMatch) {
          curJurCode = jurMatch[1];
          curProgCode = null;
          curActCode = null;
          continue;
        }

        // Program header: "Apertura Programática: 01.00.00 - ..." or "Apertura Programįtica:54.00.00 - ..."
        // (cleanRafamText normalizes broken glyphs like į->á, and we allow optional spaces around ":")
        const progMatch = text.match(/Apertura\s+Program.{1,2}tica\s*:\s*(\d{2})\.(\d{2})\.(\d{2})\s*-/i);
        if (progMatch) {
          curProgCode = progMatch[1];
          curActCode = `${progMatch[1]}.${progMatch[2]}.${progMatch[3]}`;
          continue;
        }

        // Activity / Obra header: "01.01.00 - Control y Gestión..." or "51.60.00 - ..."
        const actMatch = text.match(/^(\d{2})\.(\d{2})\.(\d{2})\s*-\s*/);
        if (actMatch) {
          curProgCode = actMatch[1];
          curActCode = `${actMatch[1]}.${actMatch[2]}.${actMatch[3]}`;
          continue;
        }

        // Grand totals line at end of report: "Totales Generales : ..."
        if (/^Totales?\s+Generales/i.test(text)) {
          const nums = extractAmounts(text);
          // Columns: Aprobado, Modif, Vigente, Preventivo, Compromiso, Devengado, Pagado, Disponible, Vig-Dev, Dev no pagado
          if (nums.length >= 10) {
            totalApproved = nums[0];
            totalMod = nums[1];
            totalCurrent = nums[2];
            totalCommitted = nums[4];
            totalAccrued = nums[5];
            totalPaid = nums[6];
            totalUnpaid = nums[9];
          }
          continue;
        }

        // Skip any "Total ..." subtotals so we NEVER double-count!
        if (/^Total\b/i.test(text)) {
          continue;
        }

        // Leaf execution row: X.Y.Z.W where at least one of Z or W is non-zero, OR a leaf X.Y.Z.0 that has 10 numbers!
        // In RAFAM Gastos Trimestre, ONLY leaf lines carry the 10 numeric columns on the row!
        // Header lines like "1.1.0.0 - Personal permanente" have 0 numbers on the line.
        const objMatch = text.match(/(?:^|\s)([1-7])\.(\d)\.(\d)\.(\d)\s*-\s*/);
        if (objMatch && curJurCode) {
          const nums = extractAmounts(text);
          if (nums.length >= 7) {
            const incCode = objMatch[1];
            const subCode = objMatch[2];
            // Column order in RAFAM Gastos Trimestre:
            // [0] Crédito Aprobado
            // [1] Modificaciones
            // [2] Crédito Vigente
            // [3] Preventivo
            // [4] Compromiso
            // [5] Devengado
            // [6] Pagado
            const triple: ExecutionTriple = {
              approved: nums[0],
              current: nums[2],
              accrued: nums[5],
              paid: nums[6],
            };

            const progKey = curProgCode ?? '00';
            const actKey = curActCode ?? `${progKey}.00.00`;

            const areaObj = ensureArea(curJurCode);
            addTriple(areaObj, triple);
            addTriple(ensureInciso(areaObj.byInciso, incCode), triple);

            const progObj = ensureProgram(curJurCode, progKey);
            addTriple(progObj, triple);
            addTriple(ensureInciso(progObj.byInciso, incCode), triple);

            const actObj = ensureActivity(curJurCode, progKey, actKey);
            addTriple(actObj, triple);

            addTriple(ensureInciso(byInciso, incCode), triple);

            if (incCode === '1' && subCode === '3') {
              extraordinaryServicesAccrued = round2(extraordinaryServicesAccrued + triple.accrued);
            }
            if (incCode === '3' && subCode === '4') {
              professionalServicesAccrued = round2(professionalServicesAccrued + triple.accrued);
            }
          }
        }
      }
    },
  });

  // Fallback totals from sum of areas if grand total row wasn't captured
  if (totalApproved === 0) {
    for (const a of Object.values(byArea)) {
      totalApproved = round2(totalApproved + a.approved);
      totalCurrent = round2(totalCurrent + a.current);
      totalAccrued = round2(totalAccrued + a.accrued);
      totalPaid = round2(totalPaid + a.paid);
    }
    totalMod = round2(totalCurrent - totalApproved);
    totalUnpaid = round2(totalAccrued - totalPaid);
  }

  return {
    totals: {
      approved: round2(totalApproved),
      modifications: round2(totalMod),
      current: round2(totalCurrent),
      committed: round2(totalCommitted),
      accrued: round2(totalAccrued),
      paid: round2(totalPaid),
      unpaidAccrued: round2(totalUnpaid),
    },
    byArea,
    byInciso,
    extraordinaryServicesAccrued: round2(extraordinaryServicesAccrued),
    professionalServicesAccrued: round2(professionalServicesAccrued),
  };
}

/**
 * Parse "Gastos-por-Finalidad-y-Funcion-Xo-Trimestre" for cross-checking totals
 * (also serves as fallback if the 457-page detail PDF wasn't uploaded).
 */
async function parseExpensesPurposeTotals(
  bytes: Uint8Array,
): Promise<QuarterlyExecution['totals'] | null> {
  const { pages } = await readPdfPages(bytes);
  for (let i = pages.length - 1; i >= 0; i--) {
    for (const line of pages[i].lines) {
      if (/^Totales?\s+Generales/i.test(line.text)) {
        const nums = extractAmounts(line.text);
        // Columns in Finalidad y Función:
        // Aprobado[0], Modif[1], Vigente[2], Preventivo[3], Compromiso[4], Devengado[5], Pagado[6], Disponible[7], Vig-Dev[8], DevNoPagado[9]
        if (nums.length >= 10) {
          return {
            approved: nums[0],
            modifications: nums[1],
            current: nums[2],
            committed: nums[4],
            accrued: nums[5],
            paid: nums[6],
            unpaidAccrued: nums[9],
          };
        }
      }
    }
  }
  return null;
}

/**
 * Parse "Recursos-Xo-Trimestre" (Estado de Ejecución Presupuestaria de Recursos)
 */
async function parseResourcesExecutionPdf(bytes: Uint8Array): Promise<{
  totals: QuarterlyExecution['resourcesTotals'];
  proceedenceCollected: QuarterlyExecution['proceedenceCollected'];
  resourcesByCode: QuarterlyExecution['resourcesByCode'];
}> {
  const { pages } = await readPdfPages(bytes);
  const resourcesByCode: QuarterlyExecution['resourcesByCode'] = {};
  let municipalEstimated = 0;
  let municipalCollected = 0;
  let provincialEstimated = 0;
  let provincialCollected = 0;
  let nationalEstimated = 0;
  let nationalCollected = 0;
  let totalEstimated = 0;
  let totalCurrent = 0;
  let totalAccrued = 0;
  let totalCollected = 0;

  for (const page of pages) {
    const lines = page.lines;
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i].text;
      if (!text) continue;

      // Grand total line: "Totales Generales ..." or "Total Recursos ..."
      if (/^Totales?\s+Generales/i.test(text) || /^Total\s+General/i.test(text)) {
        const nums = extractAmounts(text);
        // Columns: Estimado, Modif, Vigente, Devengado, DifVigDev, Percibido, DifDevPerc, DifVigPerc
        if (nums.length >= 6) {
          totalEstimated = nums[0];
          totalCurrent = nums[2];
          totalAccrued = nums[3];
          totalCollected = nums[5];
        }
        continue;
      }

      // Skip "Total ..." subtotals
      if (/^Total\b/i.test(text)) continue;

      // Match dotted resource code: "12.1.03.01 - Conservación..." or "11.4.01.00 - Coparticipación..."
      // Use items X-ordered text! Notice in Recursos PDF, RAFAM puts:
      // Rubro-Desc | Procedencia (11/12/21/22) | Estimado | Modif | Vigente | Devengado | DifVigDev | Percibido | DifDevPerc | DifVigPerc
      // Let's check exact column order by X coordinate!
      const codeMatch = text.match(/(\d{2})\.(\d)\.(\d{2})\.(\d{2})\s*-\s*/);
      if (!codeMatch) continue;

      const normCode = `${codeMatch[1]}${codeMatch[2]}${codeMatch[3]}${codeMatch[4]}`;
      // Collect continuation lines if the row wrapped (up to 2 lines without a new code or Total)
      let combinedItems = [...lines[i].items];
      let combinedText = text;
      let j = i + 1;
      while (j < lines.length && j <= i + 2) {
        const nt = lines[j].text;
        if (
          /(\d{2})\.(\d)\.(\d{2})\.(\d{2})\s*-/.test(nt) ||
          /^Total\b/i.test(nt) ||
          /^Filtro aplicado/i.test(nt) ||
          /^Rubro\s*-/i.test(nt)
        ) {
          break;
        }
        // Only merge if current line didn't yet reach 8 numeric columns OR next line has no amounts (description wrap)
        const curNums = extractAmounts(combinedText);
        const nextNums = extractAmounts(nt);
        if (curNums.length < 8 || nextNums.length === 0) {
          combinedText += ' ' + nt;
          combinedItems = combinedItems.concat(lines[j].items);
          j++;
        } else {
          break;
        }
      }

      // Sort numeric items strictly by X coordinate to guarantee exact RAFAM column mapping!
      // In Recursos PDF:
      // Col 1: Rubro-Desc, Col 2: Procedencia (11/12/21/22),
      // Col 3: Estimado, Col 4: Modificaciones, Col 5: Vigente, Col 6: Devengado,
      // Col 7: Dif Vig-Dev, Col 8: Percibido, Col 9: Dif Dev-Perc, Col 10: Dif Vig-Perc
      const numericCells: { x: number; val: number }[] = [];
      for (const it of combinedItems) {
        const vals = extractAmounts(it.str);
        if (vals.length === 1) {
          numericCells.push({ x: it.x, val: vals[0] });
        } else if (vals.length > 1) {
          // Glued numbers in one text item — preserve left-to-right order
          vals.forEach((v, idx) => numericCells.push({ x: it.x + idx * 0.01, val: v }));
        }
      }
      numericCells.sort((a, b) => a.x - b.x);

      if (numericCells.length < 6) continue; // Parent header line like 12.1.00.00 - Tasas

      const estimated = numericCells[0].val;
      const current = numericCells[2].val;
      const accrued = numericCells[3].val;
      const collected = numericCells[5].val;

      const procMatch = combinedText.match(/\b(11|12|21|22|31|32)\s*-\s*Origen\s+(Municipal|Provincial|Nacional)/i);
      const proceedenceCode = procMatch?.[1];

      const nameClean = cleanRafamText(
        stripMonetaryTokens(
          combinedText
            .replace(/.*?\d{2}\.\d\.\d{2}\.\d{2}\s*-\s*/, '')
            .replace(/\b(11|12|21|22|31|32)\s*-\s*Origen.*/i, ''),
        ),
      );

      // Accumulate if the same 7-digit code appears twice across different procedencias
      const existing = resourcesByCode[normCode];
      if (existing) {
        existing.estimated = round2(existing.estimated + estimated);
        existing.current = round2(existing.current + current);
        existing.accrued = round2(existing.accrued + accrued);
        existing.collected = round2(existing.collected + collected);
      } else {
        resourcesByCode[normCode] = {
          name: nameClean,
          proceedenceCode,
          estimated,
          current,
          accrued,
          collected,
        };
      }

      if (proceedenceCode === '11' || proceedenceCode === '12') {
        municipalEstimated = round2(municipalEstimated + estimated);
        municipalCollected = round2(municipalCollected + collected);
      } else if (proceedenceCode === '21' || proceedenceCode === '22') {
        provincialEstimated = round2(provincialEstimated + estimated);
        provincialCollected = round2(provincialCollected + collected);
      } else if (proceedenceCode === '31' || proceedenceCode === '32') {
        nationalEstimated = round2(nationalEstimated + estimated);
        nationalCollected = round2(nationalCollected + collected);
      }
    }
  }

  if (totalEstimated === 0) {
    for (const r of Object.values(resourcesByCode)) {
      totalEstimated = round2(totalEstimated + r.estimated);
      totalCurrent = round2(totalCurrent + r.current);
      totalAccrued = round2(totalAccrued + r.accrued);
      totalCollected = round2(totalCollected + r.collected);
    }
  }

  return {
    totals: {
      estimated: round2(totalEstimated),
      current: round2(totalCurrent),
      accrued: round2(totalAccrued),
      collected: round2(totalCollected),
    },
    proceedenceCollected: {
      municipalEstimated: round2(municipalEstimated),
      municipalCollected: round2(municipalCollected),
      provincialEstimated: round2(provincialEstimated),
      provincialCollected: round2(provincialCollected),
      nationalEstimated: round2(nationalEstimated),
      nationalCollected: round2(nationalCollected),
    },
    resourcesByCode,
  };
}

/**
 * Parse "Stock-de-Deuda-Xo-Trimestre"
 */
async function parseDebtStockPdf(bytes: Uint8Array): Promise<{
  consolidatedTotal: number;
  floatingDebtOfficial: number | null;
  asOfDate: string | null;
}> {
  const { pages } = await readPdfPages(bytes);
  let consolidatedTotal = 0;
  let floatingDebtOfficial: number | null = null;
  let asOfDate: string | null = null;
  let inConsolidated = false;

  for (const page of pages) {
    for (const line of page.lines) {
      const text = line.text;
      const n = norm(text);

      // Extract cutoff date strictly from "SALDO AL DD/MM/YYYY" (not footer print date)
      const saldoMatch = text.match(/SALDO\s+AL\s+(\d{2}\/\d{2}\/\d{4})/i);
      if (saldoMatch && !asOfDate) {
        asOfDate = saldoMatch[1];
      }

      if (n.includes('1.1.') || n.includes('deuda publica consolidada')) {
        inConsolidated = true;
        continue;
      }
      if (n.includes('1.2.') || n.includes('deuda contingente') || n.includes('2. deuda flotante')) {
        inConsolidated = false;
      }

      if (n.startsWith('deuda flotante') && !n.includes('neta de salarios')) {
        const nums = extractAmounts(text);
        if (nums.length > 0) {
          floatingDebtOfficial = nums[0];
        }
        continue;
      }

      if (inConsolidated) {
        // Guard against double-counting if a future Stock de Deuda PDF includes a Total/Subtotal row
        if (/^(sub)?total\b/i.test(n)) continue;
        const nums = extractAmounts(text);
        if (nums.length > 0) {
          // First numeric column on each creditor row is "SALDO AL DD/MM/YYYY"
          consolidatedTotal = round2(consolidatedTotal + nums[0]);
        }
      }
    }
  }

  return {
    consolidatedTotal: round2(consolidatedTotal),
    floatingDebtOfficial,
    asOfDate,
  };
}

export interface ParsedSefBatchResult {
  quarters: QuarterlyExecution[];
  duplicatesSkipped: string[];
  ignoredFiles: { filename: string; reason: string }[];
}

/**
 * Parse a collection of RAFAM quarterly PDFs (either raw files or extracted from a ZIP).
 * Deduplicates by SHA-256 hash, classifies strictly by internal header, and groups by (year, quarter).
 */
export async function parseSefFiles(
  inputs: { filename: string; bytes: Uint8Array }[],
  options?: {
    syncSource?: 'municipal_web' | 'manual_upload';
    targetYear?: number;
    onProgress?: (msg: string, pct: number) => void;
  },
): Promise<ParsedSefBatchResult> {
  // Expand any ZIP files first
  const flatPdfs: { filename: string; bytes: Uint8Array }[] = [];
  for (const inp of inputs) {
    if (inp.filename.toLowerCase().endsWith('.zip')) {
      const zip = await JSZip.loadAsync(inp.bytes);
      for (const [path, entry] of Object.entries(zip.files)) {
        if (entry.dir) continue;
        const name = path.split('/').pop() ?? path;
        if (name.toLowerCase().endsWith('.pdf')) {
          flatPdfs.push({ filename: name, bytes: await entry.async('uint8array') });
        }
      }
    } else if (inp.filename.toLowerCase().endsWith('.pdf')) {
      flatPdfs.push(inp);
    }
  }

  // Deduplicate by SHA-256 hash
  const seenHashes = new Set<string>();
  const uniquePdfs: { filename: string; bytes: Uint8Array; hash: string }[] = [];
  const duplicatesSkipped: string[] = [];

  for (const f of flatPdfs) {
    const hash = await sha256Hex(f.bytes);
    if (seenHashes.has(hash)) {
      duplicatesSkipped.push(f.filename);
      continue;
    }
    seenHashes.add(hash);
    uniquePdfs.push({ ...f, hash });
  }

  // Classify every unique PDF by internal header
  const grouped = new Map<
    string,
    {
      year: number;
      quarter: 1 | 2 | 3 | 4;
      periodStart: string;
      periodEnd: string;
      files: {
        filename: string;
        bytes: Uint8Array;
        hash: string;
        reportType: string;
        pageCount: number;
      }[];
    }
  >();
  const ignoredFiles: { filename: string; reason: string }[] = [];

  for (let i = 0; i < uniquePdfs.length; i++) {
    const f = uniquePdfs[i];
    options?.onProgress?.(`Clasificando ${f.filename}...`, Math.round(((i + 1) / uniquePdfs.length) * 20));
    const meta = await classifyRafamPdf(f.filename, f.bytes);
    if (!meta.year || !meta.quarter || !meta.reportType.startsWith('exec_')) {
      ignoredFiles.push({
        filename: f.filename,
        reason: `No es un reporte trimestral de ejecución (${meta.reportType})`,
      });
      continue;
    }
    if (options?.targetYear && meta.year !== options.targetYear) {
      ignoredFiles.push({
        filename: f.filename,
        reason: `Corresponde al ejercicio ${meta.year} (filtrado a ${options.targetYear})`,
      });
      continue;
    }

    const key = `${meta.year}-Q${meta.quarter}`;
    let g = grouped.get(key);
    if (!g) {
      g = {
        year: meta.year,
        quarter: meta.quarter,
        periodStart: meta.periodStart ?? `01/01/${meta.year}`,
        periodEnd: meta.periodEnd ?? '',
        files: [],
      };
      grouped.set(key, g);
    }
    g.files.push({
      filename: f.filename,
      bytes: f.bytes,
      hash: f.hash,
      reportType: meta.reportType,
      pageCount: meta.pageCount,
    });
  }

  const quarters: QuarterlyExecution[] = [];
  const groups = Array.from(grouped.values()).sort((a, b) => a.year - b.year || a.quarter - b.quarter);

  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    const find = (t: string) => g.files.find((f) => f.reportType === t);

    const detailPdf = find('exec_expenses_detail');
    const purposePdf = find('exec_expenses_purpose');
    const resourcesPdf = find('exec_resources');
    const debtPdf = find('exec_debt_stock');
    const sefPdf = find('exec_sef');

    if (!detailPdf && !purposePdf) {
      ignoredFiles.push({
        filename: g.files.map((f) => f.filename).join(', '),
        reason: `El ${quarterLabel(g.quarter)} ${g.year} no incluye el reporte de Ejecución de Gastos ni Gastos por Finalidad y Función (se omite para no publicar totales en $0).`,
      });
      continue;
    }

    const warnings: string[] = [];
    if (!sefPdf) {
      warnings.push(
        `No se encontró el PDF resumen Situación Económico-Financiera del ${quarterLabel(g.quarter)}; los totales se reconstruyeron desde Gastos, Recursos y Deuda.`,
      );
    }

    const basePct = 20 + Math.round((gi / Math.max(groups.length, 1)) * 75);
    options?.onProgress?.(`Procesando gastos del ${quarterLabel(g.quarter)} ${g.year}...`, basePct);

    const detailResult = detailPdf
      ? await parseExpensesDetailPdf(detailPdf.bytes, (p, tot) => {
          if (p % 60 === 0 || p === tot) {
            options?.onProgress?.(
              `Leyendo ${detailPdf.filename} (${p}/${tot} págs)...`,
              basePct + Math.round((p / tot) * 30),
            );
          }
        })
      : null;

    const purposeTotals = purposePdf ? await parseExpensesPurposeTotals(purposePdf.bytes) : null;
    const resourcesResult = resourcesPdf ? await parseResourcesExecutionPdf(resourcesPdf.bytes) : null;
    const debtResult = debtPdf ? await parseDebtStockPdf(debtPdf.bytes) : null;

    const totals: QuarterlyExecution['totals'] = detailResult?.totals ??
      purposeTotals ?? {
        approved: 0,
        modifications: 0,
        current: 0,
        committed: 0,
        accrued: 0,
        paid: 0,
        unpaidAccrued: 0,
      };

    // Cross-check detail vs purpose totals if both present
    if (detailResult && purposeTotals) {
      const diff = Math.abs(detailResult.totals.accrued - purposeTotals.accrued);
      if (diff > 1) {
        warnings.push(
          `Diferencia menor entre Gastos detallado y Finalidad y Función: $${round2(diff)}`,
        );
      }
    }

    const sourceDocuments: SourceDocumentRef[] = g.files.map((f) => ({
      filename: f.filename,
      reportType: f.reportType,
      period: `${g.periodStart} al ${g.periodEnd}`,
      pages: f.pageCount,
      hash: f.hash.slice(0, 16),
    }));

    const combinedHash = g.files
      .map((f) => f.hash.slice(0, 8))
      .sort()
      .join('-');

    quarters.push({
      year: g.year,
      quarter: g.quarter,
      label: quarterLabel(g.quarter),
      periodStart: g.periodStart,
      periodEnd: g.periodEnd,
      syncedAt: new Date().toISOString(),
      syncSource: options?.syncSource ?? 'manual_upload',
      sourceHash: combinedHash,
      totals,
      resourcesTotals: resourcesResult?.totals ?? {
        estimated: 0,
        current: 0,
        accrued: 0,
        collected: 0,
      },
      proceedenceCollected: resourcesResult?.proceedenceCollected ?? {
        municipalEstimated: 0,
        municipalCollected: 0,
        provincialEstimated: 0,
        provincialCollected: 0,
      },
      debt: {
        consolidatedTotal: debtResult?.consolidatedTotal ?? null,
        floatingDebtOfficial: debtResult?.floatingDebtOfficial ?? null,
        asOfDate: debtResult?.asOfDate ?? g.periodEnd ?? null,
      },
      byArea: detailResult?.byArea ?? {},
      byInciso: detailResult?.byInciso ?? {},
      extraordinaryServicesAccrued: detailResult?.extraordinaryServicesAccrued ?? null,
      professionalServicesAccrued: detailResult?.professionalServicesAccrued ?? null,
      resourcesByCode: resourcesResult?.resourcesByCode ?? {},
      sourceDocuments,
      warnings,
    });
  }

  options?.onProgress?.('Procesamiento trimestral completo', 100);
  return { quarters, duplicatesSkipped, ignoredFiles };
}
