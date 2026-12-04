"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { apiClient } from "../../lib/api-client";
import type { SavedAddress } from "../../lib/address-helpers";

/** Both pickup selectors use the same endpoint, identity scope and invalidation event. */
export function useSavedAddresses(enabled = true) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const owner = enabled && isAuthenticated ? user?.id || "" : "";
  const sequence = useRef(0);
  const currentOwner = useRef(owner);
  useEffect(() => { currentOwner.current = owner; }, [owner]);
  const [result, setResult] = useState<{ owner: string; list: SavedAddress[]; loaded: boolean; error: string }>({ owner: "", list: [], loaded: false, error: "" });
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    if (!owner) { setResult({ owner: "", list: [], loaded: true, error: "" }); return []; }
    const delays = [0, 400, 1000];
    for (let attempt = 0; attempt < delays.length; attempt++) {
      if (delays[attempt] > 0) {
        await new Promise((r) => window.setTimeout(r, delays[attempt]));
        if (request !== sequence.current || currentOwner.current !== owner) return [];
      }
      try {
        const response = await apiClient.get<SavedAddress[]>("/customer/addresses");
        if (request !== sequence.current || currentOwner.current !== owner) return [];
        if (response.success && Array.isArray(response.data)) {
          setResult({ owner, list: response.data, loaded: true, error: "" });
          return response.data;
        }
      } catch {
        // Retry on transient failure
      }
    }
    if (request === sequence.current && currentOwner.current === owner) {
      setResult((previous) => ({
        owner,
        list: previous.owner === owner ? previous.list : [],
        loaded: true,
        error: "Could not load your saved addresses. Please retry.",
      }));
    }
    return [];
  }, [owner]);
  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    const update = () => { if (document.visibilityState !== "hidden") void refresh(); };
    window.addEventListener("aslikaata:addresses-changed", update);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer); sequence.current += 1;
      window.removeEventListener("aslikaata:addresses-changed", update);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [refresh]);
  return { owner, addresses: result.owner === owner ? result.list : [],
    loading: enabled && (isLoading || result.owner !== owner || !result.loaded),
    error: result.owner === owner ? result.error : "", refresh };
}
