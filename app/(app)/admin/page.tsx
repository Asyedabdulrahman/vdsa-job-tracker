import type { Metadata } from "next";
import { AdminOnly, Ready } from "@/components/AppShell";
import { AdminView } from "@/components/AdminView";

export const metadata: Metadata = { title: "Admin · VDSA Job Tracker" };

export default function AdminPage() {
  return (
    <Ready>
      <AdminOnly>
        <AdminView />
      </AdminOnly>
    </Ready>
  );
}
