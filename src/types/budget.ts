export type BudgetStatus = 'proyecto' | 'aprobado' | 'en_ejecucion';

export interface IncisoBreakdown {
  code: string; // '1', '2', '3', '4', '5', '6', '7'
  rafamName: string;
  citizenName: string;
  approved: number;
  current?: number;
  committed?: number;
  accrued?: number; // devengado
  paid?: number;
}

export interface ActivityBudget {
  code: string; // e.g. '01.02.00' or '17.08.00'
  programCode: string; // e.g. '01', '17'
  activityCode: string; // e.g. '02', '08'
  name: string;
  approved: number;
  modifications?: number;
  current?: number;
  accrued?: number;
  paid?: number;
  isSymbolic: boolean; // <= 1000
  byInciso: IncisoBreakdown[];
}

export interface ProgramBudget {
  code: string; // e.g. '01', '17', '51'
  name: string;
  approved: number;
  current?: number;
  accrued?: number;
  paid?: number;
  activities: ActivityBudget[];
  byInciso: IncisoBreakdown[];
}

export interface AreaBudget {
  jurisdictionCode: string; // e.g. '1110108000'
  rafamName: string;
  displayName: string;
  approved: number;
  current?: number;
  accrued?: number;
  paid?: number;
  sharePct: number;
  programs: ProgramBudget[];
  byInciso: IncisoBreakdown[];
  // 3-year series from Formulario 12
  history?: {
    prev2Year: number;
    prev2Executed: number;
    prev1Year: number;
    prev1Estimated: number;
    currentYear: number;
    currentProgrammed: number;
  };
}

export interface ResourceProceedence {
  code: string; // '11', '12', '21', '22'
  origin: 'municipal' | 'provincial' | 'nacional';
  availability: 'libre' | 'afectado';
  label: string;
  budgeted: number;
  current?: number;
  accrued?: number;
  collected?: number; // percibido
}

export interface ResourceItem {
  code: string; // normalized 7 digits e.g. '1210301'
  name: string;
  proceedenceCode?: string;
  budgeted: number;
  current?: number;
  accrued?: number;
  collected?: number;
}

export interface TaxSummary {
  key: 'abl' | 'red_vial' | 'seguridad_higiene' | 'marcas_senales' | 'otras_tasas';
  label: string;
  budgetedCurrentYear: number;
  budgetedPriorYears: number;
  budgetedTotal: number;
  collectedCurrentYear: number;
  collectedPriorYears: number;
  collectedTotal: number;
  executionPct: number | null;
}

export interface TaxServiceComparison {
  key: 'red_vial' | 'abl' | 'seguridad_higiene';
  label: string;
  budgetedRevenue: number;
  collectedRevenue: number | null;
  budgetedExpense: number;
  accruedExpense: number | null;
  coverageBudgetedPct: number;
  coverageExecutedPct: number | null;
  includedExpenseCodes: string[];
  methodologyNote: string;
}

export interface LocalityItem {
  areaName: string;
  code: string;
  label: string;
  budgeted: number;
  accrued: number | null;
}

export interface LocalityCard {
  key: 'tres_algarrobos' | 'colonia_sere' | 'timote' | 'curaru';
  name: string;
  badge: string; // 'Delegación presupuestaria' | 'Partidas municipales identificadas'
  budgetedTotal: number;
  accruedTotal: number | null;
  executionPct: number | null;
  items: LocalityItem[];
  note: string;
}

export interface EducationSummary {
  infrastructureBudgeted: number;
  infrastructureAccrued: number | null;
  scholarshipsBudgeted: number;
  scholarshipsAccrued: number | null;
  studentHouseBudgeted: number;
  studentHouseAccrued: number | null;
  totalBudgeted: number;
  totalAccrued: number | null;
  sourceNote: string;
}

export interface StaffingByArea {
  jurisdictionName: string;
  positions: number;
  baseAnnualCost: number;
}

