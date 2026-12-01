import type { LocationData } from '../context/LocationContext';

const key = (value: string) => value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const parts = (value = '') => value.split(',').map(part => part.trim()).filter(Boolean);

/** Drop door numbers and map plus codes from the compact display, never from stored data. */
function meaningfulPart(value: string): string {
  return value
    .replace(/^[A-Z0-9]{4,8}\+[A-Z0-9]{2,3}\s*/i, '')
    .replace(/^(?!\d+(?:st|nd|rd|th)\b)(?:(?:house|flat|door|plot|h\s*\/?\s*no)\.?\s*(?:no\.?)?\s*[:#-]?\s*)?#?\d[\d\p{L}/-]*(?:\s+|$)/iu, '')
    .trim();
}

/** Two display lines only; the address picker continues to receive the full location. */
export function navbarLocation(location: LocationData): { primary: string; secondary: string } {
  const addressParts = parts(location.formattedAddress).map(meaningfulPart).filter(Boolean);
  const areaParts = parts(location.areaName).map(meaningfulPart).filter(Boolean);
  const city = location.city.trim();
  const state = key(location.state || '');
  const meaningful = (part: string) => /\p{L}/u.test(part) &&
    key(part.replace(/\b\d{6}\b/g, '')) !== state &&
    key(part) !== key(location.houseNumber || '') &&
    !/^[\p{L}]{0,3}[-/]?\d[\d\p{L}/-]*$/u.test(part);
  const locality = (part: string) => meaningful(part) && key(part) !== key(city);
  const primary = location.addressLabel?.trim() || areaParts.find(locality) ||
    addressParts.find(locality) || city || 'Select Location';
  const primaryPattern = new RegExp(`(?<![\\p{L}\\p{N}])${primary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu');
  const secondaryParts: string[] = [];
  for (const part of [...addressParts, ...areaParts, city]) {
    const context = part.replace(primaryPattern, '').replace(/^[\s,;:/-]+|[\s,;:/-]+$/g, '').trim();
    const normalized = key(context);
    if (!context || !meaningful(context) || normalized === key(primary) ||
      normalized === key(location.houseNumber || '') ||
      secondaryParts.some(existing => key(existing) === normalized)) continue;
    secondaryParts.push(context);
    if (secondaryParts.length === 2) break;
  }
  return { primary, secondary: secondaryParts.join(', ') || 'Tap to choose address' };
}
