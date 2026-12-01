> Update: the local address-update endpoint and complete edit navigation are now implemented. See [address-edit-flow.md](address-edit-flow.md). Earlier limitations below describe the previous release; no production deployment is implied.

# Location UI and synchronization fixes

## Diagnosed causes

- Address menus used fixed positioning inside `.customer-mobile-shell`, which has `transform: translateZ(0)` and hidden overflow. Viewport coordinates were applied inside a transformed containing block. Menus now portal to `document.body` and retain viewport-based positioning.
- Booking and location selection rendered independent address-card implementations. Booking still showed PRIMARY, highlighted the full card, and had no shared edit/delete menu.
- Search hardcoded Turn on Location and used the default primary button variant, producing a yellow CTA regardless of permission.
- The search input combined a native `type=search` cancel control with a custom clear button.
- Retry visibility did not exclude map movement and stored a retry point at every lookup start rather than only after failure.

## Implementation

`SavedAddressList` provides shared selected-first ordering, formatting, SELECTED-only indicators, populated edit UI, deletion confirmation, portal menus, keyboard focus and Back handling. `useSavedAddresses` uses the authenticated identity, existing endpoint and address-change event in both selectors, with request sequencing to reject stale responses. Account-management primary controls remain untouched.

`useLocationAccess` exposes one shared permission snapshot. Actual permission checks on mount, focus, visibility and native resume update all subscribers. Search uses that state and the parent's existing GPS request handler. Query clearing keeps focus and uses only the custom X.

The GPS visualization uses Google Maps OverlayView projection for a fixed 10px dot and a separate decorative 76px CSS wave. It does not represent or modify accuracy in meters; reported GPS accuracy remains internal data. The overlay does not intercept gestures, responds to map projection changes, respects reduced motion, and removes its DOM on cleanup.

Lookup retry is created only for an unusable/failed result, hidden during movement/loading, and reads the current map center when tapped. Location Details no longer displays an account-saving message. Its Cancel and Save buttons share 48px minimum height and 12px corners; Cancel uses gold and Save uses green.

Required Google map and standalone Places attribution remains intact.

## Modified application files

- `src/components/location/SavedAddressList.tsx` (new)
- `src/components/location/useSavedAddresses.ts` (new)
- `src/components/location/MapPinPicker.module.css` (new)
- `src/components/location/LocationSelectionFlow.tsx`
- `src/components/location/LocationSelectionFlow.module.css`
- `src/components/location/LocationSearchScreen.tsx`
- `src/components/location/LocationSearchScreen.module.css`
- `src/components/location/MapPinPicker.tsx`
- `src/components/location/useLocationAccess.tsx`
- `src/components/location/LocationScreenHeader.module.css`
- `src/components/booking/PickupAddressSelector.tsx`
- `src/components/profile/AddAddressForm.tsx`
- `src/lib/google-maps.ts`

## Validation

- TypeScript and targeted lint passed.
- Eighteen isolated location-flow regression checks passed.
- Eleven targeted synchronization/menu/search/retry/button checks passed, including a 1440px-wide viewport with the centered mobile shell.
- Twelve mobile card/search checks passed at 360px, 390px and 412px widths.
- Actual Google Maps JavaScript SDK in Chrome: anchored 10px GPS dot, changing CSS wave transform, and reduced-motion behavior passed. GPS and backend data remained synthetic fixtures.
- No real customer address was saved/deleted, no APK was rebuilt, and no AWS deployment occurred.

## Remaining limitations

The backend still has no saved-address update endpoint. Edit opens populated values and explicitly reports that persisting updates is unavailable; it never deletes/recreates records or calls an invented endpoint. Implementing ownership-checked address updates requires separately reviewed backend work.

Real Android Settings/resume, hardware Back, real GPS acquisition and WebView overlay animation remain physical-device tests. The source changes do not update an already installed APK.
