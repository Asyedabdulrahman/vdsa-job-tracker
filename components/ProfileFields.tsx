"use client";

/** Profile form pieces, shared by onboarding and the profile page. */
import { Plus, X } from "lucide-react";
import { useId, useMemo, useState, type ReactNode } from "react";
import { CITY_OPTIONS, HELP_TOPICS, MEMBER_STATUS_LABEL, ROLE_OPTIONS, type MemberStatus, type Profile } from "@/lib/profile";
import { canonicalSkill, suggestSkills } from "@/lib/skills";
import { Field, cx, inputClass } from "./ui";

export type ProfileDraft = Pick<
  Profile,
  | "name"
  | "phone"
  | "status"
  | "yearsExperience"
  | "currentCompany"
  | "currentRole"
  | "batch"
  | "targetRoles"
  | "locations"
  | "openToRemote"
  | "linkedin"
  | "github"
  | "portfolio"
  | "canReferAt"
  | "helpTopics"
  | "referralCapacity"
  | "skills"
>;

export const draftOf = (p: Profile): ProfileDraft => ({
  name: p.name,
  phone: p.phone,
  status: p.status,
  yearsExperience: p.yearsExperience,
  currentCompany: p.currentCompany,
  currentRole: p.currentRole,
  batch: p.batch,
  targetRoles: p.targetRoles,
  locations: p.locations,
  openToRemote: p.openToRemote,
  linkedin: p.linkedin,
  github: p.github,
  portfolio: p.portfolio,
  canReferAt: p.canReferAt,
  helpTopics: p.helpTopics,
  referralCapacity: p.referralCapacity,
  skills: p.skills,
});

type Set = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => void;

export function Section({ title, hint, children, id }: { title: string; hint?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border border-line bg-surface p-4 md:p-5">
      <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>
      {hint && <p className="mt-0.5 text-[13px] leading-5 text-muted">{hint}</p>}
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </section>
  );
}

/** Toggle chips from a list, plus "Add" for anything not listed. */
export function ChipPicker({
  label,
  options,
  value,
  onChange,
  max = 10,
  allowCustom = true,
  placeholder = "Add another",
}: {
  label: string;
  options: readonly string[];
  value: string[];
  onChange: (v: string[]) => void;
  max?: number;
  allowCustom?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = useState("");
  const id = useId();
  const all = [...options, ...value.filter((v) => !options.includes(v))];
  const has = (o: string) => value.some((v) => v.toLowerCase() === o.toLowerCase());
  const toggle = (o: string) => onChange(has(o) ? value.filter((v) => v.toLowerCase() !== o.toLowerCase()) : value.length < max ? [...value, o] : value);
  const add = () => {
    const t = text.trim();
    if (t && !has(t) && value.length < max) onChange([...value, t]);
    setText("");
  };
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-2 text-[13px] font-medium text-muted">
        {label}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {all.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={has(o)}
            onClick={() => toggle(o)}
            className={cx(
              "h-8 rounded-full border px-3 text-[13px] transition-colors",
              has(o) ? "border-transparent bg-select text-select-fg" : "border-line bg-panel text-muted hover:border-line-strong hover:text-fg",
            )}
          >
            {o}
          </button>
        ))}
        {allowCustom && (
          <span className="flex h-8 items-center rounded-full border border-dashed border-line-strong pl-3 pr-1">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
              placeholder={placeholder}
              aria-label={`${label}: ${placeholder}`}
              className="w-28 bg-transparent text-[13px] outline-none placeholder:text-subtle"
            />
            <button type="button" onClick={add} aria-label="Add" className="flex size-6 items-center justify-center rounded-full text-subtle hover:text-fg">
              <Plus className="size-3.5" />
            </button>
          </span>
        )}
      </div>
    </div>
  );
}

