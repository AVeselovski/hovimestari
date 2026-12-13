"use client";

import { offlineStrip, offlineStripFace, offlineStripGuestLine, offlineStripLine } from "@/components/ui/styles";
import { useAuth } from "@/contexts/AuthContext";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

const PLACES = {
  app: { line: offlineStripLine, strip: offlineStrip },
  guest: { line: offlineStripGuestLine, strip: offlineStripFace },
} as const;

/**
 * One quiet strip over the bottom of the page while the app cannot reach the
 * server. It is laid over the page, so nothing on the page moves when it
 * shows or goes. In the app it sits where toasts show, under them, so a toast
 * covers it while the toast shows. On a guest page it sits at the bottom of
 * the guest column. It is a status, read out once as it appears.
 */
export function OfflineStrip({ place = "app" }: { place?: keyof typeof PLACES }): ReactElement | null {
  const t = useTranslations("shell");
  const online = useOnlineStatus();
  const { status } = useAuth();
  if (online && status !== "offline") return null;

  const { line, strip } = PLACES[place];
  return (
    <div className={line}>
      <p role="status" className={strip}>
        {t("offline")}
      </p>
    </div>
  );
}
