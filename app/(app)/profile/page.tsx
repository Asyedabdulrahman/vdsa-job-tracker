import type { Metadata } from "next";
import { Ready } from "@/components/AppShell";
import { ProfileView } from "@/components/ProfileView";

export const metadata: Metadata = { title: "My profile · VDSA Job Tracker" };

export default function ProfilePage() {
  return (
    <Ready>
      <ProfileView />
    </Ready>
  );
}
