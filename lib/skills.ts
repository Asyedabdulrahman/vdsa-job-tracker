/**
 * The skills list: one canonical name per skill, with the other ways people write it.
 * Used to read skills from resumes and job posts without AI, and to keep names consistent
 * ("JS", "javascript", "Java Script" all become "JavaScript").
 *
 * Aliases are matched case-insensitively on word boundaries. An alias starting with "=" is
 * matched case-sensitively (for short or common words such as "Go", "C", "R").
 */
export interface SkillDef {
  name: string;
  category: SkillCategory;
  aliases?: string[];
  /** Match the name and every alias case-sensitively (for words with an everyday meaning, e.g. "Excel"). */
  caseSensitive?: boolean;
}

export type SkillCategory =
  | "language"
  | "frontend"
  | "backend"
  | "mobile"
  | "data"
  | "ml"
  | "cloud"
  | "devops"
  | "database"
  | "testing"
  | "cs"
  | "tool"
  | "soft";

export const SKILLS: SkillDef[] = [
  // Languages
  { name: "Java", category: "language", aliases: ["core java", "java 8", "java 11", "java 17"] },
  { name: "Python", category: "language", aliases: ["python3"] },
  { name: "JavaScript", category: "language", aliases: ["js", "java script", "es6", "ecmascript"] },
  { name: "TypeScript", category: "language", aliases: ["ts"] },
  { name: "C++", category: "language", aliases: ["cpp", "c plus plus"] },
  { name: "C", category: "language", aliases: ["=C"] },
  { name: "C#", category: "language", aliases: ["c sharp", "csharp"] },
  { name: "Go", category: "language", aliases: ["golang", "=Go"] },
  { name: "Rust", category: "language" },
  { name: "Kotlin", category: "language" },
  { name: "Swift", category: "language" },
  { name: "Scala", category: "language" },
  { name: "Ruby", category: "language" },
  { name: "PHP", category: "language" },
  { name: "R", category: "language", aliases: ["=R"] },
  { name: "Dart", category: "language" },
  { name: "SQL", category: "database", aliases: ["t-sql", "pl/sql", "plsql"] },
  { name: "Bash", category: "tool", aliases: ["shell scripting", "shell script", "unix shell"] },

  // Frontend
  { name: "React", category: "frontend", aliases: ["react.js", "reactjs", "react js"] },
  { name: "Next.js", category: "frontend", aliases: ["nextjs", "next js"] },
  { name: "Angular", category: "frontend", aliases: ["angularjs", "angular.js"] },
  { name: "Vue", category: "frontend", aliases: ["vue.js", "vuejs"] },
  { name: "Svelte", category: "frontend" },
  { name: "Redux", category: "frontend", aliases: ["redux toolkit"] },
  { name: "HTML", category: "frontend", aliases: ["html5"] },
  { name: "CSS", category: "frontend", aliases: ["css3", "scss", "sass"] },
  { name: "Tailwind CSS", category: "frontend", aliases: ["tailwind", "tailwindcss"] },
  { name: "Webpack", category: "frontend", aliases: ["vite"] },

  // Backend
  { name: "Node.js", category: "backend", aliases: ["nodejs", "node js"] },
  { name: "Express", category: "backend", aliases: ["express.js", "expressjs"] },
  { name: "NestJS", category: "backend", aliases: ["nest.js", "nestjs"] },
  { name: "Spring Boot", category: "backend", aliases: ["springboot", "spring framework", "spring mvc"] },
  { name: "Hibernate", category: "backend", aliases: ["jpa"] },
  { name: "Django", category: "backend" },
  { name: "Flask", category: "backend" },
  { name: "FastAPI", category: "backend", aliases: ["fast api"] },
  { name: ".NET", category: "backend", aliases: ["dotnet", "asp.net", ".net core"] },
  { name: "Ruby on Rails", category: "backend", aliases: ["rails", "ror"] },
  { name: "REST APIs", category: "backend", aliases: ["restful", "rest api", "restful apis", "rest apis", "restful services"] },
  { name: "GraphQL", category: "backend" },
  { name: "gRPC", category: "backend", aliases: ["grpc"] },
  { name: "Microservices", category: "backend", aliases: ["microservice", "micro services", "micro-services"] },
  { name: "Kafka", category: "backend", aliases: ["apache kafka"] },
  { name: "RabbitMQ", category: "backend", aliases: ["rabbit mq"] },
  { name: "Redis", category: "database" },

  // Mobile
  { name: "Android", category: "mobile", aliases: ["android sdk"] },
  { name: "iOS", category: "mobile", aliases: ["ios development"] },
  { name: "React Native", category: "mobile", aliases: ["react-native"] },
  { name: "Flutter", category: "mobile" },
  { name: "Jetpack Compose", category: "mobile" },
  { name: "SwiftUI", category: "mobile" },

  // Databases
  { name: "PostgreSQL", category: "database", aliases: ["postgres", "postgre", "psql"] },
  { name: "MySQL", category: "database", aliases: ["my sql"] },
  { name: "MongoDB", category: "database", aliases: ["mongo", "mongo db"] },
  { name: "Oracle DB", category: "database", aliases: ["oracle database", "oracle db", "pl/sql developer"] },
  { name: "DynamoDB", category: "database", aliases: ["dynamo db"] },
  { name: "Cassandra", category: "database" },
  { name: "Elasticsearch", category: "database", aliases: ["elastic search", "elk", "opensearch"] },
  { name: "Firebase", category: "database", aliases: ["firestore"] },

  // Cloud & DevOps
  { name: "AWS", category: "cloud", aliases: ["amazon web services", "ec2", "s3", "lambda"] },
  { name: "GCP", category: "cloud", aliases: ["google cloud", "google cloud platform"] },
  { name: "Azure", category: "cloud", aliases: ["microsoft azure"] },
  { name: "Docker", category: "devops", aliases: ["containerization", "docker compose"] },
  { name: "Kubernetes", category: "devops", aliases: ["k8s", "eks", "gke", "aks"] },
  { name: "Terraform", category: "devops", aliases: ["iac", "infrastructure as code"] },
  { name: "CI/CD", category: "devops", aliases: ["ci cd", "cicd", "continuous integration", "continuous delivery", "continuous deployment"] },
  { name: "Jenkins", category: "devops" },
  { name: "GitHub Actions", category: "devops", aliases: ["github actions"] },
  { name: "Linux", category: "devops", aliases: ["unix"] },
  { name: "Git", category: "tool", aliases: ["github", "gitlab", "bitbucket", "version control"] },
  { name: "Nginx", category: "devops" },
  { name: "Prometheus", category: "devops", aliases: ["grafana"] },

  // Data & ML
  { name: "Pandas", category: "data" },
  { name: "NumPy", category: "data", aliases: ["numpy"] },
  { name: "Spark", category: "data", aliases: ["apache spark", "pyspark"] },
  { name: "Hadoop", category: "data" },
  { name: "Airflow", category: "data", aliases: ["apache airflow"] },
  { name: "ETL", category: "data", aliases: ["data pipelines", "data pipeline"] },
  { name: "Power BI", category: "data", aliases: ["powerbi"] },
  { name: "Tableau", category: "data" },
  { name: "Excel", category: "data", aliases: ["MS Excel", "Advanced Excel", "Microsoft Excel"], caseSensitive: true },
  { name: "Machine Learning", category: "ml", aliases: ["ml", "machine-learning"] },
  { name: "Deep Learning", category: "ml", aliases: ["dl", "neural networks"] },
  { name: "TensorFlow", category: "ml", aliases: ["tensorflow", "keras"] },
  { name: "PyTorch", category: "ml", aliases: ["pytorch", "torch"] },
  { name: "scikit-learn", category: "ml", aliases: ["sklearn", "scikit learn"] },
  { name: "NLP", category: "ml", aliases: ["natural language processing"] },
  { name: "Computer Vision", category: "ml", aliases: ["opencv", "image processing"] },
  { name: "LLMs", category: "ml", aliases: ["llm", "large language models", "generative ai", "genai", "gen ai", "rag", "langchain"] },
  { name: "Statistics", category: "data", aliases: ["statistical analysis"] },

  // Testing
  { name: "JUnit", category: "testing", aliases: ["mockito"] },
  { name: "Jest", category: "testing" },
  { name: "Selenium", category: "testing" },
  { name: "Cypress", category: "testing", aliases: ["playwright"] },
  { name: "Unit Testing", category: "testing", aliases: ["unit tests", "tdd", "test driven development"] },

  // CS fundamentals
  { name: "Data Structures", category: "cs", aliases: ["dsa", "data structures and algorithms", "ds&a", "ds and algo"] },
  { name: "Algorithms", category: "cs", aliases: ["problem solving", "competitive programming"] },
  { name: "System Design", category: "cs", aliases: ["hld", "lld", "low level design", "high level design", "distributed systems"] },
  { name: "OOP", category: "cs", aliases: ["object oriented programming", "oops", "object-oriented"] },
  { name: "Design Patterns", category: "cs" },
  { name: "Operating Systems", category: "cs", aliases: ["os concepts"] },
  { name: "DBMS", category: "cs", aliases: ["database management systems"] },
  { name: "Computer Networks", category: "cs", aliases: ["tcp/ip", "computer networking"] },
  { name: "Multithreading", category: "cs", aliases: ["concurrency", "multi-threading"] },

  // Tools & ways of working
  { name: "Jira", category: "tool" },
  { name: "Postman", category: "tool" },
  { name: "Figma", category: "tool" },
  { name: "Agile", category: "soft", aliases: ["scrum", "kanban"] },
  { name: "Communication", category: "soft", aliases: ["communication skills"] },
];

