import { FillAlternativesBodySchema, FillProposeBodySchema } from "@hovimestari/types";
import { Router, type Router as IRouter } from "express";
import { parseBody } from "../lib/parseBody.js";
import { contextFor } from "../lib/requestContext.js";
import { authenticate } from "../middleware/authenticate.js";
import { fillAlternatives, proposeFillFor } from "../services/reads/gap.js";

// Thin: parse, build the context, call one service, send. Both are reads with
// a body: they write nothing and are safe to repeat. The MCP tools
// propose_fill and get_fill_alternatives call the same services.

export const fillsRouter: IRouter = Router();
fillsRouter.use(authenticate);

// POST /fills/propose. A proposal for each chosen day, from the person's library.
fillsRouter.post("/propose", async (req, res) => {
  const body = parseBody(FillProposeBodySchema, req.body);
  res.status(200).json(await proposeFillFor(await contextFor(req), body));
});

// POST /fills/alternatives. What else fits a day of a proposal in place of one item.
fillsRouter.post("/alternatives", async (req, res) => {
  const body = parseBody(FillAlternativesBodySchema, req.body);
  res.status(200).json(await fillAlternatives(await contextFor(req), body));
});
