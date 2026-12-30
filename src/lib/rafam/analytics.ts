import type {
  AreaBudget,
  EducationSummary,
  LocalityCard,
  LocalityItem,
  ParsedBudgetYear,
  PublishedYearBundle,
  QuarterlyExecution,
  StaffingSummary,
  TaxServiceComparison,
  TaxSummary,
} from '../../types/budget';
import { norm } from './pdfText';
import { round2 } from './budgetParser';

export function getLatestExecution(bundle: PublishedYearBundle): QuarterlyExecution | null {
  if (!bundle.latestQuarter) return null;
  return bundle.quarters[bundle.latestQuarter] ?? null;
}

/**
 * Block 2: Compute 5 Main Taxes (ABL, Red Vial, Seguridad e Higiene, Marcas y Señales, Otras Tasas)
 * separating current exercise vs prior years!
 */
export function buildMainTaxes(
  budget: ParsedBudgetYear,
  exec: QuarterlyExecution | null,
): TaxSummary[] {
  const buckets: Record<
    TaxSummary['key'],
    {
      label: string;
      bCur: number;
      bPri: number;
      cCur: number;
      cPri: number;
    }
  > = {
    red_vial: { label: 'Red Vial Municipal', bCur: 0, bPri: 0, cCur: 0, cPri: 0 },
    marcas_senales: { label: 'Control de Marcas y Señales', bCur: 0, bPri: 0, cCur: 0, cPri: 0 },
    abl: { label: 'ABL (Alumbrado, Limpieza y Vía Pública)', bCur: 0, bPri: 0, cCur: 0, cPri: 0 },
    seguridad_higiene: { label: 'Inspección de Seguridad e Higiene', bCur: 0, bPri: 0, cCur: 0, cPri: 0 },
    otras_tasas: { label: 'Otras Tasas Municipales', bCur: 0, bPri: 0, cCur: 0, cPri: 0 },
  };

  const classifyTax = (code: string, name: string): { key: TaxSummary['key']; isPrior: boolean } | null => {
    // Only Rubro 121xxxx (Tasas)
    if (!code.startsWith('121')) return null;
    const isPrior = code.endsWith('02') || code.endsWith('03') || norm(name).includes('anterior');
    if (code.startsWith('12103')) return { key: 'red_vial', isPrior };
    if (code.startsWith('12109')) return { key: 'marcas_senales', isPrior };
    if (code.startsWith('12101')) return { key: 'abl', isPrior };
    if (code.startsWith('12105')) return { key: 'seguridad_higiene', isPrior };
    return { key: 'otras_tasas', isPrior };
  };

  for (const r of budget.resources) {
    const cls = classifyTax(r.code, r.name);
    if (!cls) continue;
    if (cls.isPrior) buckets[cls.key].bPri = round2(buckets[cls.key].bPri + r.budgeted);
    else buckets[cls.key].bCur = round2(buckets[cls.key].bCur + r.budgeted);
  }

  if (exec) {
    for (const [code, r] of Object.entries(exec.resourcesByCode)) {
      const cls = classifyTax(code, r.name);
      if (!cls) continue;
      if (cls.isPrior) buckets[cls.key].cPri = round2(buckets[cls.key].cPri + r.collected);
      else buckets[cls.key].cCur = round2(buckets[cls.key].cCur + r.collected);
    }
  }

  return (Object.entries(buckets) as [TaxSummary['key'], (typeof buckets)[TaxSummary['key']]][]).map(
    ([key, b]) => {
      const budgetedTotal = round2(b.bCur + b.bPri);
      const collectedTotal = round2(b.cCur + b.cPri);
      return {
        key,
        label: b.label,
        budgetedCurrentYear: b.bCur,
        budgetedPriorYears: b.bPri,
        budgetedTotal,
        collectedCurrentYear: b.cCur,
        collectedPriorYears: b.cPri,
        collectedTotal,
        executionPct:
          exec && budgetedTotal > 0 ? round2((collectedTotal / budgetedTotal) * 100) : null,
      };
    },
  );
}

/**
 * Helper: find matching programs/activities dynamically across budget years
 */
function sumProgramsOrActivities(
  budget: ParsedBudgetYear,
  exec: QuarterlyExecution | null,
  matcher: (area: AreaBudget, progCode: string, progName: string, actCode: string, actName: string) => boolean,
): { budgeted: number; accrued: number | null; matchedCodes: string[] } {
  let budgeted = 0;
  let accrued = 0;
  const matchedCodes: string[] = [];

  for (const area of budget.areas) {
    const execArea = exec?.byArea[area.jurisdictionCode];
    for (const prog of area.programs) {
      const execProg = execArea?.byProgram[prog.code];
      for (const act of prog.activities) {
        if (matcher(area, prog.code, prog.name, act.code, act.name)) {
          budgeted = round2(budgeted + act.approved);
          matchedCodes.push(`${area.displayName} (${act.code})`);
          if (execProg) {
            const ea = execProg.byActivity[act.code];
            if (ea) accrued = round2(accrued + ea.accrued);
          }
        }
      }
    }
  }

  return {
    budgeted,
    accrued: exec ? round2(accrued) : null,
    matchedCodes,
  };
}

