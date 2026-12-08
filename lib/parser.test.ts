import { describe, expect, it } from "vitest";
import { companyFromUrl, findDuplicates, normalizeLink, parseJobPosts } from "./parser";

const QUALCOMM = `Company : Qualcomm
Role : XR Software Engineer (All Levels - Multiple Positions)
Location : Bengaluru, Karnataka, India
Link : https://careers.qualcomm.com/careers/job/446721052756?domain=qualcomm.com&hl=en`;

describe("parseJobPosts — WhatsApp key/value posts", () => {
  it("parses the reference post", () => {
    const [job, ...rest] = parseJobPosts(QUALCOMM);
    expect(rest).toHaveLength(0);
    expect(job).toMatchObject({
      company: "Qualcomm",
      role: "XR Software Engineer (All Levels - Multiple Positions)",
      location: "Bengaluru, Karnataka, India",
      apply_link: "https://careers.qualcomm.com/careers/job/446721052756?domain=qualcomm.com&hl=en",
      warnings: [],
    });
  });

  it("is case-insensitive and accepts aliases", () => {
    const [job] = parseJobPosts(`COMPANY: Acme
position - Backend Engineer
EXP: 2-4 yrs
Package = 18-24 LPA
apply: https://acme.dev/jobs/1`);
    expect(job).toMatchObject({
      company: "Acme",
      role: "Backend Engineer",
      experience_required: "2-4 yrs",
      salary_range: "18-24 LPA",
      apply_link: "https://acme.dev/jobs/1",
    });
  });

  it.each([
    ["Title", "role"],
    ["Job Title", "role"],
    ["Designation", "role"],
    ["Experience", "experience_required"],
    ["Years of experience", "experience_required"],
    ["CTC", "salary_range"],
    ["Salary", "salary_range"],
    ["URL", "apply_link"],
    ["Apply here", "apply_link"],
  ])("maps %s to %s", (label, field) => {
    const value = field === "apply_link" ? "https://x.com/a" : "VALUE 1";
    const [job] = parseJobPosts(`Company: X\n${label}: ${value}`);
    expect(job[field as keyof typeof job]).toBe(value);
  });

  it("strips WhatsApp bold, emojis and bullets", () => {
    const [job] = parseJobPosts(`🚀 *Hiring Alert* 🚀
• *Company* : _Zepto_
➤ 💼 *Role* : SDE-2 (Backend)
- 📍*Location*: Mumbai
1. ⏳ Exp : 3+ years
🔗 *Apply* : https://zepto.co/careers/sde_2?ref=wa*`);
    expect(job).toMatchObject({
      company: "Zepto",
      role: "SDE-2 (Backend)",
      location: "Mumbai",
      experience_required: "3+ years",
      apply_link: "https://zepto.co/careers/sde_2?ref=wa",
    });
  });

  it("keeps underscores inside URLs", () => {
    const [job] = parseJobPosts("Company: A\nLink: https://a.com/job_id_12_x");
    expect(job.apply_link).toBe("https://a.com/job_id_12_x");
  });

  it("falls back to the first URL found when there is no link label", () => {
    const [job] = parseJobPosts(`Company: Flipkart
Role: Data Analyst
Interested folks can apply at https://www.flipkartcareers.com/#!/job-view/123 asap
Also see https://other.example.com`);
    expect(job.apply_link).toBe("https://www.flipkartcareers.com/#!/job-view/123");
  });

  it("splits several posts on each new Company line", () => {
    const jobs = parseJobPosts(`${QUALCOMM}
Company: Google
Role: SWE III
Link: https://careers.google.com/jobs/1
*Company* : Microsoft
Role : PM`);
    expect(jobs.map((j) => j.company)).toEqual(["Qualcomm", "Google", "Microsoft"]);
    expect(jobs[1].role).toBe("SWE III");
    expect(jobs[2].warnings).toContain("No apply link");
  });

  it("splits role-first posts on a repeated Role line", () => {
    const jobs = parseJobPosts(`Role: SDE 1
Company: Razorpay
Link: https://razorpay.com/jobs/1

Role: SDE 2
Company: Cred
Link: https://cred.club/jobs/2`);
    expect(jobs.map((j) => [j.company, j.role])).toEqual([
      ["Razorpay", "SDE 1"],
      ["Cred", "SDE 2"],
    ]);
  });

  it("reads values that sit on the line after their label", () => {
    const [job] = parseJobPosts(`Company:
Infosys
Location
Pune
Apply:
https://infosys.com/careers/77`);
    expect(job).toMatchObject({ company: "Infosys", location: "Pune", apply_link: "https://infosys.com/careers/77" });
  });

  it("collects multi-line JD sections", () => {
    const [job] = parseJobPosts(`Company: Swiggy
Role: ML Engineer
Job Description:
Build ranking models.
Own the feature store.
Requirements:
- Python
- SQL
Link: https://swiggy.com/careers/ml`);
    expect(job.jd).toBe("Build ranking models.\nOwn the feature store.\nRequirements:\n• Python\n• SQL");
    expect(job.apply_link).toBe("https://swiggy.com/careers/ml");
  });

  it("creates one job per role when a post lists several roles", () => {
    const jobs = parseJobPosts(`Company: Atlassian
Roles:
1. Senior Frontend Engineer
2. Site Reliability Engineer
3) Data Scientist
Location: Bengaluru
Apply: https://atlassian.com/careers`);
    expect(jobs.map((j) => j.role)).toEqual([
      "Senior Frontend Engineer",
      "Site Reliability Engineer",
      "Data Scientist",
    ]);
    expect(jobs.every((j) => j.company === "Atlassian" && j.location === "Bengaluru")).toBe(true);
  });

  it("handles emoji-labelled lines without keys", () => {
    const [job] = parseJobPosts(`🏢 Meesho
💼 Product Analyst
📍 Bangalore (Hybrid)
💰 15-20 LPA
🔗 https://meesho.io/jobs/pa`);
    expect(job).toMatchObject({
      company: "Meesho",
      role: "Product Analyst",
      location: "Bangalore (Hybrid)",
      salary_range: "15-20 LPA",
      apply_link: "https://meesho.io/jobs/pa",
    });
  });

  it("strips WhatsApp chat-export headers and splits on them", () => {
    const jobs = parseJobPosts(`[08/12/26, 10:31:02 AM] Ravi: Company: Uber
Role: SDE
[08/12/26, 10:35 AM] Priya: Company: Ola
Role: SDE`);
    expect(jobs.map((j) => j.company)).toEqual(["Uber", "Ola"]);
  });

  it("splits on separator lines", () => {
    const jobs = parseJobPosts(`Company: A\nRole: R1\n-----\nCompany: B\nRole: R2`);
    expect(jobs.map((j) => j.company)).toEqual(["A", "B"]);
  });
});

