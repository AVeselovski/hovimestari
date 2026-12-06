import { PageContainer } from "@/components/ui/PageContainer";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactElement } from "react";
import { AccountSection } from "./_components/AccountSection";
import { AppearanceSection } from "./_components/AppearanceSection";
import { ConnectedAiSection } from "./_components/ConnectedAiSection";
import { FoodDataSection } from "./_components/FoodDataSection";
import { FoodNamesSection } from "./_components/FoodNamesSection";
import { GroceriesSection } from "./_components/GroceriesSection";
import { SignInMethodsSection } from "./_components/SignInMethodsSection";
import { TargetsSection } from "./_components/TargetsSection";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shell.tabs");
  return { title: t("settings") };
}

export default function SettingsPage(): ReactElement {
  return (
    <PageContainer className="space-y-6">
      <TargetsSection />
      <FoodNamesSection />
      <GroceriesSection />
      <AppearanceSection />
      <ConnectedAiSection />
      <SignInMethodsSection />
      <AccountSection />
      <FoodDataSection />
    </PageContainer>
  );
}
