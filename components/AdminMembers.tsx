"use client";

/** Admin: the VDSA member list. When sign-in is limited to it, only these emails can join. */
import { Check, Search, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useApp } from "./AppShell";
import { Button, cx, inputClass } from "./ui";

interface ListResponse {
  total: number;
  joined: number;
  required: boolean;
  items: { email: string; name: string; phone: string; batch: string; joined: boolean }[];
}

export function AdminMembers() {
  const { fail, notify } = useApp();
  const [list, setList] = useState<ListResponse | null>(null);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await api<ListResponse>("/api/admin/members"));
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  useEffect(() => {
    // Load the list on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const add = async () => {
    setBusy(true);
    try {
      const r = await api<ListResponse & { added: number }>("/api/admin/members", { body: { text } });
      setList(r);
      setText("");
      notify(`Added or updated ${r.added} members`);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (email: string) => {
    if (!window.confirm(`Remove ${email} from the member list?`)) return;
    try {
      setList(await api<ListResponse>("/api/admin/members", { method: "DELETE", body: { email } }));
    } catch (e) {
      fail(e);
    }
  };

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list?.items ?? []).filter((m) => !s || [m.email, m.name, m.phone, m.batch].some((x) => x.toLowerCase().includes(s))).slice(0, 300);
  }, [list, q]);

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="text-[14px] font-semibold">Add members</h2>
        <p className="mt-0.5 text-[12.5px] leading-5 text-muted">
          Paste one member per line: <span className="font-mono text-[11.5px]">email, name, phone, batch</span>. Only the email is needed. A copied spreadsheet or CSV works too.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          placeholder={"priya@gmail.com, Priya Raman, 98765 43210, Batch 7\narun@gmail.com, Arun Kumar"}
          className={cx(inputClass, "mt-3 resize-y py-2.5 font-mono text-[12.5px] leading-5")}
        />
        <Button className="mt-2" variant="primary" disabled={busy || !text.trim()} onClick={() => void add()}>
          <Upload className="size-4" /> {busy ? "Adding…" : "Add to list"}
        </Button>
        <p className={cx("mt-4 rounded-lg px-3 py-2 text-[12.5px] leading-5 ring-1", list?.required ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-amber-50 text-amber-900 ring-amber-200")}>
          {list?.required
            ? "Sign-in is limited to this list (and the admins)."
            : "Anyone can sign in right now. Set REQUIRE_MEMBER_LIST=true on the server to allow only this list."}
        </p>
      </section>

      <section className="min-w-0 rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold">
            Member list{" "}
            {list && (
              <span className="font-normal text-muted">
                · {list.total} listed · {list.joined} joined
              </span>
            )}
          </h2>
          <label className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className={cx(inputClass, "h-8 pl-8 text-[13px]")} />
          </label>
        </div>
        {!list ? (
          <div className="mt-3 h-40 animate-pulse rounded-lg bg-surface-2/70" />
        ) : list.total === 0 ? (
          <p className="mt-6 text-center text-[13px] text-muted">No members listed yet. Paste your VDSA member emails on the left.</p>
        ) : (
          <ul className="scroll-thin mt-3 max-h-[480px] divide-y divide-line overflow-y-auto">
            {shown.map((m) => (
              <li key={m.email} className="group flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{m.name || m.email}</span>
                  <span className="block truncate text-[11.5px] text-muted">{[m.name && m.email, m.phone, m.batch].filter(Boolean).join(" · ")}</span>
                </span>
                {m.joined && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                    <Check className="size-3" /> Joined
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${m.email}`}
                  onClick={() => void remove(m.email)}
                  className="flex size-7 items-center justify-center rounded-lg text-subtle opacity-100 hover:bg-rose-50 hover:text-rose-700 md:opacity-0 md:group-hover:opacity-100"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
