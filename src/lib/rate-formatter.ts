/**
 * Rate formatting utility for ASLI KAATA Scrap Catalog.
 * Uses integer paise to eliminate floating-point precision errors.
 */

/**
 * Formats integer paise to Indian Rupee display (e.g. 1400 -> "₹14", 250 -> "₹2.50").
 */
export function formatPaiseRate(paise: number | null | undefined): string {
  if (paise == null || !Number.isFinite(paise) || paise < 0) return '₹0';
  const rupees = paise / 100;
  const isWhole = paise % 100 === 0;
  return `₹${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees)}`;
}

/**
 * Formats rate per unit (e.g. "₹14/kg" or "₹2.50/kg").
 */
export function formatRateWithUnit(
  rate: { ratePerKgPaise?: number | null; ratePerKg?: number | null },
  unit: string = 'kg',
): string {
  if (typeof rate.ratePerKgPaise === 'number' && Number.isFinite(rate.ratePerKgPaise)) {
    return `${formatPaiseRate(rate.ratePerKgPaise)}/${unit}`;
  }
  if (typeof rate.ratePerKg === 'number' && Number.isFinite(rate.ratePerKg)) {
    const paise = Math.round(rate.ratePerKg * 100);
    return `${formatPaiseRate(paise)}/${unit}`;
  }
  return `₹0/${unit}`;
}