/**
 * Block 2b: "Recaudación de tasas y gastos asociados" (Red Vial, ABL, Seguridad e Higiene)
 */
export function buildTaxServiceComparisons(
  budget: ParsedBudgetYear,
  exec: QuarterlyExecution | null,
): TaxServiceComparison[] {
  const taxes = buildMainTaxes(budget, exec);
  const byKey = Object.fromEntries(taxes.map((t) => [t.key, t])) as Record<TaxSummary['key'], TaxSummary>;

  // 1. Red Vial: Obras (1110104000) Prog 53 + Delegación Tres Algarrobos (1110106000) Prog 74
  const redVialExp = sumProgramsOrActivities(budget, exec, (a, pCode, pName) => {
    const np = norm(pName);
    if (a.jurisdictionCode === '1110104000' && (pCode === '53' || np.includes('red vial'))) return true;
    if (a.jurisdictionCode === '1110106000' && (pCode === '74' || np.includes('red vial'))) return true;
    return false;
  });

  // 2. ABL: Obras (1110104000) Prog 52 + Prog 55 (55.02/55.03) + Delegación Tres Algarrobos (1110106000) Prog 73
  const ablExp = sumProgramsOrActivities(budget, exec, (a, pCode, pName, actCode, actName) => {
    const np = norm(pName);
    const na = norm(actName);
    if (a.jurisdictionCode === '1110104000' && (pCode === '52' || np.includes('servicios urbanos'))) {
      return true;
    }
    if (
      a.jurisdictionCode === '1110106000' &&
      (pCode === '73' || (np.includes('mantenimiento') && np.includes('via publica')))
    ) {
      return true;
    }
    if (
      a.jurisdictionCode === '1110104000' &&
      pCode === '55' &&
      (actCode.startsWith('55.02') ||
        actCode.startsWith('55.03') ||
        na.includes('recoleccion') ||
        na.includes('barrido'))
    ) {
      return true;
    }
    return false;
  });

  // 3. Seguridad e Higiene: Gobierno (1110102000) Prog 39 (Control de Inspección Urbana)
  const segHigExp = sumProgramsOrActivities(budget, exec, (a, pCode, pName) => {
    const np = norm(pName);
    return a.jurisdictionCode === '1110102000' && (pCode === '39' || np.includes('inspeccion urbana'));
  });

  const makeRow = (
    key: TaxServiceComparison['key'],
    label: string,
    tax: TaxSummary,
    exp: { budgeted: number; accrued: number | null; matchedCodes: string[] },
    methodologyNote: string,
  ): TaxServiceComparison => ({
    key,
    label,
    budgetedRevenue: tax.budgetedTotal,
    collectedRevenue: exec ? tax.collectedTotal : null,
    budgetedExpense: exp.budgeted,
    accruedExpense: exp.accrued,
    coverageBudgetedPct: exp.budgeted > 0 ? round2((tax.budgetedTotal / exp.budgeted) * 100) : 0,
    coverageExecutedPct:
      exec && exp.accrued && exp.accrued > 0 ? round2((tax.collectedTotal / exp.accrued) * 100) : null,
    includedExpenseCodes: exp.matchedCodes,
    methodologyNote,
  });

  return [
    makeRow(
      'red_vial',
      'Red Vial',
      byKey.red_vial,
      redVialExp,
      'Compara la Tasa de Conservación de la Red Vial (ejercicio + años anteriores) contra los programas Red Vial Municipal y Provincial (53) y Red Vial de Tres Algarrobos (74). Incluye fondos provinciales afectados al mantenimiento vial.',
    ),
    makeRow(
      'abl',
      'ABL (Alumbrado, Limpieza y Vía Pública)',
      byKey.abl,
      ablExp,
      'Compara la Tasa de ABL contra Servicios Urbanos (52), Recolección y Barrido (55.02/55.03) y Mantenimiento de Vía Pública en Tres Algarrobos (73). Esas partidas incluyen además cementerio, espacios verdes y edificios públicos; la diferencia se financia con recursos generales y coparticipación.',
    ),
    makeRow(
      'seguridad_higiene',
      'Inspección de Seguridad e Higiene',
      byKey.seguridad_higiene,
      segHigExp,
      'Compara la Tasa de Seguridad e Higiene contra el programa Control de Inspección Urbana (39: Habilitaciones, Bromatología y Zoonosis). Es una referencia parcial a tareas vinculadas a la tasa y no incluye gastos administrativos generales de otras áreas.',
    ),
  ];
}

