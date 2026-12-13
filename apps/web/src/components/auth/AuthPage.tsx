"use client";

import { OfflineStrip } from "@/components/shell/OfflineStrip";
import { authColumn } from "@/components/ui/styles";
import { restoreFocus } from "@/lib/lastInputModality";
import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactElement, type ReactNode } from "react";

/**
 * The frame of every guest page: the wordmark, the page title, and one
 * column that fills a phone and stays readable on a wide screen. The column
 * is anchored to the top at every width, so the wordmark and the title sit
 * at the same place on every guest page and nothing above a form moves when
 * its content changes. While the app is offline a strip over the column's
 * bottom says so, laid over the page so nothing moves.
 */
export function AuthPage({
  title,
  titleId,
  focusTitle = false,
  children,
}: {
  title: string;
  /** The title's id, for a form on the page that takes its name from it. */
  titleId?: string;
  /**
   * Focus the title as the page appears, for a page that replaces another
   * in place, so a screen reader starts at its title. Never a field on a
   * phone, which would raise the keyboard. No ring after a tap.
   */
  focusTitle?: boolean;
  children: ReactNode;
}): ReactElement {
  const t = useTranslations("common");
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusTitle) restoreFocus(titleRef.current);
  }, [focusTitle]);

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <main
        className={`${authColumn} w-full pt-[calc(var(--safe-top)+2.5rem)] pb-[calc(var(--safe-bottom)+var(--spacing-guest-end))] md:pt-24`}
      >
        <p className="font-display text-2xl font-semibold tracking-tight text-ink">{t("appName")}</p>
        <div className="mt-2 mb-8 rule-dashed" />
        <h1
          ref={titleRef}
          id={titleId}
          tabIndex={focusTitle ? -1 : undefined}
          className="mb-6 font-display text-title font-medium text-ink focus:outline-none md:text-title-lg"
        >
          {title}
        </h1>
        {children}
      </main>
      <OfflineStrip place="guest" />
    </div>
  );
}
