import { GroceriesTab } from "@/components/groceries/GroceriesTab";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactElement } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shell.tabs");
  return { title: t("groceries") };
}

export default function GroceriesPage(): ReactElement {
  return <GroceriesTab />;
}
