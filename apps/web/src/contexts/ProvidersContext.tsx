"use client";

import type { OfferedProviders } from "@/lib/providers";
import { createContext, useContext, useMemo, type ReactElement, type ReactNode } from "react";

// What this deployment offers a signed-out visitor: Google sign-in, and a
// password reset by mail. The guest layout reads it from the backend on the
// server (`GET /auth/providers`) and hands it to the guest pages through this
// context, so the first paint already matches the backend.

const ProvidersContext = createContext<OfferedProviders>({ google: false, passwordReset: true });

export function ProvidersProvider({
  google,
  passwordReset = true,
  children,
}: {
  google: boolean;
  /** Left out, as an older server leaves it out: reset is on. */
  passwordReset?: boolean;
  children: ReactNode;
}): ReactElement {
  const value = useMemo(() => ({ google, passwordReset }), [google, passwordReset]);
  return <ProvidersContext.Provider value={value}>{children}</ProvidersContext.Provider>;
}

export function useGoogleAvailable(): boolean {
  return useContext(ProvidersContext).google;
}

/** Whether the server can send a password reset link by mail. */
export function usePasswordResetAvailable(): boolean {
  return useContext(ProvidersContext).passwordReset;
}