describe("parseJobPosts — posts not from WhatsApp", () => {
  it("reads 'X is hiring Y in Z' sentences", () => {
    const [job] = parseJobPosts(
      "Qualcomm is hiring XR Software Engineers in Bengaluru! Apply: https://careers.qualcomm.com/x",
    );
    expect(job).toMatchObject({
      company: "Qualcomm",
      role: "XR Software Engineers",
      location: "Bengaluru",
      apply_link: "https://careers.qualcomm.com/x",
    });
  });

  it("reads 'Hiring: Role at Company, City'", () => {
    const [job] = parseJobPosts("#Hiring: SDE II at Google, Hyderabad\nhttps://careers.google.com/jobs/9");
    expect(job).toMatchObject({ company: "Google", role: "SDE II", location: "Hyderabad" });
  });

  it("reads pipe-separated one-liners", () => {
    const [job] = parseJobPosts("Amazon | SDE 2 | Hyderabad | https://amazon.jobs/en/jobs/1");
    expect(job).toMatchObject({ company: "Amazon", role: "SDE 2", location: "Hyderabad" });
  });

  it("splits free-text posts separated by blank lines", () => {
    const jobs = parseJobPosts(`Stripe is hiring Backend Engineers (Remote)
https://stripe.com/jobs/1

Notion is hiring a Product Designer in San Francisco
https://notion.so/careers/2`);
    expect(jobs.map((j) => j.company)).toEqual(["Stripe", "Notion"]);
    expect(jobs[1].location).toBe("San Francisco");
  });

  it("turns a bare list of links into one job each, guessing the company", () => {
    const jobs = parseJobPosts(`https://boards.greenhouse.io/postman/jobs/123
https://jobs.lever.co/cred/abc
https://careers.qualcomm.com/careers/job/1
https://www.linkedin.com/jobs/view/999`);
    expect(jobs.map((j) => j.company)).toEqual(["Postman", "Cred", "Qualcomm", ""]);
    expect(jobs[3].warnings).toContain("Company missing");
  });

  it("pulls experience, salary and city out of prose", () => {
    const [job] = parseJobPosts(`Company: Paytm
We need someone with 2-5 years of backend work in Noida. Budget up to ₹25 LPA.`);
    expect(job.experience_required).toBe("2-5 years");
    expect(job.location).toBe("Noida");
    expect(job.salary_range).toMatch(/₹\s?25 LPA/);
  });

  it("drops chatter that isn't a job", () => {
    expect(parseJobPosts("Hi all, good morning!\n\nAll the best everyone 🙌")).toEqual([]);
    expect(parseJobPosts("   ")).toEqual([]);
  });

  it("separates a greeting from the post that follows", () => {
    const jobs = parseJobPosts(`Hi everyone, sharing a few openings 👇

Company: Zomato
Role: SDE 1`);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].company).toBe("Zomato");
  });

  it("flags links without a scheme", () => {
    const [job] = parseJobPosts("Company: X\nLink: careers.x.com/1");
    expect(job.warnings).toContain("Link isn't a full http(s) URL");
  });
});

