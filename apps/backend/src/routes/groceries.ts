import {
  GroceryBatchesBodySchema,
  GroceryDaysBodySchema,
  GroceryItemBodySchema,
  GroceryLineChangeBodySchema,
  GroceryRemovalsBodySchema,
  GroceryTicksBodySchema,
} from "@hovimestari/types";
import { Router, type Router as IRouter } from "express";
import { parseBody } from "../lib/parseBody.js";
import { contextFor } from "../lib/requestContext.js";
import { statusOf } from "../lib/writeStatus.js";
import { authenticate } from "../middleware/authenticate.js";
import { getGroceryList } from "../services/reads/groceries.js";
import {
  addGroceryItem,
  changeGroceryLine,
  clearGroceryList,
  setGroceryBatches,
  setGroceryDays,
  setGroceryRemovals,
  setGroceryTicks,
} from "../services/writes/groceries.js";

// Thin: parse, build the context, call one service, send. Every write but a
// tick answers the whole list, which the device puts in its cache. A tick
// answers 204: it is the most frequent write, sent on weak connections, and
// the device already shows it.

export const groceriesRouter: IRouter = Router();
groceriesRouter.use(authenticate);

groceriesRouter.get("/", async (req, res) => {
  res.status(200).json(await getGroceryList(await contextFor(req)));
});

// PUT /groceries/list. 201 when it started a list, 200 when it moved one or repeated a request.
groceriesRouter.put("/list", async (req, res) => {
  const body = parseBody(GroceryDaysBodySchema, req.body);
  const { value, outcome } = await setGroceryDays(await contextFor(req), body);
  res.status(statusOf(outcome)).json(value);
});

// DELETE /groceries/list/:id. 204 also when that list is already gone.
groceriesRouter.delete("/list/:id", async (req, res) => {
  await clearGroceryList(await contextFor(req), req.params.id);
  res.status(204).send();
});

groceriesRouter.put("/list/:id/batches", async (req, res) => {
  const body = parseBody(GroceryBatchesBodySchema, req.body);
  const { value } = await setGroceryBatches(await contextFor(req), req.params.id, body);
  res.status(200).json(value);
});

groceriesRouter.put("/list/:id/ticks", async (req, res) => {
  const body = parseBody(GroceryTicksBodySchema, req.body);
  await setGroceryTicks(await contextFor(req), req.params.id, body);
  res.status(204).send();
});

groceriesRouter.put("/list/:id/removals", async (req, res) => {
  const body = parseBody(GroceryRemovalsBodySchema, req.body);
  const { value } = await setGroceryRemovals(await contextFor(req), req.params.id, body);
  res.status(200).json(value);
});

// POST /groceries/list/:id/items. 201 when it added the item, 200 when it repeated an add.
groceriesRouter.post("/list/:id/items", async (req, res) => {
  const body = parseBody(GroceryItemBodySchema, req.body);
  const { value, outcome } = await addGroceryItem(await contextFor(req), req.params.id, body);
  res.status(statusOf(outcome)).json(value);
});

groceriesRouter.patch("/list/:id/lines", async (req, res) => {
  const body = parseBody(GroceryLineChangeBodySchema, req.body);
  const { value } = await changeGroceryLine(await contextFor(req), req.params.id, body);
  res.status(200).json(value);
});
