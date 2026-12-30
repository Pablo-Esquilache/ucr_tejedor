import JSZip from 'jszip';
import type {
  ActivityBudget,
  AreaBudget,
  BudgetStatus,
  Form12ThreeYearSummary,
  IncisoBreakdown,
  ParsedBudgetYear,
  ProgramBudget,
  ResourceItem,
  ResourceProceedence,
  SourceDocumentRef,
  StaffingByArea,
} from '../../types/budget';
import { classifyRafamPdf } from './classifier';
import { cleanRafamText, extractAmounts, norm, readPdfPages, sha256Hex, stripMonetaryTokens } from './pdfText';

export const INCISO_LABELS: Record<string, { rafam: string; citizen: string }> = {
  '1': { rafam: 'Gastos en personal', citizen: 'Sueldos y remuneraciones' },
  '2': { rafam: 'Bienes de consumo', citizen: 'Insumos, materiales y combustibles' },
  '3': { rafam: 'Servicios no personales', citizen: 'Servicios, mantenimiento y contrataciones' },
  '4': { rafam: 'Bienes de uso', citizen: 'Obras, maquinaria y equipamiento' },
  '5': { rafam: 'Transferencias', citizen: 'Ayudas sociales, becas y subsidios' },
  '6': { rafam: 'Activos financieros', citizen: 'Activos financieros' },
  '7': {
    rafam: 'Servicio de la deuda y disminución de otros pasivos',
    citizen: 'Servicios de la deuda',
  },
};

export function citizenAreaName(code: string, rafamName: string): string {
  const map: Record<string, string> = {
    '1110101000': 'Conducción Superior',
    '1110102000': 'Secretaría de Gobierno',
    '1110103000': 'Economía y Hacienda',
    '1110104000': 'Obras y Servicios Públicos',
    '1110105000': 'Desarrollo Humano y Acción Social',
    '1110106000': 'Delegación Tres Algarrobos',
    '1110107000': 'Seguridad',
    '1110108000': 'Salud',
    '1110109000': 'Deportes, Cultura y Educación',
    '1110200000': 'Concejo Deliberante',
  };
  return map[code] ?? cleanRafamText(rafamName);
}

function emptyIncisoMap(): Record<string, number> {
  return {};
}

function mapToIncisoList(m: Record<string, number>): IncisoBreakdown[] {
  return Object.entries(m)
    .filter(([, val]) => Math.abs(val) > 0.005)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, approved]) => ({
      code,
      rafamName: INCISO_LABELS[code]?.rafam ?? `Inciso ${code}`,
      citizenName: INCISO_LABELS[code]?.citizen ?? `Inciso ${code}`,
      approved: round2(approved),
    }));
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const AGGREGATE_PARENT_JURISDICTIONS = new Set([
  '1000000000',
  '1100000000',
  '1110000000',
  '1110100000',
  '1120000000',
  '1130000000',
  '1200000000',
  '2000000000',
]);

/**
 * Parse "Presupuesto de Gastos por Jurisdiccion, Estructura Programatica y Objeto"
 * Extracts exact hierarchy: Jurisdiction -> Program -> Activity -> Inciso (+ 1.3.0.0 & 3.4.0.0)
 * Uses knownPrograms from the Programmatic report as primary truth, with X-coordinate as fallback.
 */
