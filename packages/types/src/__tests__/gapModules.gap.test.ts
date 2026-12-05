import { it } from "@jest/globals";
import { loadInOrder } from "./support/gapModules.js";

// No import cycle between the gap's modules, with gap.ts loaded first.
it("loads gap.ts first, then the others, without a cycle", () => loadInOrder(["gap", "days", "dayGap"]));
