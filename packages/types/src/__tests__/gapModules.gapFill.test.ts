import { it } from "@jest/globals";
import { loadInOrder } from "./support/gapModules.js";

// No import cycle between the gap's modules, with gapFill.ts loaded first.
it("loads gapFill.ts first, then the others, without a cycle", () => loadInOrder(["gapFill", "gap", "days", "dayGap"]));