/**
 * Block 3: Enrich the 10 official Areas with execution numbers (when available)
 */
export function buildAreasWithExecution(
  budget: ParsedBudgetYear,
  exec: QuarterlyExecution | null,
): AreaBudget[] {
  return budget.areas.map((area) => {
    const execArea = exec?.byArea[area.jurisdictionCode];
    return {
      ...area,
      current: execArea ? execArea.current : undefined,
      accrued: execArea ? execArea.accrued : undefined,
      paid: execArea ? execArea.paid : undefined,
      byInciso: area.byInciso.map((inc) => {
        const ei = execArea?.byInciso[inc.code];
        return {
          ...inc,
          current: ei?.current,
          accrued: ei?.accrued,
          paid: ei?.paid,
        };
      }),
      programs: area.programs.map((prog) => {
        const execProg = execArea?.byProgram[prog.code];
        return {
          ...prog,
          current: execProg?.current,
          accrued: execProg?.accrued,
          paid: execProg?.paid,
          byInciso: prog.byInciso.map((inc) => {
            const ei = execProg?.byInciso[inc.code];
            return {
              ...inc,
              current: ei?.current,
              accrued: ei?.accrued,
              paid: ei?.paid,
            };
          }),
          activities: prog.activities.map((act) => {
            const ea = execProg?.byActivity[act.code];
            return {
              ...act,
              current: ea?.current,
              accrued: ea?.accrued,
              paid: ea?.paid,
            };
          }),
        };
      }),
    };
  });
}

/**
 * Block 4: "Vista territorial: gasto por localidad"
 * 4 independent cards: Tres Algarrobos (Delegación + Policía Comunal), Colonia Seré, Timote, Curarú
 */
export function buildLocalityCards(
  budget: ParsedBudgetYear,
  exec: QuarterlyExecution | null,
): LocalityCard[] {
  const enrichedAreas = buildAreasWithExecution(budget, exec);

  // 1. Tres Algarrobos: full Subjurisdiction 1110106000 + Policía Comunal Tres Algarrobos (80.02)
  const taItems: LocalityItem[] = [];
  const taArea = enrichedAreas.find(
    (a) => a.jurisdictionCode === '1110106000' || norm(a.rafamName).includes('tres algarrobos'),
  );
  if (taArea) {
    for (const p of taArea.programs) {
      taItems.push({
        areaName: taArea.displayName,
        code: p.code,
        label: p.name,
        budgeted: p.approved,
        accrued: p.accrued ?? null,
      });
    }
  }

  // Find cross-area items explicitly naming Tres Algarrobos (e.g. Policía Comunal Tres Algarrobos)
  for (const area of enrichedAreas) {
    if (area.jurisdictionCode === '1110106000') continue;
    for (const p of area.programs) {
      for (const act of p.activities) {
        if (norm(act.name).includes('tres algarrobos') && act.approved > 1000) {
          taItems.push({
            areaName: area.displayName,
            code: act.code,
            label: act.name,
            budgeted: act.approved,
            accrued: act.accrued ?? null,
          });
        }
      }
    }
  }

  const collectForLocality = (
    key: LocalityCard['key'],
    name: string,
    pattern: RegExp,
  ): LocalityCard => {
    const items: LocalityItem[] = [];
    for (const area of enrichedAreas) {
      for (const p of area.programs) {
        for (const act of p.activities) {
          const na = norm(act.name);
          const hasRealAmount = act.approved > 1000 || (act.accrued ?? 0) > 0;
          if (pattern.test(na) && hasRealAmount) {
            items.push({
              areaName: area.displayName,
              code: act.code,
              label: act.name,
              budgeted: act.approved,
              accrued: act.accrued ?? null,
            });
          }
        }
      }
    }
    const budgetedTotal = round2(items.reduce((s, i) => s + i.budgeted, 0));
    const accruedTotal = exec ? round2(items.reduce((s, i) => s + (i.accrued ?? 0), 0)) : null;
    return {
      key,
      name,
      badge: 'Partidas municipales identificadas',
      budgetedTotal,
      accruedTotal,
      executionPct:
        accruedTotal !== null && budgetedTotal > 0 ? round2((accruedTotal / budgetedTotal) * 100) : null,
      items: items.sort((a, b) => b.budgeted - a.budgeted),
      note: 'Suma únicamente las actividades del presupuesto RAFAM que mencionan expresamente a esta localidad (Presupuesto Participativo, Delegación, Servicios Urbanos, Edificios Públicos, Unidad Sanitaria, Asistencia Social, Cultura/Deporte y Policía Comunal). Ya están contabilizadas en las 10 áreas del Bloque 3.',
    };
  };

  const taBudgeted = round2(taItems.reduce((s, i) => s + i.budgeted, 0));
  const taAccrued = exec ? round2(taItems.reduce((s, i) => s + (i.accrued ?? 0), 0)) : null;

  const tresAlgarrobosCard: LocalityCard = {
    key: 'tres_algarrobos',
    name: 'Tres Algarrobos',
    badge: 'Delegación presupuestaria',
    budgetedTotal: taBudgeted,
    accruedTotal: taAccrued,
    executionPct:
      taAccrued !== null && taBudgeted > 0 ? round2((taAccrued / taBudgeted) * 100) : null,
    items: taItems.sort((a, b) => b.budgeted - a.budgeted),
    note: 'Incluye la jurisdicción propia Delegación Tres Algarrobos (1110106000) más la actividad Policía Comunal Tres Algarrobos (de Secretaría de Seguridad) para mantener el mismo criterio territorial que las demás localidades. No duplica el total del Bloque 3.',
  };

  return [
    tresAlgarrobosCard,
    collectForLocality('colonia_sere', 'Colonia Seré', /\b(?:colonia\s+)?sere\b/),
    collectForLocality('timote', 'Timote', /\btimote\b/),
    collectForLocality('curaru', 'Curarú', /\bcuraru\b/),
  ];
}

