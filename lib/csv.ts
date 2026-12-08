import { STATUS_LABEL, type Job } from "./types";

const COLUMNS: { key: keyof Job; header: string }[] = [
  { key: "company", header: "Company" },
  { key: "role", header: "Role" },
  { key: "status", header: "Status" },
  { key: "location", header: "Location" },
  { key: "experience_required", header: "Experience required" },
  { key: "salary_range", header: "Salary range" },
  { key: "expected_ctc", header: "Expected CTC" },
  { key: "apply_link", header: "Apply link" },
  { key: "applied_on", header: "Applied on" },
  { key: "referral", header: "Referral" },
  { key: "next_follow_up", header: "Next follow-up" },
  { key: "jd", header: "Job description" },
  { key: "notes", header: "Notes" },
  { key: "created_at", header: "Created at" },
  { key: "updated_at", header: "Updated at" },
];

/**
 * Escape one CSV cell. Cells that a spreadsheet could read as a formula (leading =, +, -, @,
 * tab or carriage return, including full-width variants and after leading spaces) are prefixed
 * with an apostrophe so they are shown as text.
 */
export function csvCell(value: unknown): string {
  let s = value == null ? "" : String(value);
  if (/^[\s]*[=+\-@＝＋－＠]/.test(s) || /^[\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function jobsToCsv(jobs: Job[]): string {
  const rows = [COLUMNS.map((c) => csvCell(c.header)).join(",")];
  for (const job of jobs) {
    rows.push(
      COLUMNS.map((c) => csvCell(c.key === "status" ? STATUS_LABEL[job.status] : job[c.key])).join(","),
    );
  }
  return rows.join("\r\n");
}

export function downloadCsv(filename: string, csv: string): void {
  // BOM so Excel opens UTF-8 (₹, names) correctly.
  const blob = new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
