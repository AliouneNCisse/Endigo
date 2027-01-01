"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/usage";

/** Notices errors that nothing else caught, anywhere on the site. */
export function ErrorReports() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => reportError(e.error);
    const onRejection = (e: PromiseRejectionEvent) => reportError(e.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
