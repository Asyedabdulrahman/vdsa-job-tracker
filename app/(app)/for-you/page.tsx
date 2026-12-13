import type { Metadata } from "next";
import { Ready } from "@/components/AppShell";
import { ForYouView } from "@/components/ForYouView";

export const metadata: Metadata = { title: "For you · VDSA Job Tracker" };

export default function ForYouPage() {
  return (
    <Ready>
      <ForYouView />
    </Ready>
  );
}
