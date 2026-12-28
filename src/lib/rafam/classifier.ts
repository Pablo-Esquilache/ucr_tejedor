import { norm, readPdfPages } from './pdfText';

export type RafamReportType =
  | 'budget_structure'
  | 'budget_programmatic'
  | 'budget_jurisdiction_object'
  | 'budget_form12'
  | 'budget_form6_jurisdiction'
  | 'budget_resources_proceedence'
  | 'budget_resources_rubro'
  | 'exec_sef'
  | 'exec_expenses_purpose'
  | 'exec_expenses_detail'
  | 'exec_resources'
  | 'exec_debt_stock'
  | 'exec_treasury'
  | 'exec_trial_balance'
  | 'other';

export interface ClassifiedPdf {
  filename: string;
  reportType: RafamReportType;
  year: number | null;
  quarter: 1 | 2 | 3 | 4 | null;
  periodStart: string | null;
  periodEnd: string | null;
  pageCount: number;
  headerSnippet: string;
}

export function quarterFromEndDate(endDate: string | null): 1 | 2 | 3 | 4 | null {
  if (!endDate) return null;
  const m = endDate.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return null;
  const month = Number(m[2]);
  if (month <= 3) return 1;
  if (month <= 6) return 2;
  if (month <= 9) return 3;
  return 4;
}

export function quarterLabel(q: 1 | 2 | 3 | 4): string {
  switch (q) {
    case 1:
      return '1° Trimestre';
    case 2:
      return '2° Trimestre (1° Semestre)';
    case 3:
      return '3° Trimestre';
    case 4:
      return '4° Trimestre y Cierre';
  }
}

export async function classifyRafamPdf(
  filename: string,
  bytes: Uint8Array,
): Promise<ClassifiedPdf> {
  const { pageCount, pages } = await readPdfPages(bytes, { maxPages: 1 });
  const page1 = pages[0]?.rawText ?? '';
  const n = norm(page1);

  let reportType: RafamReportType = 'other';

  if (n.includes('stock de deuda publica')) {
    reportType = 'exec_debt_stock';
  } else if (n.includes('situacion economico-financiera') || n.includes('situacion economica-financiera')) {
    reportType = 'exec_sef';
  } else if (n.includes('estado de ejecucion presupuestaria de recursos')) {
    reportType = 'exec_resources';
  } else if (n.includes('estado de ejecucion del presupuesto de gastos')) {
    if (n.includes('por finalidad y funcion')) {
      reportType = 'exec_expenses_purpose';
    } else {
      reportType = 'exec_expenses_detail';
    }
  } else if (n.includes('balance de tesoreria')) {
    reportType = 'exec_treasury';
  } else if (n.includes('balance de sumas y saldos') || n.includes('sumas y saldos')) {
    reportType = 'exec_trial_balance';
  } else if (n.includes('listado de estructura programatica')) {
    reportType = 'budget_structure';
  } else if (n.includes('listado del presupuesto de gastos') && n.includes('por estructura programatica')) {
    reportType = 'budget_programmatic';
  } else if (
    n.includes('presupuesto de gastos') &&
    n.includes('por jurisdiccion') &&
    n.includes('estructura') &&
    n.includes('objeto') &&
    !n.includes('fuente')
  ) {
    reportType = 'budget_jurisdiction_object';
  } else if (n.includes('resumen del presupuesto') && n.includes('gastos por inciso')) {
    reportType = 'budget_form12';
  } else if (n.includes('cuadro de recursos humanos') && n.includes('por jurisdiccion y cargo')) {
    reportType = 'budget_form6_jurisdiction';
  } else if (n.includes('calculo de recursos') && n.includes('por procedencia')) {
    reportType = 'budget_resources_proceedence';
  } else if (n.includes('calculo de recursos por rubro')) {
    reportType = 'budget_resources_rubro';
  }

  // Extract period range: "Del 02/01/2026 al 30/09/2026" or "Desde el 01/01/2026 hasta el 30/09/2026"
  let periodStart: string | null = null;
  let periodEnd: string | null = null;
  const rangeMatch = page1.match(
    /(?:Del|Desde el)\s+(\d{2}\/\d{2}\/\d{4})\s+(?:al|hasta el)\s+(\d{2}\/\d{2}\/\d{4})/i,
  );
  if (rangeMatch) {
    periodStart = rangeMatch[1];
    periodEnd = rangeMatch[2];
  } else {
    // Stock de deuda: "SALDO AL 30/09/2026"
    const saldoMatch = page1.match(/SALDO AL\s+(\d{2}\/\d{2}\/\d{4})/i) ?? page1.match(/\b(\d{2}\/\d{2}\/\d{4})\b/);
    if (saldoMatch && reportType === 'exec_debt_stock') {
      periodEnd = saldoMatch[1];
      const yr = periodEnd.slice(-4);
      periodStart = `01/01/${yr}`;
    }
  }

  // Extract fiscal year
  let year: number | null = null;
  const yearPatterns = [
    /Presupuesto\s*:\s*(\d{4})/i,
    /Ejercicio\s*:\s*(\d{4})/i,
    /Filtro aplicado:[^0-9]*(?:Año|Ano|Ejercicio)\s*:\s*(\d{4})/i,
  ];
  for (const pat of yearPatterns) {
    const ym = page1.match(pat);
    if (ym) {
      year = Number(ym[1]);
      break;
    }
  }
  if (!year && periodEnd) {
    year = Number(periodEnd.slice(-4));
  }
  if (!year) {
    // Fallback: scan lines near top for standalone 202x
    const m20 = page1.match(/\b(202\d|203\d)\b/);
    if (m20) year = Number(m20[1]);
  }

  const quarter = quarterFromEndDate(periodEnd);

  return {
    filename,
    reportType,
    year,
    quarter,
    periodStart,
    periodEnd,
    pageCount,
    headerSnippet: page1.slice(0, 260),
  };
}
