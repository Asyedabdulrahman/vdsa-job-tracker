import { describe, expect, it } from "vitest";
import { docFromParsed, parseResumeText } from "./resumeParse";
import { addSkillsToDoc, docSkills, toLatex } from "./resumeDoc";
import { extractRequirements, scoreMatch } from "./match";

// Text as a PDF reader returns it: the bullet symbols are gone.
const TEXT = `Priya Raman
Backend Engineer · Chennai · priya@example.com · +91 98765 43210
linkedin.com/in/priyaraman · github.com/priyar
Summary
Backend developer with 3 years building Java and Spring Boot microservices.
Experience
Software Engineer, Zoho — Jan 2022 – Present, Chennai
Built REST APIs in Java and Spring Boot serving 2M requests a day.
Moved reporting jobs to Kafka and PostgreSQL, cutting run time by 40%.
Deployed services on AWS with Docker and Kubernetes.
Projects
Job Tracker — React, Node.js, MongoDB
Kanban board for job applications.
Education
Anna University — B.E. Computer Science, 2017 – 2021, CGPA 8.4
Skills
Languages: Java, Python, SQL, JavaScript
Tools: Spring Boot, Kafka, PostgreSQL, Docker, Kubernetes, AWS, Git, Redis`;

const NOW = new Date("2026-12-13T00:00:00Z");

describe("parseResumeText", () => {
  const p = parseResumeText(TEXT, NOW);

  it("reads the header", () => {
    expect(p.name).toBe("Priya Raman");
    expect(p.email).toBe("priya@example.com");
    expect(p.links.github).toContain("github.com/priyar");
  });

  it("keeps bullets even without bullet symbols", () => {
    expect(p.experience).toHaveLength(1);
    expect(p.experience[0]).toMatchObject({ title: "Software Engineer", company: "Zoho", dates: "Jan 2022 – Present" });
    expect(p.experience[0].bullets).toHaveLength(3);
    expect(p.projects).toHaveLength(1);
    expect(p.projects[0].bullets).toEqual(["Kanban board for job applications."]);
  });

  it("splits school and degree", () => {
    expect(p.education[0]).toMatchObject({ school: "Anna University", degree: "B.E. Computer Science", score: "CGPA 8.4" });
  });

  it("finds skills and years of experience", () => {
    expect(p.skills).toEqual(expect.arrayContaining(["Java", "Spring Boot", "Kafka", "AWS"]));
    expect(p.skills).not.toContain("Agile"); // "Kanban board" is not the Agile method
    expect(p.yearsExperience).toBeGreaterThanOrEqual(4);
  });
});

describe("resume document", () => {
  const doc = docFromParsed(parseResumeText(TEXT, NOW));

  it("adds a skill once, to the skills section", () => {
    const next = addSkillsToDoc(doc, ["CI/CD", "java"]);
    expect(docSkills(next)).toContain("CI/CD");
    expect(docSkills(next).filter((s) => s === "Java")).toHaveLength(1);
  });

  it("raises the job match when a missing skill is added", () => {
    const req = extractRequirements({ role: "Backend Engineer", jd: "Must have Java, Spring Boot, CI/CD and unit testing.", location: "Chennai", experience_required: "2-5 yrs" });
    const profile = { yearsExperience: 4, locations: ["Chennai"], openToRemote: false, targetRoles: ["Backend developer"] };
    const before = scoreMatch(req, { ...profile, skills: docSkills(doc) });
    const after = scoreMatch(req, { ...profile, skills: docSkills(addSkillsToDoc(doc, ["CI/CD"])) });
    expect(before.missing).toContain("CI/CD");
    expect(after.score).toBeGreaterThan(before.score);
  });

  it("exports LaTeX with special characters escaped", () => {
    const tex = toLatex({ ...doc, summary: "C# & 100% uptime_fix" });
    expect(tex).toContain("\\begin{document}");
    expect(tex).toContain("C\\# \\& 100\\% uptime\\_fix");
  });
});
