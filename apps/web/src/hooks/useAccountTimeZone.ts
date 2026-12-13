"use client";

import { useOptionalAuth } from "@/contexts/AuthContext";
import { meQuery } from "@/lib/queryOptions";
import { DEFAULT_TIME_ZONE, type Me } from "@hovimestari/types";
import { useQuery } from "@tanstack/react-query";

// ---------------------------------------------------------------------------
// The account's time zone, for showing an instant on the person's clock.
// The app keeps it in step with the device at start-up
// (lib/deviceTimeZone.ts). Read from the account, so every screen shows one
// zone, the one the app's days follow.
// ---------------------------------------------------------------------------

/** An account, or what is known of its zone. */
type ZoneHolder = { timeZone?: Me["timeZone"] | null } | null | undefined;

/**
 * The one order every reader of the account's zone follows: the account last
 * answered, where a zone change puts it, then the signed-in user, then
 * Helsinki, as the server reads an account with no zone.
 */
export function accountTimeZoneOf(me: ZoneHolder, user: ZoneHolder): string {
  return me?.timeZone ?? user?.timeZone ?? DEFAULT_TIME_ZONE;
}

/** The account's IANA time zone, such as "Europe/Helsinki". */
export function useAccountTimeZone(): string {
  const auth = useOptionalAuth();
  // Read from the cache only. This part never asks for the account.
  const { data: me } = useQuery({ ...meQuery(), enabled: false });
  return accountTimeZoneOf(me, auth?.user);
}