const BY_NAME = new Map(SKILLS.map((s) => [s.name.toLowerCase(), s]));

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A word-boundary regex that also works for names ending in symbols (C++, C#, .NET, Node.js). */
function wordRegex(alias: string, caseSensitive: boolean): RegExp {
  return new RegExp(`(?<![A-Za-z0-9+#.])${escape(alias)}(?![A-Za-z0-9+#&])`, caseSensitive ? "g" : "gi");
}

interface Matcher {
  skill: SkillDef;
  patterns: RegExp[];
}

const MATCHERS: Matcher[] = SKILLS.map((skill) => {
  const patterns = [skill.name, ...(skill.aliases ?? [])].map((a) =>
    a.startsWith("=") ? wordRegex(a.slice(1), true) : wordRegex(a, !!skill.caseSensitive || (skill.name.length <= 2 && a === skill.name)),
  );
  return { skill, patterns };
});

/** Every known skill mentioned in the text, in canonical form, most mentioned first. */
export function findSkills(text: string): string[] {
  if (!text) return [];
  const hits: { name: string; count: number; first: number }[] = [];
  for (const { skill, patterns } of MATCHERS) {
    let count = 0;
    let first = Infinity;
    for (const re of patterns) {
      re.lastIndex = 0;
      for (const m of text.matchAll(re)) {
        count++;
        first = Math.min(first, m.index ?? 0);
      }
    }
    if (count > 0) hits.push({ name: skill.name, count, first });
  }
  return hits.sort((a, b) => b.count - a.count || a.first - b.first).map((h) => h.name);
}

/** The canonical name for a skill typed by a person or returned by AI ("reactjs" → "React"). Unknown skills keep a tidy version of their own name. */
export function canonicalSkill(raw: string): string {
  const s = raw.trim().replace(/\s+/g, " ");
  if (!s) return "";
  const exact = BY_NAME.get(s.toLowerCase());
  if (exact) return exact.name;
  for (const { skill, patterns } of MATCHERS) {
    for (const re of patterns) {
      re.lastIndex = 0;
      const m = re.exec(s);
      if (m && m[0].length === s.length) return skill.name;
    }
  }
  return s.length <= 40 ? s : s.slice(0, 40);
}

/** Canonical, de-duplicated list (case-insensitive), keeping the original order. */
export function normalizeSkills(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const name = canonicalSkill(raw);
    const key = name.toLowerCase();
    if (name && !seen.has(key)) {
      seen.add(key);
      out.push(name);
    }
  }
  return out;
}

export function skillCategory(name: string): SkillCategory | "other" {
  return BY_NAME.get(name.toLowerCase())?.category ?? "other";
}

/** Suggestions for the skill picker. */
export function suggestSkills(query: string, exclude: string[] = [], limit = 8): string[] {
  const q = query.trim().toLowerCase();
  const skip = new Set(exclude.map((e) => e.toLowerCase()));
  if (!q) return [];
  const scored = SKILLS.filter((s) => !skip.has(s.name.toLowerCase()))
    .map((s) => {
      const names = [s.name, ...(s.aliases ?? []).map((a) => a.replace(/^=/, ""))].map((n) => n.toLowerCase());
      const best = names.some((n) => n === q) ? 0 : names.some((n) => n.startsWith(q)) ? 1 : names.some((n) => n.includes(q)) ? 2 : 9;
      return { name: s.name, best };
    })
    .filter((s) => s.best < 9)
    .sort((a, b) => a.best - b.best || a.name.localeCompare(b.name));
  return scored.slice(0, limit).map((s) => s.name);
}
