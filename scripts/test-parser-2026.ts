import fs from 'node:fs';
import { parseBudgetZip } from '../src/lib/rafam/budgetParser';
import { parseSefFiles } from '../src/lib/rafam/executionParser';
import {
  buildEducationSummary,
  buildLocalityCards,
  buildMainTaxes,
  buildStaffingWithExecution,
  buildTaxServiceComparisons,
} from '../src/lib/rafam/analytics';

const BUDGET_ZIP =
  'C:/Users/pablo/.gemini/antigravity/brain/6627f1ec-fbb3-4754-a97a-d7fb86d7aada/.user_uploaded/media_1798339265505_5fef67bc.zip';
const SEF_ZIP =
  'C:/Users/pablo/.gemini/antigravity/brain/6627f1ec-fbb3-4754-a97a-d7fb86d7aada/.user_uploaded/media_1798339265507_b6c4408d.zip';

function assertClose(label: string, actual: number, expected: number, tol = 0.05) {
  const diff = Math.abs(actual - expected);
  const ok = diff <= tol;
  console.log(
    `${ok ? 'PASS' : 'FAIL'} | ${label}: actual=${actual.toLocaleString('es-AR', { minimumFractionDigits: 2 })} vs expected=${expected.toLocaleString('es-AR', { minimumFractionDigits: 2 })} (diff=${diff.toFixed(2)})`,
  );
  if (!ok) process.exitCode = 1;
}

async function main() {
  console.log('=== 1. PARSING PRESUPUESTO 2026 ZIP ===');
  const budgetBytes = new Uint8Array(fs.readFileSync(BUDGET_ZIP));
  const budget = await parseBudgetZip(budgetBytes, {
    status: 'aprobado',
    statusDate: '2025-12-04',
  });

  console.log(`Year: ${budget.year}, Areas: ${budget.areas.length}, Validation: ${budget.validationPassed}`);
  console.log('Validation Notes:', budget.validationNotes);
  assertClose('Total Presupuesto 2026', budget.totalApproved, 18690891290.22);
  assertClose('Suma 10 Areas', budget.areasSum, 18690891290.22);
  assertClose(
    'Suma Procedencia',
    budget.proceedence.reduce((s, p) => s + p.budgeted, 0),
    18690891290.22,
  );
  assertClose(
    'Suma Incisos',
    budget.byInciso.reduce((s, i) => s + i.approved, 0),
    18690891290.22,
  );

  console.log('\n--- Areas (10) ---');
  for (const a of budget.areas) {
    console.log(
      `  ${a.jurisdictionCode} ${a.displayName}: $${a.approved.toLocaleString('es-AR', { minimumFractionDigits: 2 })} (${a.sharePct}%) | ${a.programs.length} progs`,
    );
  }

  console.log('\n--- Form 12 (3-year) ---', budget.form12Summary);
  console.log('--- Form 6 Staffing ---', {
    positions: budget.staffing.totalPositions,
    baseCost: budget.staffing.baseAnnualCostForm6,
    inciso1: budget.staffing.totalPersonnelBudgetInciso1,
    extraordinary: budget.staffing.extraordinaryServicesBudget,
    areasCount: budget.staffing.byArea.length,
  });

  console.log('\n=== 2. PARSING SITUACION ECONOMICA FINANCIERA 2026 ZIP ===');
  const sefBytes = new Uint8Array(fs.readFileSync(SEF_ZIP));
  const sefResult = await parseSefFiles(
    [{ filename: 'Situacion_Economica_Financiera.zip', bytes: sefBytes }],
    { syncSource: 'manual_upload', targetYear: 2026 },
  );

  console.log('Quarters found:', sefResult.quarters.map((q) => `${q.label} (${q.periodEnd})`));
  console.log('Duplicates skipped:', sefResult.duplicatesSkipped);
  console.log('Ignored files:', sefResult.ignoredFiles);

  const q3 = sefResult.quarters.find((q) => q.quarter === 3);
  if (!q3) {
    console.error('FAIL: Missing Q3 2026!');
    process.exit(1);
  }

  assertClose('3T Crédito Aprobado', q3.totals.approved, 18690891290.22);
  assertClose('3T Crédito Vigente', q3.totals.current, 20042988235.39);
  assertClose('3T Devengado', q3.totals.accrued, 16922380742.58);
  assertClose('3T Pagado', q3.totals.paid, 16548007574.44);
  assertClose('3T Deuda Flotante Oficial', q3.debt.floatingDebtOfficial ?? 0, 374373168.14);
  assertClose('3T Deuda Consolidada', q3.debt.consolidatedTotal ?? 0, 2219173795.16);

  const q3AreasAccruedSum = Object.values(q3.byArea).reduce((s, a) => s + a.accrued, 0);
  assertClose('3T Suma Devengado por Area', q3AreasAccruedSum, 16922380742.58, 1.0);

  // CRITICAL ACTIVITY-BY-ACTIVITY CROSS-CHECK (catches any misattributed direct programs!)
  let actChecked = 0;
  let actMismatches = 0;
  for (const area of budget.areas) {
    const execArea = q3.byArea[area.jurisdictionCode];
    if (!execArea) {
      console.error(`FAIL | Missing execution for area ${area.jurisdictionCode} ${area.displayName}`);
      actMismatches++;
      continue;
    }
    for (const prog of area.programs) {
      const execProg = execArea.byProgram[prog.code];
      for (const act of prog.activities) {
        const execAct = execProg?.byActivity[act.code];
        const execApproved = execAct?.approved ?? 0;
        actChecked++;
        if (Math.abs(execApproved - act.approved) > 1.0) {
          console.error(
            `FAIL | Activity mismatch ${area.jurisdictionCode} ${act.code} (${act.name}): budget=${act.approved} vs execApproved=${execApproved}`,
          );
          actMismatches++;
        }
      }
    }
  }
  if (actMismatches === 0) {
    console.log(`PASS | Activity-by-activity Crédito Aprobado check: ALL ${actChecked} activities match to <$1 ✔`);
  } else {
    console.error(`FAIL | ${actMismatches} activity mismatches out of ${actChecked}`);
    process.exitCode = 1;
  }

  console.log('\n--- 3T Recursos Totals ---', q3.resourcesTotals);
  console.log('--- 3T Proceedence Collected ---', q3.proceedenceCollected);

  console.log('\n=== 3. ANALYTICS BLOCKS VERIFICATION ===');
  console.log('Main Taxes:', buildMainTaxes(budget, q3));
  console.log('Tax vs Service:', buildTaxServiceComparisons(budget, q3));
  console.log(
    'Locality Cards:',
    buildLocalityCards(budget, q3).map((c) => ({
      name: c.name,
      badge: c.badge,
      budgeted: c.budgetedTotal,
      accrued: c.accruedTotal,
      items: c.items.length,
    })),
  );
  console.log('Education:', buildEducationSummary(budget, q3));
  console.log('Staffing with exec:', {
    positions: buildStaffingWithExecution(budget, q3).totalPositions,
    inc1Budget: buildStaffingWithExecution(budget, q3).totalPersonnelBudgetInciso1,
    inc1Accrued: buildStaffingWithExecution(budget, q3).totalPersonnelAccruedInciso1,
    extraBudget: buildStaffingWithExecution(budget, q3).extraordinaryServicesBudget,
    extraAccrued: buildStaffingWithExecution(budget, q3).extraordinaryServicesAccrued,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