describe("companyFromUrl", () => {
  it.each([
    ["https://careers.qualcomm.com/job/1", "Qualcomm"],
    ["https://jobs.lever.co/razorpay/1", "Razorpay"],
    ["https://nvidia.wd5.myworkdayjobs.com/en-US/x", "Nvidia"],
    ["https://www.tcs.co.in/careers", "Tcs"],
    ["https://www.naukri.com/job-listings-1", ""],
    ["not a url", ""],
  ])("%s → %s", (url, company) => {
    expect(companyFromUrl(url)).toBe(company);
  });
});

describe("duplicates", () => {
  it("normalizes links for comparison", () => {
    expect(normalizeLink("https://WWW.Example.com/jobs/1/?utm_source=wa#top")).toBe("example.com/jobs/1");
    expect(normalizeLink("http://example.com/jobs/1?id=2&ref=x")).toBe("example.com/jobs/1?id=2");
  });

  it("flags jobs already on the board and repeats within the paste", () => {
    const parsed = [
      { apply_link: "https://a.com/1" },
      { apply_link: "https://b.com/2?utm_medium=x" },
      { apply_link: "https://a.com/1/" },
      { apply_link: "" },
    ];
    const result = findDuplicates(
      parsed.map((p) => ({ ...p, role: "" })),
      [{ apply_link: "https://www.b.com/2", company: "B" }],
    );
    expect(result).toEqual([null, { existing: "B" }, { inBatch: true }, null]);
  });

  it("does not flag different roles behind one shared careers link", () => {
    const jobs = parseJobPosts("Company: Atlassian\nRoles:\n- SRE\n- Frontend\nApply: https://atlassian.com/careers");
    expect(findDuplicates(jobs, [])).toEqual([null, null]);
    expect(findDuplicates(jobs, [{ apply_link: "https://atlassian.com/careers", company: "Atlassian", role: "SRE" }])).toEqual([
      { existing: "Atlassian" },
      null,
    ]);
  });
});

describe("parseJobPosts — edge cases", () => {
  it("handles a mixed paste: greeting, key/value, free text and bare links", () => {
    const jobs = parseJobPosts(`Hi all 👋 few openings

*Company* : Zepto
*Role* : SDE-2
📍 Mumbai
🔗 https://zepto.co/careers/1

Stripe is hiring Backend Engineers (Remote) https://stripe.com/jobs/1

https://jobs.lever.co/cred/abc
https://www.linkedin.com/jobs/view/999`);
    expect(jobs.map((j) => [j.company, j.apply_link])).toEqual([
      ["Zepto", "https://zepto.co/careers/1"],
      ["Stripe", "https://stripe.com/jobs/1"],
      ["Cred", "https://jobs.lever.co/cred/abc"],
      ["", "https://www.linkedin.com/jobs/view/999"],
    ]);
  });

  it("parses many free-text posts in a row consistently", () => {
    const text = Array.from({ length: 5 }, (_, i) => `Co${i} is hiring Engineers\nhttps://co${i}.com/jobs/${i}`).join("\n\n");
    expect(parseJobPosts(text).map((j) => j.company)).toEqual(["Co0", "Co1", "Co2", "Co3", "Co4"]);
  });

  it("does not let a label-like value swallow the next line", () => {
    const [job] = parseJobPosts("Company: A\nSalary: 12 LPA\nLink: https://a.com/1");
    expect(job.salary_range).toBe("12 LPA");
    expect(job.apply_link).toBe("https://a.com/1");
  });

  it("puts unlabelled lines of a key/value post into the JD", () => {
    const [job] = parseJobPosts("Company: A\nRole: SDE\nGreat team, fast growth.\nhttps://a.com/1");
    expect(job.jd).toBe("Great team, fast growth.");
    expect(job.apply_link).toBe("https://a.com/1");
  });

  it("turns www. links into https links", () => {
    const [job] = parseJobPosts("Company: A\nApply: www.a.com/jobs");
    expect(job.apply_link).toBe("https://www.a.com/jobs");
  });
});
