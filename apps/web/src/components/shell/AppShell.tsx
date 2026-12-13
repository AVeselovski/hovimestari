"use client";

import { scrollAreaEnd } from "@/components/ui/styles";
import { ToastProvider, ToastRegion } from "@/components/ui/Toast";
import { usePathname } from "next/navigation";
import type { ReactElement, ReactNode } from "react";
import { AppHeader } from "./AppHeader";
import { OfflineStrip } from "./OfflineStrip";
import { SideRail } from "./SideRail";
import { TabBar } from "./TabBar";
import { tabOf } from "./tabs";

/**
 * The signed-in frame. The viewport's full height, with `<main>` as the only
 * scroll container: the header and the tab bar never move, and a sheet locks
 * `<main>` alone. Below `md` the tab bar sits at the bottom. From `md` the
 * side rail takes its place. Both are mounted and CSS shows one, so the
 * first paint is right at any width. Each tab page owns its content and the
 * shell never changes to add a screen. `<main>` is positioned, so an absolutely
 * placed element inside a page, such as a visually hidden label, scrolls with
 * it and never makes the document itself scroll. From `md` `<main>` keeps the
 * bottom inset at its end (`scrollAreaEnd`), so the toasts' line above that
 * inset clears every page's end room. The shell holds the one toast region,
 * above the tab bar and under every sheet, and the offline strip one layer
 * under it. Both are fixed, outside the column, so neither moves the page.
 */
export function AppShell({ children }: { children: ReactNode }): ReactElement {
  const active = tabOf(usePathname());
  return (
    <ToastProvider>
      <div className="flex h-dvh bg-bg">
        <SideRail active={active} />
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader active={active} />
          <main className={`relative min-h-0 flex-1 overflow-y-auto overscroll-contain ${scrollAreaEnd}`}>
            {children}
          </main>
          <TabBar active={active} />
        </div>
      </div>
      <OfflineStrip />
      <ToastRegion />
    </ToastProvider>
  );
}
