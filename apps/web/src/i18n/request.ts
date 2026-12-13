import { getRequestConfig } from "next-intl/server";

// The catalog's locale. Interface copy is English, so this is a constant.
// The copy's language variety, which a list of names in a line is joined in,
// is COPY_LOCALE in copyLocale.ts. Formatting dates and numbers for a user's
// locale is a separate matter and reads neither.
export default getRequestConfig(async () => ({
  locale: "en",
  messages: (await import("../../messages/en.json")).default,
}));
