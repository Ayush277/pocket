import type { Metadata } from "next";
import { SettingsPanel } from "@/components/Settings";
import { PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return (
    <>
      <PageTitle title="Settings">Saved in this browser only.</PageTitle>
      <SettingsPanel />
    </>
  );
}
