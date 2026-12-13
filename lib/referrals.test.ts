import { describe, expect, it } from "vitest";
import { companyKey, draftNote, sameCompany, whatsappLink } from "./referrals";

describe("companies", () => {
  it("compares names loosely", () => {
    expect(companyKey("Zoho Corporation Pvt. Ltd.")).toBe("zoho");
    expect(sameCompany("JPMorgan Chase & Co.", "jpmorgan")).toBe(true);
    expect(sameCompany("Amazon India", "amazon")).toBe(true);
    expect(sameCompany("Meta", "Metallica Labs")).toBe(false);
    expect(sameCompany("", "Zoho")).toBe(false);
  });
});

describe("whatsappLink", () => {
  it("adds India's code to 10-digit numbers", () => {
    expect(whatsappLink("98765 43210")).toBe("https://wa.me/919876543210");
    expect(whatsappLink("+91-98765-43210", "Hi")).toBe("https://wa.me/919876543210?text=Hi");
    expect(whatsappLink("12345")).toBe("");
  });
});

it("drafts a friendly first message", () => {
  expect(draftNote("referral", { name: "Arun Kumar", company: "Zoho", role: "SDE" })).toMatch(/^Hi Arun, I'm applying for the SDE role at Zoho/);
  expect(draftNote("guidance", { name: "", topic: "System design" })).toContain("System design");
});
