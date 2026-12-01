"use client";
import { ScrapRatesScreen } from '../catalog/ScrapRatesScreen';

/** Reuse catalog presentation without material-selection or booking actions. */
export function BookingRatesQuickView() {
  return <ScrapRatesScreen informational />;
}
