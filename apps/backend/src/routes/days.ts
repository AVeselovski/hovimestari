import {
  DayParamSchema,
  DayRangeQuerySchema,
  DaysUntrackedBodySchema,
  SuggestionsQuerySchema,
} from "@hovimestari/types";
import { Router, type Router as IRouter } from "express";
import { parseBody, parseQuery } from "../lib/parseBody.js";
import { contextFor } from "../lib/requestContext.js";
import { authenticate } from "../middleware/authenticate.js";
import { getDay, getDayRange } from "../services/reads/days.js";
import { getSuggestions } from "../services/reads/gap.js";
import { setDaysUntracked } from "../services/writes/untrackedDays.js";

// Thin: parse, build the context, call one service, send. The MCP tools call
// the same services.

export const daysRouter: IRouter = Router();
daysRouter.use(authenticate);

// GET /days?from=&to=. Every day of the range, without entries, and their average day.
daysRouter.get("/", async (req, res) => {
  const range = parseQuery(DayRangeQuerySchema, req.query);
  res.status(200).json(await getDayRange(await contextFor(req), range));
});

// PUT /days/untracked. Marks the dates untracked, or takes the mark off. The same again changes nothing.
daysRouter.put("/untracked", async (req, res) => {
  const body = parseBody(DaysUntrackedBodySchema, req.body);
  const { value } = await setDaysUntracked(await contextFor(req), body);
  res.status(200).json(value);
});

// GET /days/:date. A date, or `today` for the user's today.
daysRouter.get("/:date", async (req, res) => {
  const param = parseBody(DayParamSchema, req.params.date);
  const ctx = await contextFor(req);
  res.status(200).json(await getDay(ctx, param === "today" ? ctx.today : param));
});

// GET /days/:date/suggestions?includeOver=&limit=. The day's gap and the
// person's library ranked against it. A past day, an untracked day and a day
// without targets answer gap null and no suggestions.
daysRouter.get("/:date/suggestions", async (req, res) => {
  const param = parseBody(DayParamSchema, req.params.date);
  const query = parseQuery(SuggestionsQuerySchema, req.query);
  const ctx = await contextFor(req);
  res.status(200).json(await getSuggestions(ctx, param === "today" ? ctx.today : param, query));
});
