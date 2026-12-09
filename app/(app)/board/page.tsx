import type { Metadata } from "next";
import { Ready } from "@/components/AppShell";
import { BoardView } from "@/components/BoardView";

export const metadata: Metadata = { title: "My board · VDSA Job Tracker" };

export default function BoardPage() {
  return (
    <Ready>
      <BoardView />
    </Ready>
  );
}