async function parseBudgetJurisdictionObject(
  bytes: Uint8Array,
  knownPrograms?: Set<string>,
): Promise<{
  areas: AreaBudget[];
  extraordinaryServicesBudget: number;
  professionalServicesBudget: number;
  totalByInciso: Record<string, number>;
}> {
  const { pages } = await readPdfPages(bytes);

  type ActAcc = {
    code: string;
    programCode: string;
    activityCode: string;
    name: string;
    approved: number;
    incisos: Record<string, number>;
  };
  type ProgAcc = {
    code: string;
    name: string;
    activities: Map<string, ActAcc>;
    incisos: Record<string, number>;
  };
  type AreaAcc = {
    code: string;
    rafamName: string;
    programs: Map<string, ProgAcc>;
    incisos: Record<string, number>;
  };

  const areasMap = new Map<string, AreaAcc>();
  let curArea: AreaAcc | null = null;
  let curProg: ProgAcc | null = null;
  let curAct: ActAcc | null = null;
  let curInciso: string | null = null;
  let extraordinaryServicesBudget = 0;
  let professionalServicesBudget = 0;
  const totalByInciso = emptyIncisoMap();

  const ensureArea = (code: string, name: string) => {
    let a = areasMap.get(code);
    if (!a) {
      a = { code, rafamName: name, programs: new Map(), incisos: emptyIncisoMap() };
      areasMap.set(code, a);
    }
    return a;
  };

  const ensureProg = (area: AreaAcc, code: string, name: string) => {
    let p = area.programs.get(code);
    if (!p) {
      p = { code, name, activities: new Map(), incisos: emptyIncisoMap() };
      area.programs.set(code, p);
    }
    return p;
  };

  const ensureAct = (prog: ProgAcc, actCode: string, name: string) => {
    const fullCode = `${prog.code}.${actCode}.00`;
    let act = prog.activities.get(fullCode);
    if (!act) {
      act = {
        code: fullCode,
        programCode: prog.code,
        activityCode: actCode,
        name,
        approved: 0,
        incisos: emptyIncisoMap(),
      };
      prog.activities.set(fullCode, act);
    }
    return act;
  };

  for (const page of pages) {
    for (const line of page.lines) {
      const text = line.text;
      if (!text) continue;
      const n = norm(text);

      // Skip headers / footers
      if (
        n.startsWith('presupuesto de gastos') ||
        n.startsWith('por jurisdiccion') ||
        n.startsWith('r.a.f.a.m') ||
        n.startsWith('filtro aplicado') ||
        n.startsWith('municipalidad de') ||
        n.startsWith('carlos tejedor') ||
        n.startsWith('jurisdiccion estructura') ||
        n.startsWith('credito original') ||
        n.startsWith('hoja:')
      ) {
        continue;
      }

      // Skip aggregate parent jurisdictions (1000000000, 1100000000, 1110000000, 1110100000)
      const jurMatch = text.match(/^(\d{10})\s*-\s*(.+)$/);
      if (jurMatch) {
        const jCode = jurMatch[1];
        const jName = cleanRafamText(jurMatch[2]);
        // Leaf subjurisdictions are 1110101000..1110109000 and 1110200000 (or any non-parent code)
        if (!AGGREGATE_PARENT_JURISDICTIONS.has(jCode)) {
          curArea = ensureArea(jCode, jName);
          curProg = null;
          curAct = null;
          curInciso = null;
        }
        continue;
      }

      // Ignore "Total ..." lines — we sum leaf Partida Principal lines directly (X.Y.0.0)
      if (/^Total\b/i.test(text)) {
        continue;
      }

      // Match Inciso header: "1.0.0.0 - Gastos en personal"
      const incisoHeader = text.match(/^([1-7])\.0\.0\.0\s*-\s*(.+)$/);
      if (incisoHeader) {
        curInciso = incisoHeader[1];
        // Note: if an inciso line itself has an amount (rare), ignore — leaf lines carry amounts
        continue;
      }

      // Match Partida Principal leaf line: "1.1.0.0 - Personal permanente 171.146.281,02"
      // Sometimes "Crédito Original " is prepended on top of page 2!
      const cleanedPartida = text.replace(/^Cr[eé]dito Original\s+/i, '');
      const partidaMatch = cleanedPartida.match(/^([1-7])\.([1-9])\.0\.0\s*-\s*(.+)$/);
      if (partidaMatch && curArea) {
        const incCode = partidaMatch[1];
        const subCode = partidaMatch[2];
        const nums = extractAmounts(cleanedPartida);
        if (nums.length > 0) {
          const amount = nums[nums.length - 1];
          // Ensure program & activity exist (some programs like 54 or 72 have no sub-activity lines)
          if (!curProg) {
            curProg = ensureProg(curArea, '00', 'General');
          }
          if (!curAct) {
            curAct = ensureAct(curProg, '00', curProg.name);
          }

          curAct.approved = round2(curAct.approved + amount);
          curAct.incisos[incCode] = round2((curAct.incisos[incCode] ?? 0) + amount);
          curProg.incisos[incCode] = round2((curProg.incisos[incCode] ?? 0) + amount);
          curArea.incisos[incCode] = round2((curArea.incisos[incCode] ?? 0) + amount);
          totalByInciso[incCode] = round2((totalByInciso[incCode] ?? 0) + amount);

          if (incCode === '1' && subCode === '3') {
            extraordinaryServicesBudget = round2(extraordinaryServicesBudget + amount);
          }
          if (incCode === '3' && subCode === '4') {
            professionalServicesBudget = round2(professionalServicesBudget + amount);
          }
        }
        continue;
      }

      // Match Program or Activity header: "01 - Conducción..." or "51 - Ejecución..."
      // Distinguish Program vs Activity using left X coordinate from pdf.js items!
      // In RAFAM this report indents Program at x ~ 20-45 and Activity at x ~ 45-85 (or if curProg is null, it's a Program).
      const codeNameMatch = text.match(/^(\d{2})\s*-\s*(.+)$/);
      if (codeNameMatch && curArea) {
        const code2 = codeNameMatch[1];
        const label = cleanRafamText(codeNameMatch[2]);
        const minX = line.items[0]?.x ?? 0;

        // Classify Program vs Activity: require left-margin Program indentation (minX < 62)
        // AND cross-validate against explicit XX.00.00 codes from Programmatic report when available.
        // Never let Activity "01" (at x ~ 68) inside Program 35/52/61 switch curProg back to Program 01!
        const isKnownProgram = knownPrograms?.has(`${curArea.code}|${code2}`) ?? false;
        const looksLikeProgramByX = minX < 62;
        const isProgram =
          looksLikeProgramByX && (!knownPrograms || knownPrograms.size === 0 || isKnownProgram);

        if (!curProg || isProgram) {
          curProg = ensureProg(curArea, code2, label);
          curAct = null;
          curInciso = null;
        } else {
          curAct = ensureAct(curProg, code2, label);
          curInciso = null;
        }
        continue;
      }

      void curInciso;
    }
  }

  // Convert accumulators to AreaBudget[]
  const areas: AreaBudget[] = [];
  for (const a of areasMap.values()) {
    const programs: ProgramBudget[] = [];
    let areaTotal = 0;
    for (const p of a.programs.values()) {
      const activities: ActivityBudget[] = [];
      let progTotal = 0;
      for (const act of p.activities.values()) {
        progTotal = round2(progTotal + act.approved);
        activities.push({
          code: act.code,
          programCode: act.programCode,
          activityCode: act.activityCode,
          name: act.name,
          approved: round2(act.approved),
          isSymbolic: act.approved > 0 && act.approved <= 1000,
          byInciso: mapToIncisoList(act.incisos),
        });
      }
      areaTotal = round2(areaTotal + progTotal);
      programs.push({
        code: p.code,
        name: p.name,
        approved: round2(progTotal),
        activities,
        byInciso: mapToIncisoList(p.incisos),
      });
    }
    areas.push({
      jurisdictionCode: a.code,
      rafamName: a.rafamName,
      displayName: citizenAreaName(a.code, a.rafamName),
      approved: round2(areaTotal),
      sharePct: 0,
      programs,
      byInciso: mapToIncisoList(a.incisos),
    });
  }

  return { areas, extraordinaryServicesBudget, professionalServicesBudget, totalByInciso };
}

