export function formatArs(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Sin datos';
  if (compact) {
    const abs = Math.abs(value);
    if (abs >= 1_000_000_000) {
      return `$${(value / 1_000_000).toLocaleString('es-AR', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })} M`;
    }
    if (abs >= 1_000_000) {
      return `$${(value / 1_000_000).toLocaleString('es-AR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} M`;
    }
  }
  return `$${value.toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatArsMillions(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Sin datos';
  return `$${(value / 1_000_000).toLocaleString('es-AR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} M`;
}

export function formatPct(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toLocaleString('es-AR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function budgetStatusLabel(status: 'proyecto' | 'aprobado' | 'en_ejecucion'): string {
  switch (status) {
    case 'proyecto':
      return 'Proyecto presentado';
    case 'aprobado':
      return 'Aprobado por HCD';
    case 'en_ejecucion':
      return 'En ejecución';
  }
}

export function formatShortDate(isoOrAr: string | null | undefined): string {
  if (!isoOrAr) return '—';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(isoOrAr)) return isoOrAr;
  const m = isoOrAr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return isoOrAr;
}
