import { it } from "@jest/globals";
import { loadInOrder } from "./support/gapModules.js";

// No import cycle between the gap's modules, with dayGap.ts loaded first.
it("loads dayGap.ts first, then the others, without a cycle", () => loadInOrder(["dayGap", "days", "gap"]));
