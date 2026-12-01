> Update: the local address-update endpoint and complete edit navigation are now implemented. See [address-edit-flow.md](address-edit-flow.md). Earlier limitations below describe the previous release; no production deployment is implied.

# Location flow refinements

## Implemented

- Compact location actions; device permission is checked independently of selected coordinates.
- Browser focus/visibility and the existing native LocationAccess plugin's resume event recheck permissions.
- GPS/pickup selection confirms directly. Add New Address uses map, details, review, then the existing create API.
- New-address review retains fields when editing or after a provider/API error. Submission is guarded against duplicates.
- Saved-address cards show SELECTED by pickup address ID, retain primary metadata, and expose separate Edit/Delete controls. Delete requires confirmation.
- Edit opens populated fields but cannot persist changes: the existing backend has no update-address route. The UI explicitly reports this limitation and does not create a duplicate or delete/recreate the address.
- Recent explicit search selections use account-scoped session storage, deduplicate coordinates, and keep five entries. They reopen map selection and are not saved customer addresses.
- Map UI hides raw coordinates and instructional/approximate-location text. Current Location is centered; confirmation has no check icon.
- GPS accuracy uses the actual reported radius. Opacity can pulse, respecting reduced motion; the native dashed straight line is non-interactive. Both overlays clean up when inactive/unmounted.

## Changed application files

- `src/components/location/LocationSelectionFlow.tsx`
- `src/components/location/LocationSelectionFlow.module.css`
- `src/components/location/MapPinPicker.tsx`
- `src/components/location/useLocationAccess.tsx`
- `src/components/location/LocationReviewDialog.tsx` (new)
- `src/components/profile/AddAddressForm.tsx`
- `src/lib/location-access.ts`
- `src/lib/google-maps.ts`
- `src/lib/recent-locations.ts` (new)
- `android/app/src/main/java/com/aslikaata/customer/LocationAccessPlugin.java`

## Validation and limits

TypeScript and targeted lint passed. Eighteen isolated flow checks and fourteen responsive/navigation checks passed. Five storage assertions cover deduplication, limits, order, account isolation, and malformed data.

Browser provider, permission, and backend responses were fixtures, not real GPS or database operations. No production records were changed. Real authenticated save/delete persistence, Android Settings/resume, hardware Back, real GPS accuracy/animation, and Google map overlays still require device/service verification.

The native resume override matches the installed Capacitor Plugin signature. No APK was rebuilt, Android build performed, AWS deployment made, or backend endpoint changed. Installed APKs will not receive these source changes until a separately authorized build.

To complete saved-address editing, first review and approve a validated, ownership-checked backend update endpoint. No unsupported route is called by this implementation.
