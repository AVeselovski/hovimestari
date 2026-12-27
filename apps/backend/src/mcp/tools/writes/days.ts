import { MAX_UNTRACKED_DATES, type DaysUntrackedResult } from "@hovimestari/types";
import { z } from "zod";
import { recordedSetDaysUntracked, replayDaysUntracked } from "../../../services/writes/recorded/untrackedDays.js";
import { dateIn, DayDate, writeInput } from "../../inputs.js";
import { defineWriteTool } from "./run.js";

// The untracked mark, through the recorded service, which calls the service
// PUT /days/untracked calls. A date may be `today`, the person's today. The
// days are answered without their entries, as get_days reads them.

const asRead = ({ changedDates, days }: DaysUntrackedResult) => ({
  changedDates,
  days: days.map(({ entries: _entries, ...day }) => day),
});

export const setDaysUntrackedTool = defineWriteTool({
  name: "set_days_untracked",
  description:
    "Mark one or several days as untracked, or take the mark off with untracked false. The person says a day is untracked when they did not log everything on it. It keeps its entries and figures, has no positions and no gap, and counts in no average. Answers the dates that changed and the days as they are now.",
  inputSchema: writeInput({
    dates: z
      .array(DayDate)
      .min(1)
      .max(MAX_UNTRACKED_DATES)
      .describe(`1 to ${MAX_UNTRACKED_DATES} dates, YYYY-MM-DD, or today. Any date, with entries or without.`),
    untracked: z.boolean().describe("true marks the days untracked, false takes the mark off."),
  }),
  destructive: true,
  async run({ dates, untracked }, { service, via }) {
    const { outcome, value } = await recordedSetDaysUntracked(service, via, {
      dates: dates.map((date) => dateIn(date, service.today)),
      untracked,
    });
    return { outcome, data: asRead(value) };
  },
  replay: async (service, replay) => asRead(await replayDaysUntracked(service, replay)),
});
