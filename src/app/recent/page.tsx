import type { Metadata } from "next";
import { RecentFiles } from "@/components/home/Lists";
import { PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Recent" };

export default function Page() {
  return (
    <>
      <PageTitle title="Recent files">Kept in this browser only.</PageTitle>
      <RecentFiles />
    </>
  );
}