export interface StaffingSummary {
  totalPositions: number;
  baseAnnualCostForm6: number;
  totalPersonnelBudgetInciso1: number;
  totalPersonnelCurrentInciso1: number | null;
  totalPersonnelAccruedInciso1: number | null;
  totalPersonnelPaidInciso1: number | null;
  extraordinaryServicesBudget: number;
  extraordinaryServicesAccrued: number | null;
  professionalServicesBudget?: number;
  professionalServicesAccrued?: number | null;
  shareOfTotalBudgetPct: number;
  byArea: StaffingByArea[];
}

export interface Form12ThreeYearSummary {
  prev2Year: number;
  prev2Executed: number;
  prev1Year: number;
  prev1Estimated: number;
  currentYear: number;
  currentProgrammed: number;
}

export interface SourceDocumentRef {
  filename: string;
  reportType: string;
  period?: string;
  pages?: number;
  downloadUrl?: string;
  hash?: string;
}

export interface ParsedBudgetYear {
  year: number;
  status: BudgetStatus;
  statusDate: string;
  generatedAt: string;
  totalApproved: number;
  areasSum: number;
  validationPassed: boolean;
  validationNotes: string[];
  areas: AreaBudget[];
  byInciso: IncisoBreakdown[];
  proceedence: ResourceProceedence[];
  resources: ResourceItem[];
  form12Summary: Form12ThreeYearSummary | null;
  staffing: StaffingSummary;
  sourceDocuments: SourceDocumentRef[];
  downloadableOrdinances: { label: string; filename: string; url?: string }[];
}

export interface QuarterlyExecution {
  year: number;
  quarter: 1 | 2 | 3 | 4;
  label: string; // '1° Trimestre', '2° Trimestre (1° Semestre)', '3° Trimestre', '4° Trimestre y Cierre'
  periodStart: string; // '02/01/2026'
  periodEnd: string; // '30/09/2026'
  syncedAt: string;
  syncSource: 'municipal_web' | 'manual_upload';
  sourceHash: string;
  totals: {
    approved: number;
    modifications: number;
    current: number; // crédito vigente
    committed: number; // compromiso
    accrued: number; // devengado
    paid: number; // pagado
    unpaidAccrued: number; // devengado pendiente de pago
  };
  resourcesTotals: {
    estimated: number;
    current: number;
    accrued: number;
    collected: number; // percibido
  };
  proceedenceCollected: {
    municipalEstimated: number;
    municipalCollected: number;
    provincialEstimated: number;
    provincialCollected: number;
    nationalEstimated?: number;
    nationalCollected?: number;
  };
  debt: {
    consolidatedTotal: number | null;
    floatingDebtOfficial: number | null; // from Stock de Deuda PDF
    asOfDate: string | null;
  };
  byArea: Record<
    string,
    {
      approved: number;
      current: number;
      accrued: number;
      paid: number;
      byProgram: Record<
        string,
        {
          approved: number;
          current: number;
          accrued: number;
          paid: number;
          byActivity: Record<
            string,
            {
              approved: number;
              current: number;
              accrued: number;
              paid: number;
            }
          >;
          byInciso: Record<
            string,
            {
              approved: number;
              current: number;
              accrued: number;
              paid: number;
            }
          >;
        }
      >;
      byInciso: Record<
        string,
        {
          approved: number;
          current: number;
          accrued: number;
          paid: number;
        }
      >;
    }
  >;
  byInciso: Record<
    string,
    {
      approved: number;
      current: number;
      accrued: number;
      paid: number;
    }
  >;
  extraordinaryServicesAccrued: number | null;
  professionalServicesAccrued?: number | null;
  resourcesByCode: Record<
    string,
    {
      name: string;
      proceedenceCode?: string;
      estimated: number;
      current: number;
      accrued: number;
      collected: number;
    }
  >;
  sourceDocuments: SourceDocumentRef[];
  warnings: string[];
}

export interface PublishedYearBundle {
  budget: ParsedBudgetYear;
  quarters: Partial<Record<1 | 2 | 3 | 4, QuarterlyExecution>>;
  latestQuarter: 1 | 2 | 3 | 4 | null;
  lastPublishedAt: string;
}