/**
 * Parse "Listado del Presupuesto de Gastos por Estructura Programatica"
 * Has explicit XX.00.00 (Program) and XX.YY.00 (Activity) codes and exact jurisdiction totals!
 */
async function parseBudgetProgrammatic(bytes: Uint8Array): Promise<{
  totalApproved: number;
  jurisdictionTotals: Record<string, { name: string; approved: number }>;
  activityExact: Record<string, { name: string; approved: number }>; // key: jurCode|progCode.actCode.00
  programNames: Record<string, string>; // key: jurCode|progCode
}> {
  const { pages } = await readPdfPages(bytes);
  let totalApproved = 0;
  const jurisdictionTotals: Record<string, { name: string; approved: number }> = {};
  const activityExact: Record<string, { name: string; approved: number }> = {};
  const programNames: Record<string, string> = {};

  let curJurCode: string | null = null;
  let curJurName = '';
  let curProgCode: string | null = null;

  for (const page of pages) {
    for (const line of page.lines) {
      const text = line.text;
      if (!text) continue;

      const jurMatch = text.match(/^(\d{10})\s*-\s*(.+)$/);
      if (jurMatch) {
        const code = jurMatch[1];
        const name = cleanRafamText(jurMatch[2]);
        if (!AGGREGATE_PARENT_JURISDICTIONS.has(code)) {
          curJurCode = code;
          curJurName = name;
          curProgCode = null;
          if (!jurisdictionTotals[code]) {
            jurisdictionTotals[code] = { name, approved: 0 };
          }
        }
        continue;
      }

      // Program line: "01.00.00 - Conducción..." or "54.00.00 - Desarrollo Territorial... 42.072.123,43 0,00 42.072.123,43"
      const progLine = text.match(/^(\d{2})\.00\.00\s*-\s*(.+)$/);
      if (progLine && curJurCode) {
        curProgCode = progLine[1];
        const nums = extractAmounts(text);
        const cleanName = cleanRafamText(progLine[2].replace(/-?[\d.,]+\s+-?[\d.,]+\s+-?[\d.,]+$/, ''));
        programNames[`${curJurCode}|${curProgCode}`] = cleanName;
        if (nums.length >= 3) {
          // Program with direct credit and no sub-activities
          activityExact[`${curJurCode}|${curProgCode}.00.00`] = {
            name: cleanName,
            approved: nums[0],
          };
          jurisdictionTotals[curJurCode].approved = round2(
            jurisdictionTotals[curJurCode].approved + nums[0],
          );
        }
        continue;
      }

      // Activity / Obra line: "01.02.00 - Unidad Intendenta 42.605.000,00 0,00 42.605.000,00"
      // or Obra: "51.60.00 - Instituciones Educativas..." or "51.00.60"
      const actLine = text.match(/^(\d{2})\.(\d{2})\.(\d{2})\s*-\s*(.+)$/);
      if (actLine && curJurCode) {
        const [, p2, a2, o2, rest] = actLine;
        const nums = extractAmounts(text);
        if (nums.length >= 3) {
          const cleanName = cleanRafamText(rest.replace(/-?[\d.,]+\s+-?[\d.,]+\s+-?[\d.,]+$/, ''));
          const key = `${curJurCode}|${p2}.${a2}.${o2}`;
          activityExact[key] = { name: cleanName, approved: nums[0] };
          jurisdictionTotals[curJurCode].approved = round2(
            jurisdictionTotals[curJurCode].approved + nums[0],
          );
        }
        continue;
      }

      // Grand total line
      if (/^TOTAL\b/i.test(text) && !/Total\s+[A-ZÁÉÍÓÚ]/i.test(text)) {
        const nums = extractAmounts(text);
        if (nums.length > 0 && nums[0] > totalApproved) {
          totalApproved = nums[0];
        }
      }
      if (/Total\s+Sector\s+Publico|Total\s+Administracion\s+Municipal|Total\s+General/i.test(norm(text))) {
        const nums = extractAmounts(text);
        if (nums.length > 0 && nums[0] > totalApproved) {
          totalApproved = nums[0];
        }
      }

      void curJurName;
    }
  }

  if (totalApproved === 0) {
    totalApproved = round2(
      Object.values(jurisdictionTotals).reduce((acc, j) => acc + j.approved, 0),
    );
  }

  return { totalApproved, jurisdictionTotals, activityExact, programNames };
}

