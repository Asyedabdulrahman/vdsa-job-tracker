export const STATUSES = [
  "saved",
  "applied",
  "interviewing",
  "offer",
  "closed",
] as const;

export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  saved: "Saved",
  applied: "Applied",
  interviewing: "Interviewing",
  offer: "Offer",
  closed: "Closed",
};

/** Fields that come from a job post (WhatsApp or elsewhere). */
export interface PostFields {
  company: string;
  role: string;
  location: string;
  experience_required: string;
  salary_range: string;
  apply_link: string;
}

/** Fields the member fills in. Dates are local `YYYY-MM-DD` strings, "" when unset. */
export interface UserFields {
  expected_ctc: string;
  applied_on: string;
  referral: string;
  next_follow_up: string;
  jd: string;
  notes: string;
}

export type JobFields = PostFields & UserFields;

export interface Job extends JobFields {
  id: string;
  status: Status;
  /** Order within its column, 0 = top. */
  position: number;
  created_at: string;
  updated_at: string;
  /** The feed post this job was saved from, "" when the member added it themselves. */
  source_post_id: string;
  /** The resume version sent for this job, "" when none was picked. */
  resume_doc_id: string;
}

export type JobPatch = Partial<JobFields> & { status?: Status; resume_doc_id?: string };

export const EMPTY_FIELDS: JobFields = {
  company: "",
  role: "",
  location: "",
  experience_required: "",
  salary_range: "",
  apply_link: "",
  expected_ctc: "",
  applied_on: "",
  referral: "",
  next_follow_up: "",
  jd: "",
  notes: "",
};

export const FIELD_KEYS = Object.keys(EMPTY_FIELDS) as (keyof JobFields)[];
