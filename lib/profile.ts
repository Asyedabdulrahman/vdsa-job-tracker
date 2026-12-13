/** A member's profile, as the screens see it. Shared by the browser and the server. */
import type { MatchProfile } from "./match";

export type MemberStatus = "student" | "working" | "break";

export const MEMBER_STATUS_LABEL: Record<MemberStatus, string> = {
  student: "Student / fresher",
  working: "Working",
  break: "On a break / between jobs",
};

export const HELP_TOPICS = [
  "DSA",
  "System design",
  "Mock interviews",
  "Resume review",
  "Frontend",
  "Backend",
  "Data / ML",
  "DevOps / Cloud",
  "Career switch",
  "Salary negotiation",
] as const;

export const ROLE_OPTIONS = [
  "Software engineer",
  "Backend developer",
  "Frontend developer",
  "Full stack developer",
  "Mobile developer",
  "Data analyst",
  "Data engineer",
  "ML engineer",
  "DevOps / Cloud engineer",
  "QA / Test engineer",
  "Embedded engineer",
] as const;

export const CITY_OPTIONS = ["Bengaluru", "Chennai", "Hyderabad", "Pune", "Mumbai", "Delhi NCR", "Kolkata", "Coimbatore", "Kochi", "Ahmedabad"] as const;

export interface Profile {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "member" | "admin";
  status: MemberStatus;
  yearsExperience: number;
  currentCompany: string;
  currentRole: string;
  batch: string;
  headline: string;
  targetRoles: string[];
  locations: string[];
  openToRemote: boolean;
  linkedin: string;
  github: string;
  portfolio: string;
  canReferAt: string[];
  helpTopics: string[];
  referralCapacity: number;
  /** Skills on the profile. */
  skills: string[];
  /** Found in the resume, waiting for the member to confirm. */
  suggestedSkills: string[];
  /** Marked "Not yet" while tailoring: the member's learn-next list. */
  learning: string[];
  goal: number;
  sprintStart: string;
  onboarded: boolean;
  hasResume: boolean;
}

export type ProfilePatch = Partial<Omit<Profile, "id" | "email" | "role" | "onboarded" | "hasResume" | "suggestedSkills" | "learning">>;

export function matchProfileOf(p: Pick<Profile, "skills" | "yearsExperience" | "locations" | "openToRemote" | "targetRoles">): MatchProfile {
  return { skills: p.skills, yearsExperience: p.yearsExperience, locations: p.locations, openToRemote: p.openToRemote, targetRoles: p.targetRoles };
}

export interface CompletionStep {
  id: string;
  label: string;
  done: boolean;
  href: string;
}

/** What makes a profile useful for matching and referrals, and how far along it is. */
export function profileCompletion(p: Profile): { percent: number; steps: CompletionStep[] } {
  const steps: CompletionStep[] = [
    { id: "basics", label: "Name and phone", done: !!p.name && !!p.phone, href: "/profile" },
    { id: "roles", label: "Roles you want", done: p.targetRoles.length > 0, href: "/profile" },
    { id: "locations", label: "Preferred cities", done: p.locations.length > 0 || p.openToRemote, href: "/profile" },
    { id: "resume", label: "Upload your resume", done: p.hasResume, href: "/resume" },
    { id: "skills", label: "At least 5 skills", done: p.skills.length >= 5, href: "/profile#skills" },
    { id: "links", label: "LinkedIn or GitHub", done: !!p.linkedin || !!p.github, href: "/profile" },
  ];
  const done = steps.filter((s) => s.done).length;
  return { percent: Math.round((done / steps.length) * 100), steps };
}

/** First name for the greeting. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";