/**
 * Parse "Calculo de Recursos por Procedencia"
 */
async function parseResourcesProceedence(bytes: Uint8Array): Promise<{
  proceedence: ResourceProceedence[];
  total: number;
}> {
  const { pages } = await readPdfPages(bytes);
  const proceedence: ResourceProceedence[] = [];
  let total = 0;

  for (const page of pages) {
    for (const line of page.lines) {
      const text = line.text;
      const m = text.match(/^(11|12|21|22|31|32)\s*-\s*(.+)$/);
      if (m) {
        const code = m[1];
        const nums = extractAmounts(text);
        if (nums.length > 0) {
          const origin = code.startsWith('1')
            ? 'municipal'
            : code.startsWith('2')
              ? 'provincial'
              : 'nacional';
          const availability = code.endsWith('1') ? 'libre' : 'afectado';
          const originLabel =
            origin === 'municipal'
              ? 'Origen Municipal'
              : origin === 'provincial'
                ? 'Origen Provincial'
                : 'Origen Nacional';
          const availLabel =
            availability === 'libre' ? 'Libre disponibilidad' : 'Afectados (destino específico)';
          proceedence.push({
            code,
            origin,
            availability,
            label: `${originLabel} — ${availLabel}`,
            budgeted: nums[nums.length - 1],
          });
        }
      }
      if (norm(text).includes('total presupuesto')) {
        const nums = extractAmounts(text);
        if (nums.length > 0) total = nums[nums.length - 1];
      }
    }
  }

  if (total === 0) {
    total = round2(proceedence.reduce((s, p) => s + p.budgeted, 0));
  }
  return { proceedence, total };
}

