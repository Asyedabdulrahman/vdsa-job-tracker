import type { Metadata } from "next";
import { Ready } from "@/components/AppShell";
import { AdminView } from "@/components/AdminView";

export const metadata: Metadata = { title: "Admin · VDSA Job Tracker" };

export default function AdminPage() {
  return (
    <Ready>
      <AdminView />
    </Ready>
  );
}
