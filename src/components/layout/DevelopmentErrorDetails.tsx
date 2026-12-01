"use client";

import { useEffect } from 'react';

/** Preserve the source stack when Next's browser log relay prints only a message. */
export function DevelopmentErrorDetails() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    const report = (event: ErrorEvent) => {
      if (!event.message.includes('removeChild')) return;
      console.error('[Customer App DOM error details]', JSON.stringify({
        message: event.message,
        source: event.filename,
        line: event.lineno,
        column: event.colno,
        stack: event.error instanceof Error ? event.error.stack : null,
        url: window.location.href,
      }));
    };
    window.addEventListener('error', report);
    return () => window.removeEventListener('error', report);
  }, []);
  return null;
}
