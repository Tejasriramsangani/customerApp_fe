# Saved-address editing: local implementation

## Diagnosis and changes

The editor was hosted in a document-level modal while its map/search/review portals targeted the lower mobile shell. The editor covered the map. Nested Back listeners also dismissed every open layer. The editor now supplies its own portal host to the existing form, and one stack dispatches Back to only the top layer. The form stays mounted, retaining entered fields, while the map opens at the saved coordinates. A stable initial-place object prevents background refreshes from resetting a newly confirmed location.

The backend did not previously expose an update-address endpoint. This change adds authenticated customer-only `PUT /api/v1/customer/addresses/:id` locally. It validates editable fields and coordinates and uses an atomic `_id` + authenticated `userId` filter, `upsert: false`, and `returnDocument: after`. It cannot change ownership, IDs, created time, or primary flags. Missing or non-owned records return 404; invalid inputs return 400. It does not create, delete, or count addresses, so edits work at the existing address limit.

For an existing address the form displays **Save Changes**, opens **Confirm Details**, then sends PUT to that original ID. New addresses still use POST. Failed saves retain the reviewed values; a submission ref prevents duplicate requests. A successful selected-address edit updates pickup context and retains the selected ID. The existing address-change event refreshes both selection interfaces, and Profile now uses the same address-loading hook.

Search and current-location controls share a normal flex-column layout with a 12px gap and 49px target height. Only the GPS center dot increased to 14px with #4285F4 fill and a 2px white border. The 76px wave and its 2.4-second animation are unchanged. The existing native dashed polyline uses #4285F4, 3px weight and 0.9 symbol opacity.

## Files changed

Frontend:
- `src/components/location/LocationSearchScreen.tsx`
- `src/components/location/LocationSearchScreen.module.css`
- `src/components/location/MapPinPicker.tsx`
- `src/components/location/MapPinPicker.module.css`
- `src/components/location/LocationReviewDialog.tsx`
- `src/components/location/SavedAddressList.tsx`
- `src/components/profile/AddAddressForm.tsx`
- `src/components/profile/ProfileScreen.tsx`
- `src/lib/google-maps.ts`

Backend (`aslikaata_be`):
- `src/modules/customers/customers.controller.ts`
- `src/modules/customers/customers.service.ts`
- `src/modules/customers/dto/customer.dto.ts`
- `test/customer-address-update.spec.ts` (new)

## Validation

- Backend TypeScript compilation passed. Sixty-one tests passed across new address-update tests and existing address, location, staff-role and pickup-state regressions.
- Controller HTTP tests cover customer authentication/roles, validation, ownership isolation, no upsert/create/delete, same ID/new coordinates, optional-field clearing and preserved primary metadata. Models and the test authentication guard are isolated fixtures; no MongoDB connection or production auth bypass is used.
- Twelve isolated browser edit checks passed: populated values, saved-coordinate map opening without GPS, Back without losing the editor, search/manual adjustment, preserved fields, review before update, failure/retry, duplicate-click guard, unchanged ID, latest coordinates, selected-context refresh and updated Profile saved-address display. No create API is called for edits.
- Existing eighteen browser flow regressions passed with intercepted APIs.
- Actual Google Maps SDK in Chrome verified the 14px anchored dot, unchanged animated wave and reduced-motion response; GPS/backend data were synthetic.
- Frontend TypeScript and targeted lint passed with no errors. ProfileScreen retains six existing unused-variable/dependency warnings.

## Deployment and device limits

No real customer address was updated, no MongoDB records were changed by validation, no server was started/restarted by this task, no APK was rebuilt, and no AWS deployment occurred. No credentials or production environment settings changed.

The backend used by the running app must receive the new route before live editing can work. The previous geo-only release patch does **not** include this customer-update endpoint. It needs a separately reviewed backend release. Do not copy local environment files or test against the unverified remote database. Use an isolated database for controlled persistence testing.

Android WebView, Settings/resume, hardware Back, and real GPS remain physical-device validation items. Already installed APKs do not automatically receive the source changes.
