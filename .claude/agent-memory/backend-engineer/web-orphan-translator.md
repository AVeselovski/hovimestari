# A web helper that gets its translator passed in must bind it to a typed alias

The web orphan-keys sweep (`apps/web/messages/__tests__/orphanKeys.test.ts`) finds `t("…")` calls only on a translator it can tie to a namespace: `useTranslations("ns")`, or a variable typed `T` where `type T = ReturnType<typeof useTranslations<"ns">>`. A translator read off a parameter object (`words.t`) is invisible, so its keys read as orphans. Write `const t: T = words.t;`. A namespace read by a computed key (`aisles(change.from)`) goes in `DYNAMIC_KEY_NAMESPACES`.
