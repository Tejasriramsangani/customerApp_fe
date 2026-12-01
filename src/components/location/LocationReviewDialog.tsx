"use client";

import { useEffect, useRef } from "react";
import { Button, DialogSurface } from "../ui";

const layers: { id: string; dismiss: () => void }[] = [];
const dismissTop = () => layers.at(-1)?.dismiss();
const onLayerKey = (event: KeyboardEvent) => { if (event.key === "Escape") dismissTop(); };

/** Only the top layer handles Back; map/search must not also close their parent editor. */
export function useLocationLayerBack(open: boolean, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const marker = crypto.randomUUID();
    const previousState = history.state;
    history.pushState({ ...previousState, locationLayer: marker }, "");
    const layer = { id: marker, dismiss: () => close.current() };
    if (!layers.length) { window.addEventListener("popstate", dismissTop); window.addEventListener("keydown", onLayerKey); }
    layers.push(layer);
    return () => {
      const index = layers.indexOf(layer); if (index >= 0) layers.splice(index, 1);
      if (!layers.length) { window.removeEventListener("popstate", dismissTop); window.removeEventListener("keydown", onLayerKey); }
      if (history.state?.locationLayer === marker) history.replaceState(previousState, "");
    };
  }, [open]);
}

export function LocationReviewDialog({ title, children, onEdit, onConfirm, busy = false, confirmLabel = "Confirm", editLabel = "Edit Details" }: {
  title: string; children: React.ReactNode; onEdit: () => void; onConfirm: () => void; busy?: boolean; confirmLabel?: string; editLabel?: string;
}) {
  useLocationLayerBack(true, () => { if (!busy) onEdit(); });
  return <div className="absolute inset-0 z-[100] bg-black/50 flex items-center justify-center p-5" onClick={() => { if (!busy) onEdit(); }}>
    <DialogSurface label={title} onClose={() => { if (!busy) onEdit(); }} className="w-full max-w-sm max-h-full overflow-y-auto rounded-[22px] bg-white p-5 space-y-4" onClick={event => event.stopPropagation()}>
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      <div className="text-sm leading-relaxed text-slate-600">{children}</div>
      <div className="flex gap-3">
        <Button className="flex-1 rounded-xl bg-slate-100 p-3 text-sm font-semibold" disabled={busy} onClick={onEdit}>{editLabel}</Button>
        <Button className="flex-1 rounded-xl bg-brand text-white p-3 text-sm font-semibold disabled:opacity-60" disabled={busy} onClick={onConfirm}>{busy ? "Saving…" : confirmLabel}</Button>
      </div>
    </DialogSurface>
  </div>;
}
