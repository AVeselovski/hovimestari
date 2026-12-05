import { DayLauncher, useLogSheet, type DayLauncherProps } from "@/components/day/DayLauncher";
import type { ReactElement } from "react";

/** The launcher with the log sheet's open state, as the Day tab keeps it. */
export function Launcher(props: Omit<DayLauncherProps, "sheet">): ReactElement {
  const sheet = useLogSheet();
  return <DayLauncher {...props} sheet={sheet} />;
}
