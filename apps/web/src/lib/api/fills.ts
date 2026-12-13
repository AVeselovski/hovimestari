import { api } from "@/lib/api";
import type { FillAlternatives, FillAlternativesBody, FillProposal, FillProposeBody } from "@hovimestari/types";

/**
 * A proposal as the web reads it, a plain cast of the body. A server from
 * before `repeatedItems` answers without it, so it may be missing. The web
 * computes the repeats from the rows it shows and never reads the field.
 */
export type FillProposalAnswer = Omit<FillProposal, "repeatedItems"> & {
  repeatedItems?: FillProposal["repeatedItems"];
};

/**
 * `POST /fills/propose`: a proposal of planned entries from the person's
 * library for each date, in date order. The items of the proposals already
 * shown count as used on their dates, so a second ask starts its choice
 * elsewhere. A read: it writes nothing and is safe to repeat.
 */
export async function proposeFill(body: FillProposeBody): Promise<FillProposalAnswer> {
  const res = await api.post<FillProposalAnswer>("/fills/propose", body);
  return res.data;
}

/**
 * `POST /fills/alternatives`: up to five items that fit `date` in place of
 * `replace`, ranked with the rest of that day's proposal added and the whole
 * proposal counted as used. A read.
 */
export async function getFillAlternatives(body: FillAlternativesBody): Promise<FillAlternatives> {
  const res = await api.post<FillAlternatives>("/fills/alternatives", body);
  return res.data;
}