/**
 * Block 5: "Presupuesto educativo" (Infraestructura educativa + Becas estudiantiles + Casa del Estudiante)
 */
export function buildEducationSummary(
  budget: ParsedBudgetYear,
  exec: QuarterlyExecution | null,
): EducationSummary {
  const infra = sumProgramsOrActivities(budget, exec, (a, pCode, _pName, actCode, actName) => {
    const na = norm(actName);
    return (
      a.jurisdictionCode === '1110104000' &&
      pCode === '51' &&
      (actCode.startsWith('51.60') || na.includes('instituciones educativas'))
    );
  });

  const scholarships = sumProgramsOrActivities(budget, exec, (a, pCode, _pName, actCode, actName) => {
    const na = norm(actName);
    return (
      a.jurisdictionCode === '1110105000' &&
      pCode === '61' &&
      (actCode.startsWith('61.11') || na.includes('becas estudiantiles'))
    );
  });

  const studentHouse = sumProgramsOrActivities(budget, exec, (a, pCode, _pName, actCode, actName) => {
    const na = norm(actName);
    return (
      a.jurisdictionCode === '1110105000' &&
      pCode === '61' &&
      (actCode.startsWith('61.10') || na.includes('casa del estudiante'))
    );
  });

  // Only include Casa del Estudiante in displayed totals if it has non-symbolic budget or execution
  const includeStudentHouse =
    studentHouse.budgeted > 1000 || (studentHouse.accrued !== null && studentHouse.accrued > 0);
  const shBudget = includeStudentHouse ? studentHouse.budgeted : 0;
  const shAccrued = includeStudentHouse ? (studentHouse.accrued ?? 0) : 0;

  const totalBudgeted = round2(infra.budgeted + scholarships.budgeted + shBudget);
  const totalAccrued = exec
    ? round2((infra.accrued ?? 0) + (scholarships.accrued ?? 0) + shAccrued)
    : null;

  return {
    infrastructureBudgeted: infra.budgeted,
    infrastructureAccrued: infra.accrued,
    scholarshipsBudgeted: scholarships.budgeted,
    scholarshipsAccrued: scholarships.accrued,
    studentHouseBudgeted: studentHouse.budgeted,
    studentHouseAccrued: studentHouse.accrued,
    totalBudgeted,
    totalAccrued,
    sourceNote:
      'Vista transversal que reúne partidas educativas ejecutadas desde Obras y Servicios Públicos (Instituciones Educativas) y Desarrollo Humano (Becas Estudiantiles y Casa del Estudiante). Estos montos ya forman parte del Bloque 3 y no se suman nuevamente al total municipal.',
  };
}

/**
 * Block 6: Personal municipal enriched with execution data
 */
export function buildStaffingWithExecution(
  budget: ParsedBudgetYear,
  exec: QuarterlyExecution | null,
): StaffingSummary {
  const inc1Exec = exec?.byInciso['1'];
  return {
    ...budget.staffing,
    totalPersonnelCurrentInciso1: inc1Exec ? inc1Exec.current : null,
    totalPersonnelAccruedInciso1: inc1Exec ? inc1Exec.accrued : null,
    totalPersonnelPaidInciso1: inc1Exec ? inc1Exec.paid : null,
    extraordinaryServicesAccrued: exec ? exec.extraordinaryServicesAccrued : null,
    professionalServicesAccrued: exec ? (exec.professionalServicesAccrued ?? null) : null,
  };
}
