const GBP_FORMATTER = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const GBP_COMPACT_FORMATTER = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  notation: "compact",
  maximumFractionDigits: 1,
});

const INT_FORMATTER = new Intl.NumberFormat("en-GB", {
  maximumFractionDigits: 0,
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  year: "numeric",
  month: "short",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatGBP(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "£0.00";
  }
  return GBP_FORMATTER.format(value);
}

export function formatGBPCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "£0";
  }
  if (Math.abs(value) < 1000) {
    return GBP_FORMATTER.format(value);
  }
  return GBP_COMPACT_FORMATTER.format(value);
}

export function formatPercent(prob0to1: number | null | undefined, decimals = 1): string {
  if (prob0to1 === null || prob0to1 === undefined || Number.isNaN(prob0to1)) {
    return "0.0%";
  }
  return `${(prob0to1 * 100).toFixed(decimals)}%`;
}

export function formatPercentValue(pct0to100: number | null | undefined, decimals = 2): string {
  if (pct0to100 === null || pct0to100 === undefined || Number.isNaN(pct0to100)) {
    return "0.00%";
  }
  return `${pct0to100.toFixed(decimals)}%`;
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "0";
  }
  return INT_FORMATTER.format(value);
}

export function formatDays(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "0 d";
  }
  const rounded = Math.round(value * 10) / 10;
  return `${rounded} d`;
}

export function formatDateTime(isoString: string | null | undefined): string {
  if (!isoString) {
    return "—";
  }
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return "—";
  }
  return DATE_TIME_FORMATTER.format(parsed);
}