/**
 * Parse "Calculo de Recursos por Rubro"
 */
async function parseResourcesRubro(bytes: Uint8Array): Promise<ResourceItem[]> {
  const { pages } = await readPdfPages(bytes);
  const items: ResourceItem[] = [];

  for (const page of pages) {
    const lines = page.lines;
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i].text;
      // Match 7-digit code like "1210301 - Conservación..."
      const m = text.match(/^(\d{7})\s*-\s*(.+)$/);
      if (!m) continue;
      const code = m[1];
      let combined = text;
      let nums = extractAmounts(combined);

      // Sometimes RAFAM wraps a long description across 2-3 lines with the amounts split across lines
      let lookahead = 1;
      while (nums.length < 3 && i + lookahead < lines.length && lookahead <= 3) {
        const nextText = lines[i + lookahead].text;
        if (/^(\d{7})\s*-/.test(nextText) || /^Total\b/i.test(nextText) || /^Filtro aplicado/i.test(nextText)) {
          break;
        }
        combined += ' ' + nextText;
        nums = extractAmounts(combined);
        lookahead++;
      }

      if (nums.length >= 1) {
        // Leaf rubros have amounts on their row (parent headers like 1210100 have no amounts on their row)
        const namePart = cleanRafamText(
          stripMonetaryTokens(combined.replace(/^\d{7}\s*-\s*/, '')),
        );
        items.push({
          code,
          name: namePart,
          budgeted: nums[0], // Recurso Inicial
          current: nums.length >= 3 ? nums[2] : nums[0],
        });
      }
    }
  }

  return items;
}

/**
 * Parse "Formulario 12 - Resumen del Presupuesto de Gastos por Inciso"
 * Extracts 3-year series (N-2 Executed, N-1 Estimated, N Programmed) per jurisdiction & overall.
 */
async function parseForm12(
  bytes: Uint8Array,
  budgetYear: number,
): Promise<{
  summary: Form12ThreeYearSummary;
  byJurisdiction: Record<string, Form12ThreeYearSummary>;
}> {
  const { pages } = await readPdfPages(bytes);
  const byJurisdiction: Record<string, Form12ThreeYearSummary> = {};
  let curJurCode: string | null = null;
  let totalPrev2 = 0;
  let totalPrev1 = 0;
  let totalCurr = 0;

  for (const page of pages) {
    for (const line of page.lines) {
      const text = line.text;
      // Subjurisdicción line e.g. "Subjurisdicción: 1110101000 - ..." or "1110110000" or "1110200000 - H.C.D."
      const subMatch = text.match(/\b(11101\d{2}000|1110200000)\s*-\s*(.+)$/);
      if (subMatch) {
        curJurCode = subMatch[1];
        continue;
      }

      // Total Jurisdicción line e.g. "Total Jurisdicción Conduccion Superior 227.206.340,95 742.234.969,62 962.144.923,80"
      if (/^Total\s+Jurisdicci[oó]n\b/i.test(text) && curJurCode) {
        const nums = extractAmounts(text);
        if (nums.length >= 3) {
          const entry: Form12ThreeYearSummary = {
            prev2Year: budgetYear - 2,
            prev2Executed: nums[0],
            prev1Year: budgetYear - 1,
            prev1Estimated: nums[1],
            currentYear: budgetYear,
            currentProgrammed: nums[2],
          };
          if (!byJurisdiction[curJurCode]) {
            byJurisdiction[curJurCode] = entry;
            totalPrev2 = round2(totalPrev2 + nums[0]);
            totalPrev1 = round2(totalPrev1 + nums[1]);
            totalCurr = round2(totalCurr + nums[2]);
          }
        }
      }
    }
  }

  return {
    summary: {
      prev2Year: budgetYear - 2,
      prev2Executed: round2(totalPrev2),
      prev1Year: budgetYear - 1,
      prev1Estimated: round2(totalPrev1),
      currentYear: budgetYear,
      currentProgrammed: round2(totalCurr),
    },
    byJurisdiction,
  };
}

