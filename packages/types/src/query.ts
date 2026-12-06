import { z } from "zod";

/**
 * A query string flag, as Express hands it over: "true" or "false", never
 * Boolean(value), which would read "false" as true. Any other text is refused.
 */
export const queryFlag = z.enum(["true", "false"]).transform((v) => v === "true");
