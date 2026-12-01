export type CatalogPricingModel = 'FIXED_PER_KG' | 'FIXED_PER_PIECE' | 'RANGE_PER_PIECE';

export interface CatalogRateLabelInput {
  pricingModel: CatalogPricingModel;
  ratePerKgPaise: number;
  ratePerPiecePaise?: number | null;
  minimumPerPiecePaise?: number | null;
  maximumPerPiecePaise?: number | null;
}

export interface CatalogRateLabel {
  formattedPrice: string;
  unit: 'kg' | 'piece';
}

/** Format only a valid published rate, preserving integer-paise display. */
export function catalogRateLabel(rate: CatalogRateLabelInput, formatPaiseRate: (paise: number) => string): CatalogRateLabel | null {
  if (rate.pricingModel === 'FIXED_PER_KG') {
    return Number.isSafeInteger(rate.ratePerKgPaise) && rate.ratePerKgPaise > 0
      ? { formattedPrice: formatPaiseRate(rate.ratePerKgPaise), unit: 'kg' }
      : null;
  }

  if (rate.pricingModel === 'FIXED_PER_PIECE') {
    const amount = Number(rate.ratePerPiecePaise);
    return Number.isSafeInteger(amount) && amount > 0
      ? { formattedPrice: formatPaiseRate(amount), unit: 'piece' }
      : null;
  }

  const minimum = Number(rate.minimumPerPiecePaise);
  const maximum = Number(rate.maximumPerPiecePaise);
  return Number.isSafeInteger(minimum) && Number.isSafeInteger(maximum) && minimum > 0 && maximum >= minimum
    ? { formattedPrice: `${formatPaiseRate(minimum)}–${formatPaiseRate(maximum)}`, unit: 'piece' }
    : null;
}