/**
 * Parse "Formulario 6 - Cuadro de Recursos Humanos por Jurisdicción y Cargo"
 */
async function parseForm6Staffing(bytes: Uint8Array): Promise<{
  totalPositions: number;
  baseAnnualCostForm6: number;
  byArea: StaffingByArea[];
}> {
  const { pages } = await readPdfPages(bytes);
  const byArea: StaffingByArea[] = [];
  const seen = new Set<string>();

  for (const page of pages) {
    for (const line of page.lines) {
      const text = line.text;
      // Match "Total Conduccion Superior 19 147.252.421,56"
      // Avoid grand totals like "Total General ..." or "Total Departamento Ejecutivo ..."
      const m = text.match(/^Total\s+(.+?)\s+(\d+)\s+([\d.,]+)$/);
      if (!m) continue;
      const areaName = cleanRafamText(m[1]);
      const nArea = norm(areaName);
      if (
        nArea.includes('departamento ejecutivo') ||
        nArea.includes('administracion central') ||
        nArea.includes('administracion municipal') ||
        nArea.includes('sector publico') ||
        nArea === 'general' ||
        nArea.includes('presupuesto')
      ) {
        continue;
      }
      const positions = Number(m[2]);
      const amounts = extractAmounts(m[3]);
      if (amounts.length > 0 && !seen.has(nArea)) {
        seen.add(nArea);
        byArea.push({
          jurisdictionName: areaName,
          positions,
          baseAnnualCost: amounts[0],
        });
      }
    }
  }

  const totalPositions = byArea.reduce((s, a) => s + a.positions, 0);
  const baseAnnualCostForm6 = round2(byArea.reduce((s, a) => s + a.baseAnnualCost, 0));

  return { totalPositions, baseAnnualCostForm6, byArea };
}

/**
 * Main entry point: parses an entire annual Budget ZIP file.
 */
