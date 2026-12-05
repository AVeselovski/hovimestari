import { it } from "@jest/globals";
import { loadInOrder } from "./support/gapModules.js";

// No import cycle between the gap's modules, with days.ts loaded first.
it("loads days.ts first, then the others, without a cycle", () => loadInOrder(["days", "dayGap", "gap"]));
