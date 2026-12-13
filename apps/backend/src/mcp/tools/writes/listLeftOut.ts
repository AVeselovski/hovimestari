import { GAP_KINDS, MAX_LEFT_OUT_SOURCES, MAX_MEAL_SOURCE_LENGTH } from "@hovimestari/types";
import { z } from "zod";
import { recordedSetListLeftOut, replayListLeftOut } from "../../../services/writes/recorded/listLeftOut.js";
import { writeInput } from "../../inputs.js";
import { defineWriteTool } from "./run.js";

// What the gap's list leaves out, through the recorded service, which calls
// the service PUT /users/me/list-left-out calls. The sources are passed as
// given: the route's schema trims them, drops a repeat and checks the limits,
// so the tool refuses exactly what the route refuses. The answer is the
// stored choice, as get_suggestions answers it in leftOut.

export const setListLeftOutTool = defineWriteTool({
  name: "set_list_left_out",
  description:
    "Set what the gap's list leaves out: whole kinds of item, and saved meals from chosen sources. get_suggestions, propose_fill and get_fill_alternatives then leave them out. Send the whole choice: it replaces the one stored, so read leftOut from get_suggestions first and keep what the person did not ask to change. No kinds and no sources lists everything. A source matches a saved meal's source exactly as written, so take it from list_saved_meals. Answers the stored choice as leftOut.",
  inputSchema: writeInput({
    kinds: z
      .array(z.enum(GAP_KINDS))
      .describe("The kinds left out whole: recipe, saved_meal, food. An empty list leaves no kind out."),
    sources: z
      .array(z.string())
      .describe(
        `Saved-meal sources left out, each 1 to ${MAX_MEAL_SOURCE_LENGTH} characters, at most ${MAX_LEFT_OUT_SOURCES}. Spaces at either end and repeats are dropped first. An empty list leaves no source out.`,
      ),
  }),
  destructive: true,
  async run({ kinds, sources }, { service, via }) {
    const { outcome, value } = await recordedSetListLeftOut(service, via, { kinds, sources });
    return { outcome, data: value };
  },
  replay: replayListLeftOut,
});