export async function parseBudgetZip(
  zipBytes: Uint8Array,
  options?: {
    status?: BudgetStatus;
    statusDate?: string;
    onProgress?: (step: string, pct: number) => void;
  },
): Promise<ParsedBudgetYear> {
  options?.onProgress?.('Descomprimiendo archivo ZIP...', 5);
  const zip = await JSZip.loadAsync(zipBytes);

  const pdfEntries: { path: string; name: string; bytes: Uint8Array }[] = [];
  const downloadableOrdinances: { label: string; filename: string }[] = [];

  for (const [path, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const baseName = path.split('/').pop() ?? path;
    const lower = baseName.toLowerCase();

    if (lower.endsWith('.pdf')) {
      const bytes = await entry.async('uint8array');
      pdfEntries.push({ path, name: baseName, bytes });
    } else if (
      lower.includes('fiscal') ||
      lower.includes('impositiva') ||
      lower.includes('ordenanza')
    ) {
      let label = baseName;
      if (lower.includes('fiscal')) label = 'Ordenanza Fiscal';
      else if (lower.includes('impositiva')) label = 'Ordenanza Impositiva';
      else if (lower.includes('presupuesto')) label = 'Ordenanza de Presupuesto';
      downloadableOrdinances.push({ label, filename: baseName });
    }
  }

  // Classify every PDF inside the ZIP by its internal RAFAM header
  options?.onProgress?.(`Clasificando ${pdfEntries.length} PDFs de RAFAM...`, 15);
  const classified: {
    entry: { path: string; name: string; bytes: Uint8Array };
    meta: Awaited<ReturnType<typeof classifyRafamPdf>>;
  }[] = [];

  for (let i = 0; i < pdfEntries.length; i++) {
    const entry = pdfEntries[i];
    const meta = await classifyRafamPdf(entry.name, entry.bytes);
    classified.push({ entry, meta });
  }

  const byType = (t: string) => classified.find((c) => c.meta.reportType === t);

  const detectedYear =
    byType('budget_programmatic')?.meta.year ??
    byType('budget_jurisdiction_object')?.meta.year ??
    byType('budget_resources_proceedence')?.meta.year ??
    null;

  if (!detectedYear) {
    throw new Error(
      'No se pudo detectar el año del ejercicio en los encabezados de los PDFs RAFAM. Verificá que el ZIP contenga los reportes oficiales del presupuesto.',
    );
  }

  const sourceDocuments: SourceDocumentRef[] = [];
  const addSource = async (item: (typeof classified)[number] | undefined) => {
    if (!item) return;
    sourceDocuments.push({
      filename: item.entry.name,
      reportType: item.meta.reportType,
      pages: item.meta.pageCount,
      hash: (await sha256Hex(item.entry.bytes)).slice(0, 16),
    });
  };

  // 1. Parse Programmatic structure + exact activity totals
  const progFile = byType('budget_programmatic');
  const jurObjFile = byType('budget_jurisdiction_object');
  const procFile = byType('budget_resources_proceedence');
  const rubroFile = byType('budget_resources_rubro');
  const form12File = byType('budget_form12');
  const form6File = byType('budget_form6_jurisdiction');

  options?.onProgress?.('Leyendo presupuesto por áreas, programas e incisos...', 35);
  const progData = progFile ? await parseBudgetProgrammatic(progFile.entry.bytes) : null;
  const knownPrograms = progData ? new Set(Object.keys(progData.programNames)) : undefined;
  const jurObjData = jurObjFile
    ? await parseBudgetJurisdictionObject(jurObjFile.entry.bytes, knownPrograms)
    : null;

  options?.onProgress?.('Leyendo cálculo de recursos y tasas...', 60);
  const procData = procFile ? await parseResourcesProceedence(procFile.entry.bytes) : null;
  const rubroData = rubroFile ? await parseResourcesRubro(rubroFile.entry.bytes) : [];

  options?.onProgress?.('Leyendo evolución trianual (Form. 12) y planta de personal (Form. 6)...', 80);
  const form12Data = form12File ? await parseForm12(form12File.entry.bytes, detectedYear) : null;
  const form6Data = form6File ? await parseForm6Staffing(form6File.entry.bytes) : null;

  await Promise.all([
    addSource(progFile),
    addSource(jurObjFile),
    addSource(procFile),
    addSource(rubroFile),
    addSource(form12File),
    addSource(form6File),
  ]);

  // Build final Areas merging jurObjData (with incisos) and reconciling exact program/activity codes from progData
  const areas: AreaBudget[] = jurObjData?.areas ?? [];

  // Attach 3-year Form 12 history to each area (keep exact jurObjData area totals)
  if (form12Data) {
    for (const area of areas) {
      if (form12Data.byJurisdiction[area.jurisdictionCode]) {
        area.history = form12Data.byJurisdiction[area.jurisdictionCode];
      }
    }
  }

  const areasSum = round2(areas.reduce((s, a) => s + a.approved, 0));
  const totalApproved = progData?.totalApproved || procData?.total || areasSum;

  for (const area of areas) {
    area.sharePct = totalApproved > 0 ? round2((area.approved / totalApproved) * 100) : 0;
  }

  // Sort areas by official RAFAM code order (1110101000 .. 1110200000)
  areas.sort((a, b) => a.jurisdictionCode.localeCompare(b.jurisdictionCode));

  const byInciso = mapToIncisoList(jurObjData?.totalByInciso ?? {});
  const inciso1Budget = jurObjData?.totalByInciso['1'] ?? 0;

  // Validation checks (strict: requires core RAFAM reports & exact reconciliation)
  const validationNotes: string[] = [];
  const diffAreas = Math.abs(areasSum - totalApproved);
  const procSum = round2((procData?.proceedence ?? []).reduce((s, p) => s + p.budgeted, 0));
  const diffProc = procData ? Math.abs(procSum - totalApproved) : Number.POSITIVE_INFINITY;
  const incisoSum = round2(byInciso.reduce((s, i) => s + i.approved, 0));
  const diffInciso = Math.abs(incisoSum - totalApproved);
  const diffForm12 = form12Data
    ? Math.abs(form12Data.summary.currentProgrammed - totalApproved)
    : 0;

  if (!progFile) {
    validationNotes.push('Falta el reporte de Presupuesto por Estructura Programática');
  }
  if (!jurObjFile) {
    validationNotes.push('Falta el reporte de Presupuesto por Jurisdicción, Estructura y Objeto');
  }
  if (!procData) {
    validationNotes.push('Falta el reporte de Cálculo de Recursos por Procedencia');
  }

  if (totalApproved <= 0 || areas.length === 0) {
    validationNotes.push('No se detectaron áreas ni montos válidos en el presupuesto');
  } else if (diffAreas < 1) {
    validationNotes.push(`Suma de las ${areas.length} áreas = Total del presupuesto ✔`);
  } else {
    validationNotes.push(
      `Diferencia entre suma de áreas ($${areasSum}) y total ($${totalApproved}): $${round2(diffAreas)}`,
    );
  }

  if (procData) {
    if (diffProc < 1) {
      validationNotes.push('Suma de Procedencia de Recursos = Total del presupuesto ✔');
    } else {
      validationNotes.push(`Diferencia en Procedencia de Recursos: $${round2(diffProc)}`);
    }
  }

  if (diffInciso < 1 && incisoSum > 0) {
    validationNotes.push('Suma de Incisos (Objeto del Gasto) = Total del presupuesto ✔');
  } else {
    validationNotes.push(`Diferencia en suma de Incisos: $${round2(diffInciso)}`);
  }

  if (form12Data) {
    if (diffForm12 < 1) {
      validationNotes.push('Total Formulario 12 (serie trianual) = Total del presupuesto ✔');
    } else {
      validationNotes.push(`Diferencia en Formulario 12: $${round2(diffForm12)}`);
    }
  }

  const validationPassed =
    Boolean(progFile) &&
    Boolean(jurObjFile) &&
    Boolean(procData) &&
    totalApproved > 0 &&
    areas.length > 0 &&
    diffAreas < 1 &&
    diffProc < 1 &&
    diffInciso < 1 &&
    diffForm12 < 1;

  options?.onProgress?.('Validación completada', 100);

  return {
    year: detectedYear,
    status: options?.status ?? 'proyecto',
    statusDate: options?.statusDate ?? new Date().toISOString().slice(0, 10),
    generatedAt: new Date().toISOString(),
    totalApproved: round2(totalApproved),
    areasSum,
    validationPassed,
    validationNotes,
    areas,
    byInciso,
    proceedence: procData?.proceedence ?? [],
    resources: rubroData,
    form12Summary: form12Data?.summary ?? null,
    staffing: {
      totalPositions: form6Data?.totalPositions ?? 0,
      baseAnnualCostForm6: form6Data?.baseAnnualCostForm6 ?? 0,
      totalPersonnelBudgetInciso1: round2(inciso1Budget),
      totalPersonnelCurrentInciso1: null,
      totalPersonnelAccruedInciso1: null,
      totalPersonnelPaidInciso1: null,
      extraordinaryServicesBudget: round2(jurObjData?.extraordinaryServicesBudget ?? 0),
      extraordinaryServicesAccrued: null,
      professionalServicesBudget: round2(jurObjData?.professionalServicesBudget ?? 0),
      professionalServicesAccrued: null,
      shareOfTotalBudgetPct: totalApproved > 0 ? round2((inciso1Budget / totalApproved) * 100) : 0,
      byArea: form6Data?.byArea ?? [],
    },
    sourceDocuments,
    downloadableOrdinances,
  };
}