/** Skills as removable chips, with suggestions from the skills list while typing. */
export function SkillInput({ value, onChange, label = "Skills" }: { value: string[]; onChange: (v: string[]) => void; label?: string }) {
  const [text, setText] = useState("");
  const suggestions = useMemo(() => (text.trim() ? suggestSkills(text, value, 6) : []), [text, value]);
  const add = (raw: string) => {
    const s = canonicalSkill(raw.trim());
    if (s && !value.some((v) => v.toLowerCase() === s.toLowerCase())) onChange([...value, s]);
    setText("");
  };
  return (
    <Field label={label} hint={value.length ? `${value.length} skills` : "Languages, frameworks, tools: type and press Enter."}>
      {(id) => (
        <div>
          {value.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {value.map((s) => (
                <span key={s} className="flex h-7 items-center gap-1 rounded-full bg-surface-2 pl-2.5 pr-1 text-[13px] ring-1 ring-line">
                  {s}
                  <button type="button" aria-label={`Remove ${s}`} onClick={() => onChange(value.filter((v) => v !== s))} className="flex size-5 items-center justify-center rounded-full text-subtle hover:bg-nav-hover hover:text-fg">
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <input
            id={id}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                if (text.trim()) add(suggestions[0] ?? text);
              }
            }}
            placeholder="e.g. Java, React, SQL"
            className={cx(inputClass, "h-10")}
            autoComplete="off"
          />
          {suggestions.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => add(s)} className="h-7 rounded-full border border-line bg-panel px-2.5 text-[12.5px] text-muted hover:border-line-strong hover:text-fg">
                  + {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Field>
  );
}

function Text({ label, value, onChange, placeholder, type = "text", hint }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; hint?: ReactNode }) {
  return (
    <Field label={label} hint={hint}>
      {(id) => <input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cx(inputClass, "h-10")} />}
    </Field>
  );
}

export function BasicsFields({ d, set }: { d: ProfileDraft; set: Set }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Text label="Full name" value={d.name} onChange={(v) => set("name", v)} placeholder="Syed Abdul Rahman" />
        <Text label="Phone (WhatsApp)" type="tel" value={d.phone} onChange={(v) => set("phone", v)} placeholder="+91 98765 43210" hint="Shared only with members you connect with." />
      </div>
      <div role="radiogroup" aria-label="Right now I am" className="flex flex-col gap-2">
        <p className="text-[13px] font-medium text-muted">Right now I am</p>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(MEMBER_STATUS_LABEL) as MemberStatus[]).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={d.status === s}
              onClick={() => set("status", s)}
              className={cx(
                "h-9 rounded-lg border px-3 text-[13px] transition-colors",
                d.status === s ? "border-transparent bg-select text-select-fg" : "border-line bg-panel text-muted hover:text-fg",
              )}
            >
              {MEMBER_STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Experience (years)" hint="Internships count half.">
          {(id) => (
            <input
              id={id}
              type="number"
              min={0}
              max={40}
              step={0.5}
              value={Number.isFinite(d.yearsExperience) ? d.yearsExperience : 0}
              onChange={(e) => set("yearsExperience", Number(e.target.value))}
              className={cx(inputClass, "h-10")}
            />
          )}
        </Field>
        {d.status === "working" && (
          <>
            <Text label="Company" value={d.currentCompany} onChange={(v) => set("currentCompany", v)} placeholder="Where you work" />
            <Text label="Role" value={d.currentRole} onChange={(v) => set("currentRole", v)} placeholder="Your title" />
          </>
        )}
        {d.status !== "working" && <Text label="VDSA batch (optional)" value={d.batch} onChange={(v) => set("batch", v)} placeholder="e.g. Jan 2026" />}
      </div>
    </>
  );
}

export function GoalsFields({ d, set }: { d: ProfileDraft; set: Set }) {
  return (
    <>
      <ChipPicker label="Roles you want (pick up to 4)" options={ROLE_OPTIONS} value={d.targetRoles} onChange={(v) => set("targetRoles", v)} max={4} />
      <ChipPicker label="Cities you'd work in" options={CITY_OPTIONS} value={d.locations} onChange={(v) => set("locations", v)} max={8} placeholder="Another city" />
      <label className="flex items-center gap-2.5 text-[13.5px]">
        <input type="checkbox" checked={d.openToRemote} onChange={(e) => set("openToRemote", e.target.checked)} className="size-4 accent-[var(--accent)]" />
        Open to remote jobs
      </label>
    </>
  );
}

export function LinksFields({ d, set }: { d: ProfileDraft; set: Set }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Text label="LinkedIn" value={d.linkedin} onChange={(v) => set("linkedin", v)} placeholder="linkedin.com/in/you" />
      <Text label="GitHub" value={d.github} onChange={(v) => set("github", v)} placeholder="github.com/you" />
      <Text label="Portfolio" value={d.portfolio} onChange={(v) => set("portfolio", v)} placeholder="your-site.dev" />
    </div>
  );
}

export function GiveBackFields({ d, set }: { d: ProfileDraft; set: Set }) {
  return (
    <>
      <ChipPicker
        label="Companies where you can refer people"
        options={d.currentCompany ? [d.currentCompany] : []}
        value={d.canReferAt}
        onChange={(v) => set("canReferAt", v)}
        max={5}
        placeholder="Company"
      />
      <ChipPicker label="Topics you can help with" options={HELP_TOPICS} value={d.helpTopics} onChange={(v) => set("helpTopics", v)} allowCustom={false} />
      {(d.canReferAt.length > 0 || d.helpTopics.length > 0) && (
        <Field label="Requests per week you can take" hint="You choose who to accept. Requests stop when you reach this.">
          {(id) => (
            <select id={id} value={d.referralCapacity} onChange={(e) => set("referralCapacity", Number(e.target.value))} className={cx(inputClass, "h-10 w-40")}>
              {[1, 2, 3, 5, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n} per week
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
    </>
  );
}
