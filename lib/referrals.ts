/**
 * Reach out: members who can refer at a company or help with a topic, and the requests between
 * members. Shared by the browser and the server.
 */

/** Open (pending) requests a member may have at once. */
export const MAX_OPEN_REQUESTS = 3;
/** Days a request waits for an answer before it expires. */
export const REQUEST_DAYS = 7;

export type RequestKind = "referral" | "guidance";
export type RequestStatus = "pending" | "accepted" | "declined" | "referred" | "expired" | "cancelled";

export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  pending: "Waiting for reply",
  accepted: "Accepted",
  declined: "Declined",
  referred: "Referred",
  expired: "Expired",
  cancelled: "Cancelled",
};

/** A member as shown in the directory: no contact details until a request is accepted. */
export interface Helper {
  id: string;
  name: string;
  headline: string;
  currentCompany: string;
  currentRole: string;
  yearsExperience: number;
  canReferAt: string[];
  helpTopics: string[];
  /** Requests this member can still take this week. */
  slotsLeft: number;
}

export interface Contact {
  email: string;
  phone: string;
  linkedin: string;
  whatsapp: string;
}

export interface ReachRequest {
  id: string;
  kind: RequestKind;
  status: RequestStatus;
  company: string;
  role: string;
  applyLink: string;
  topic: string;
  note: string;
  responseNote: string;
  jobId: string;
  postId: string;
  createdAt: string;
  respondedAt: string;
  expiresAt: string;
  /** The other member. */
  other: { id: string; name: string; headline: string };
  /** Shown once the request is accepted. */
  contact: Contact | null;
  /** Referrer only: the requester has a resume they can download. */
  hasResume: boolean;
}

const COMPANY_NOISE = /^(and|the|private|pvt|limited|ltd|inc|llc|corp|corporation|co|company|technologies|technology|tech|india|global|solutions|software|labs?|services)$/;

/** A company name's distinctive words: "JPMorgan Chase & Co." → ["jpmorgan", "chase"]. */
function companyWords(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !COMPANY_NOISE.test(w));
}

/** Company names compared loosely: "Zoho Corporation Pvt. Ltd." → "zoho". */
export function companyKey(name: string): string {
  return companyWords(name).join("");
}

/** Same company when the names match, or one name's words begin the other's ("JPMorgan" / "JPMorgan Chase"). */
export function sameCompany(a: string, b: string): boolean {
  const x = companyWords(a);
  const y = companyWords(b);
  if (!x.length || !y.length) return false;
  if (x.join("") === y.join("")) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.every((w, i) => long[i] === w);
}

/** A wa.me link from an Indian or international phone number; empty when there's no usable number. */
export function whatsappLink(phone: string, text = ""): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10) digits = `91${digits}`;
  if (digits.startsWith("0") && digits.length === 11) digits = `91${digits.slice(1)}`;
  if (digits.length < 11 || digits.length > 15) return "";
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/** A first message the member can edit. */
export function draftNote(kind: RequestKind, o: { name: string; company?: string; role?: string; topic?: string }): string {
  const first = o.name.trim().split(/\s+/)[0] || "there";
  if (kind === "referral") {
    return `Hi ${first}, I'm applying for ${o.role ? `the ${o.role} role` : "a role"} at ${o.company || "your company"}. I've checked the requirements and I think I fit. Could you refer me? My resume is attached to this request. Thank you!`;
  }
  return `Hi ${first}, I'd love 15 minutes of your guidance on ${o.topic || "my job search"}. I'm preparing for interviews and would value your advice. Thank you!`;
}
