import type { PickedPlace } from "../components/profile/AddAddressForm";
import { validCoordinates } from "./location-access";

export function readRecentLocations(scope: string): PickedPlace[] {
  try {
    const data: unknown = JSON.parse(sessionStorage.getItem(`aslikaata:recent:${scope}`) || "[]");
    return Array.isArray(data) ? data.filter((p): p is PickedPlace => !!p && validCoordinates(p.latitude, p.longitude) &&
      [p.areaName, p.city, p.state, p.pincode, p.formattedAddress].every(v => typeof v === "string")).slice(0, 5) : [];
  } catch { return []; }
}
export function rememberLocation(scope: string, place: PickedPlace): PickedPlace[] {
  const list = [place, ...readRecentLocations(scope).filter(p => Math.abs(p.latitude - place.latitude) > .00001 || Math.abs(p.longitude - place.longitude) > .00001)].slice(0, 5);
  try { sessionStorage.setItem(`aslikaata:recent:${scope}`, JSON.stringify(list)); } catch { /* Storage can be unavailable. */ }
  return list;
}
