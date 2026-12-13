import type { Metadata } from "next";
import { OnboardingView } from "@/components/OnboardingView";

export const metadata: Metadata = { title: "Welcome · VDSA Jobs" };

export default function OnboardingPage() {
  return <OnboardingView />;
}
