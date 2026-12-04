import type { Metadata } from "next";
import { Favorites } from "@/components/home/Lists";
import { PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Favorites" };

export default function Page() {
  return (
    <>
      <PageTitle title="Favorites">Your pinned tools.</PageTitle>
      <Favorites />
    </>
  );
}
