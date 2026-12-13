import { expect, it } from "vitest";
import { parseMemberList } from "./memberList";

it("reads emails with optional name, phone and batch, skipping headers and duplicates", () => {
  const rows = parseMemberList(`Email,Name,Phone,Batch
priya@example.com, Priya Raman, 98765 43210, Batch 7
"arun@Example.com","Arun Kumar"
not an email line
PRIYA@example.com, Priya R`);
  expect(rows).toEqual([
    { email: "priya@example.com", name: "Priya R", phone: "", batch: "" },
    { email: "arun@example.com", name: "Arun Kumar", phone: "", batch: "" },
  ]);
  expect(parseMemberList("x@y.co\t Ravi\t+91 90000 00000\tB3")[0]).toEqual({ email: "x@y.co", name: "Ravi", phone: "+91 90000 00000", batch: "B3" });
});
