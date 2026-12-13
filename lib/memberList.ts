/** The VDSA member list, pasted by an admin (from a spreadsheet or the LMS export). */

/**
 * Add members from pasted text: one per line, "email, name, phone, batch" (only the email is
 * needed; a CSV export with a header row works too).
 */
export function parseMemberList(text: string): { email: string; name: string; phone: string; batch: string }[] {
  const out = new Map<string, { email: string; name: string; phone: string; batch: string }>();
  for (const line of text.split(/\r?\n/)) {
    const email = line.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]?.toLowerCase();
    if (!email) continue;
    const cells = line
      .split(/[,\t;]/)
      .map((c) => c.trim().replace(/^"|"$/g, ""))
      .filter((c) => c && c.toLowerCase() !== email);
    const phone = cells.find((c) => /^\+?[\d\s-]{8,16}$/.test(c)) ?? "";
    const rest = cells.filter((c) => c !== phone);
    out.set(email, { email, name: (rest[0] ?? "").slice(0, 120), phone: phone.slice(0, 30), batch: (rest[1] ?? "").slice(0, 60) });
  }
  return [...out.values()];
}
