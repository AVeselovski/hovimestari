import { desc, sql, type SQL } from "drizzle-orm";
import { foods } from "../db/schema/index.js";
import { readingsOf, upcEOf } from "../lib/openFoodFacts/gtin.js";

/**
 * Which own food a barcode finds when several hold a form of it: the one changed last, then the higher id.
 * A lookup and a food's detail name the same food by it.
 */
export const ownFoodScanOrder = [desc(foods.updatedAt), desc(foods.id)] as const;

/** A barcode column or value padded to 14 digits, the form every GTIN form of one code shares. */
export const padded = (column: SQL | typeof foods.barcode): SQL => sql`lpad(${column}, 14, '0')`;

/**
 * Whether a food's barcode is any form of `code`, the rule a lookup finds an own food by: the code, or one of
 * its readings' 14-digit forms (`gtins`), once both sides are padded to 14 digits, or the UPC-E that
 * zero-suppresses one of those readings, as typed.
 */
export function barcodeIsAnyFormOf(code: string, gtins: readonly string[]): SQL {
  const forms = [...new Set([code.padStart(14, "0"), ...gtins])];
  const upcE = gtins.map(upcEOf).filter((c): c is string => c !== null);
  const anyForm = sql`${padded(foods.barcode)} IN (${sql.join(
    forms.map((f) => sql`${f}`),
    sql`, `,
  )})`;
  if (upcE.length === 0) return anyForm;
  return sql`(${anyForm} OR ${foods.barcode} IN (${sql.join(
    upcE.map((c) => sql`${c}`),
    sql`, `,
  )}))`;
}

/**
 * The same rule for a barcode a kept product holds: its 13 digits, or a GTIN-8's 8, which is never read as a
 * UPC-E.
 */
export const barcodeIsAnyFormOfStored = (barcode: string): SQL =>
  barcodeIsAnyFormOf(
    barcode,
    readingsOf(barcode, barcode.length === 8 ? "ean_8" : undefined).map((r) => r.gtin),
  );
