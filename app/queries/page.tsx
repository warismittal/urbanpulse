"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Ambulance, Building2, CircleHelp, Flame, Inbox, Leaf, MessageSquare, Search, Send, Star, TrafficCone } from "lucide-react";
import { Panel } from "@/components/common/kit";
import { Tabs } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Chip } from "@/components/ui/chip";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth/auth-context";
import { roleInfo, type Role } from "@/lib/auth/roles";
import {
  DEPTS,
  FAQ,
  STATUS_LABEL,
  STATUS_TONE,
  deptInfo,
  deptOf,
  guessDept,
  inboxFor,
  markSeen,
  raiseQuery,
  rateQuery,
  reassignQuery,
  replyQuery,
  setQueryStatus,
  useQueries,
  type Dept,
  type Priority,
  type Query,
  type QueryStatus,
} from "@/lib/store/queries";
import { cn, formatAgo } from "@/lib/utils";

const DEPT_ICON: Record<Dept, React.ComponentType<{ className?: string }>> = {
  commissioner: Building2,
  traffic: TrafficCone,
  emergency: Flame,
  environment: Leaf,
  health: Ambulance,
};

/**
 * Queries: residents raise a question or request with a department and follow
 * the conversation to an answer; officers answer from their department's inbox
 * (the commissioner sees every department and can forward queries).
 */
export default function QueriesPage() {
  const { user } = useAuth();
  if (!user) return null;
  return user.role === "citizen" ? <CitizenQueries me={user} /> : <OfficialInbox me={user} />;
}

/* ------------------------------------------------------------- residents */

function CitizenQueries({ me }: { me: { name: string; email: string } }) {
  const all = useQueries();
  const mine = useMemo(() => all.filter((q) => q.by.email === me.email), [all, me.email]);
  const unread = mine.filter((q) => !q.seenByCitizen).length;
  const [tab, setTab] = useState<"raise" | "mine">(mine.length ? "mine" : "raise");
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div>
      <Header title="Raise a query" blurb="Ask a city department a question or make a request, and follow the conversation to an answer. Every query gets a reference number and a reply deadline." />
      <Tabs<"raise" | "mine">
        ariaLabel="Queries"
        value={tab}
        onChange={setTab}
        items={[
          { id: "raise", label: "New query" },
          { id: "mine", label: "My queries", count: unread || mine.filter((q) => q.status !== "closed").length },
        ]}
      />
      <div className="pt-5">
        {tab === "raise" ? (
          <RaiseForm
            me={me}
            onRaised={(id) => {
              setOpen(id);
              setTab("mine");
            }}
          />
        ) : (
          <Threads list={mine} open={open} setOpen={setOpen} side="citizen" me={me.name} empty="You haven't raised any queries yet." />
        )}
      </div>
    </div>
  );
}

function RaiseForm({ me, onRaised }: { me: { name: string; email: string }; onRaised: (id: string) => void }) {
  const { toast } = useToast();
  const [dept, setDept] = useState<Dept | "">("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [place, setPlace] = useState("");
  const [contact, setContact] = useState("");
  const [tried, setTried] = useState(false);
  const guess = guessDept(`${subject} ${text}`);
  const target: Dept | null = dept || guess;
  const faq = useMemo(() => {
    const t = `${subject} ${text}`.toLowerCase();
    return t.trim().length < 4 ? [] : FAQ.filter((f) => f.re.test(t)).slice(0, 2);
  }, [subject, text]);
  const errs = { subject: subject.trim().length < 5 ? "Give your query a short title (5+ characters)." : "", text: text.trim().length < 15 ? "Describe it in a sentence or two (15+ characters)." : "", dept: target ? "" : "Pick the department to ask." };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errs.subject || errs.text || !target) return;
    const q = raiseQuery({ dept: target, subject, text, priority, by: me, place, contact });
    toast({ tone: "success", title: `Query ${q.id} raised`, description: `Sent to ${deptInfo(target).desk}. You'll see the reply under My queries.` });
    onRaised(q.id);
  };
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Panel title="Your query" description="Fields marked * are required.">
        <form className="space-y-4" onSubmit={submit} noValidate>
          <Field label="Department" htmlFor="q-dept" required error={tried ? errs.dept : ""} helper={!dept && guess ? `Suggested from your words: ${deptInfo(guess).label}` : undefined}>
            <Select id="q-dept" value={dept} onChange={(e) => setDept(e.target.value as Dept | "")} invalid={tried && !!errs.dept}>
              <option value="">{guess ? `Auto · ${deptInfo(guess).label}` : "Choose a department…"}</option>
              {DEPTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label} — {d.topics}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Subject" htmlFor="q-subject" required error={tried ? errs.subject : ""}>
            <Input id="q-subject" value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Streetlight out on Market Street for a week" invalid={tried && !!errs.subject} />
          </Field>
          <Field label="Details" htmlFor="q-text" required error={tried ? errs.text : ""} helper={`${text.length}/2000`}>
            <Textarea id="q-text" rows={5} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="What's happening, since when, and what you'd like done." invalid={tried && !!errs.text} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Where (optional)" htmlFor="q-place">
              <Input id="q-place" value={place} maxLength={80} onChange={(e) => setPlace(e.target.value)} placeholder="Street, sector or landmark" />
            </Field>
            <Field label="Phone or email (optional)" htmlFor="q-contact" helper="Only if you'd like a call back.">
              <Input id="q-contact" value={contact} maxLength={80} onChange={(e) => setContact(e.target.value)} placeholder="+91 …" />
            </Field>
          </div>
          <fieldset>
            <legend className="text-[13px] font-medium text-ink">Priority</legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {(["low", "normal", "urgent"] as Priority[]).map((p) => (
                <label key={p} className={cn("flex cursor-pointer items-center gap-2 rounded-control border px-3 py-2 text-[13px]", priority === p ? "border-primary bg-primary-soft text-primary" : "border-hair text-ink hover:border-hair-strong")}>
                  <input type="radio" name="q-priority" value={p} checked={priority === p} onChange={() => setPriority(p)} className="accent-[var(--color-primary,#2f7d5a)]" />
                  {p === "low" ? "Low" : p === "normal" ? "Normal" : "Urgent"}
                </label>
              ))}
            </div>
          </fieldset>
          {priority === "urgent" && (target === "emergency" || target === "health") ? (
            <p className="rounded-control bg-danger-soft px-3 py-2 text-[13px] text-danger">If anyone is in danger right now, call 112 (or 108 for an ambulance) — don&apos;t wait for a reply here.</p>
          ) : null}
          <div className="flex items-center gap-3">
            <Button type="submit">
              <Send className="h-4 w-4" /> Raise query
            </Button>
            {target ? <span className="text-[12px] text-muted">Goes to {deptInfo(target).desk} · first reply within {priority === "urgent" ? Math.max(4, Math.round(deptInfo(target).hours / 4)) : deptInfo(target).hours} h</span> : null}
          </div>
        </form>
      </Panel>
      <div className="space-y-5">
        <Panel title="Might already be answered" description={faq.length ? "From your words — check before sending." : "Common questions"}>
          <ul className="space-y-3">
            {(faq.length ? faq : FAQ.slice(0, 3)).map((f) => (
              <li key={f.q}>
                <div className="flex items-start gap-2 text-[13px] font-medium text-ink">
                  <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  {f.q}
                </div>
                <p className="mt-1 pl-6 text-[13px] leading-5 text-muted">{f.a}</p>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Who answers what">
          <ul className="space-y-2.5">
            {DEPTS.map((d) => {
              const Icon = DEPT_ICON[d.id];
              return (
                <li key={d.id} className="flex gap-2.5 text-[13px]">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                  <span>
                    <span className="font-medium text-ink">{d.label}</span> <span className="text-muted">· {d.topics} · reply within {d.hours} h</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- officers */

function OfficialInbox({ me }: { me: { name: string; email: string; role: Role } }) {
  const all = useQueries();
  const role = (deptOf(me.role) ?? "commissioner") as Exclude<Role, "citizen">;
  const inbox = useMemo(() => inboxFor(role, all), [role, all]);
  const [status, setStatus] = useState<QueryStatus | "active" | "all">("active");
  const [dept, setDept] = useState<Dept | "all">("all");
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const list = inbox
    .filter((q) => (status === "all" ? true : status === "active" ? q.status === "open" || q.status === "in-progress" : q.status === status))
    .filter((q) => dept === "all" || q.dept === dept)
    .filter((q) => !term.trim() || `${q.id} ${q.subject} ${q.by.name} ${q.place ?? ""} ${q.messages[0]?.text ?? ""}`.toLowerCase().includes(term.trim().toLowerCase()))
    .sort((a, b) => (a.priority === "urgent" ? 0 : 1) - (b.priority === "urgent" ? 0 : 1) || Number(a.seenByOfficial) - Number(b.seenByOfficial) || b.updatedAt - a.updatedAt);
  const info = roleInfo(role);
  const waiting = inbox.filter((q) => q.status === "open" || q.status === "in-progress").length;
  const overdue = inbox.filter((q) => (q.status === "open" || q.status === "in-progress") && Date.now() - q.createdAt > deptInfo(q.dept).hours * 3600e3).length;
  return (
    <div>
      <Header title="Queries inbox" blurb={`Questions and requests from residents for ${role === "commissioner" ? "every department" : info.department}. Answer, update the status, or forward to the right desk.`} />
      <div className="flex flex-wrap gap-2 pb-4">
        <Chip tone="warning">{waiting} waiting</Chip>
        <Chip tone={overdue ? "danger" : "neutral"}>{overdue} past reply deadline</Chip>
        <Chip tone="success">{inbox.filter((q) => q.status === "answered").length} answered</Chip>
        <Chip tone="neutral">{inbox.length} in all</Chip>
      </div>
      <div className="flex flex-wrap items-end gap-3 pb-4">
        <Field label="Status" htmlFor="f-status">
          <Select id="f-status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="active">Waiting (open + in progress)</option>
            <option value="open">Open</option>
            <option value="in-progress">In progress</option>
            <option value="answered">Answered</option>
            <option value="closed">Closed</option>
            <option value="all">All</option>
          </Select>
        </Field>
        {role === "commissioner" ? (
          <Field label="Department" htmlFor="f-dept">
            <Select id="f-dept" value={dept} onChange={(e) => setDept(e.target.value as Dept | "all")}>
              <option value="all">All departments</option>
              {DEPTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field label="Search" htmlFor="f-term" className="min-w-[220px] flex-1">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input id="f-term" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Reference, subject, name, place…" className="h-10 pl-9" />
          </div>
        </Field>
      </div>
      <Threads list={list} open={open} setOpen={setOpen} side="official" me={me.name} role={role} empty={inbox.length ? "Nothing matches these filters." : "No queries yet. When residents raise one for your department it appears here."} />
    </div>
  );
}

/* ---------------------------------------------------------------- shared */

function Header({ title, blurb }: { title: string; blurb: string }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 pb-2 pt-7">
      <div className="max-w-[760px]">
        <h1 className="text-[28px] leading-9 text-ink">{title}</h1>
        <p className="mt-1.5 text-[14px] leading-6 text-muted">{blurb}</p>
      </div>
    </header>
  );
}

function Threads({ list, open, setOpen, side, me, role, empty }: { list: Query[]; open: string | null; setOpen: (id: string | null) => void; side: "citizen" | "official"; me: string; role?: Exclude<Role, "citizen">; empty: string }) {
  const current = list.find((q) => q.id === open) ?? list[0] ?? null;
  useEffect(() => {
    if (current) markSeen(current.id, side);
  }, [current, side]);
  if (!list.length)
    return (
      <div className="rounded-card border border-dashed border-hair p-10 text-center text-[14px] text-muted">
        <Inbox className="mx-auto mb-2 h-6 w-6" aria-hidden="true" />
        {empty}
      </div>
    );
  return (
    <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      <ul className="max-h-[70vh] space-y-2 overflow-auto pr-1" aria-label="Queries">
        {list.map((q) => {
          const unread = side === "citizen" ? !q.seenByCitizen : !q.seenByOfficial;
          const Icon = DEPT_ICON[q.dept];
          return (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => setOpen(q.id)}
                aria-current={current?.id === q.id ? "true" : undefined}
                className={cn("w-full rounded-card border px-3.5 py-3 text-left transition-colors", current?.id === q.id ? "border-primary bg-primary-soft/40" : "border-hair bg-surface hover:border-hair-strong")}
              >
                <div className="flex items-center gap-2 text-[12px] text-muted">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{q.id}</span>
                  <span>·</span>
                  <span>{formatAgo(q.updatedAt)}</span>
                  {unread ? <span className="ml-auto rounded-full bg-primary px-2 text-[11px] font-semibold leading-5 text-on-primary">New reply</span> : null}
                </div>
                <div className={cn("mt-1 truncate text-[14px] text-ink", unread && "font-semibold")}>{q.subject}</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Chip tone={STATUS_TONE[q.status]}>{STATUS_LABEL[q.status]}</Chip>
                  {q.priority === "urgent" ? <Chip tone="danger">Urgent</Chip> : null}
                  {side === "official" ? <span className="text-[12px] text-muted">from {q.by.name}</span> : <span className="text-[12px] text-muted">{deptInfo(q.dept).label}</span>}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      {current ? <Thread key={current.id} q={current} side={side} me={me} role={role} /> : null}
    </div>
  );
}

function Thread({ q, side, me, role }: { q: Query; side: "citizen" | "official"; me: string; role?: Exclude<Role, "citizen"> }) {
  const { toast } = useToast();
  const [text, setText] = useState("");
  const d = deptInfo(q.dept);
  const due = q.createdAt + d.hours * 3600e3;
  const waiting = q.status === "open" || q.status === "in-progress";
  const send = (e: React.FormEvent, status?: QueryStatus) => {
    e.preventDefault();
    if (!text.trim()) return;
    replyQuery(q.id, side, side === "official" ? `${me} · ${d.desk}` : me, text, status);
    setText("");
    toast({ tone: "success", title: side === "official" ? `Reply sent on ${q.id}` : `Follow-up added to ${q.id}` });
  };
  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-primary" aria-hidden="true" />
          {q.subject}
        </span>
      }
      description={`${q.id} · ${d.desk} · raised by ${q.by.name} ${formatAgo(q.createdAt)}${q.place ? ` · ${q.place}` : ""}`}
      action={<Chip tone={STATUS_TONE[q.status]}>{STATUS_LABEL[q.status]}</Chip>}
    >
      {waiting ? <p className={cn("mb-3 text-[12px]", Date.now() > due ? "font-medium text-danger" : "text-muted")}>{Date.now() > due ? "Past the reply deadline" : `Reply due ${formatDue(due)}`}</p> : null}
      {side === "official" && q.contact ? <p className="mb-3 text-[12px] text-muted">Call-back contact: <span className="text-ink">{q.contact}</span></p> : null}
      <ol className="max-h-[46vh] space-y-3 overflow-auto pr-1" aria-label="Conversation" aria-live="polite">
        {q.messages.map((m, i) => (
          <li key={i} className={cn("flex", m.from === "system" ? "justify-center" : (m.from === "citizen") === (side === "citizen") ? "justify-end" : "justify-start")}>
            {m.from === "system" ? (
              <span className="max-w-[90%] rounded-full bg-surface-raised px-3 py-1 text-center text-[12px] text-muted">{m.text}</span>
            ) : (
              <div className={cn("max-w-[85%] rounded-card px-3.5 py-2.5 text-[14px] leading-6", (m.from === "citizen") === (side === "citizen") ? "bg-primary text-on-primary" : "border border-hair bg-surface-raised text-ink")}>
                <div className="mb-0.5 text-[11px] opacity-75">
                  {m.name} · {formatAgo(m.at)}
                </div>
                <div className="whitespace-pre-wrap break-words">{m.text}</div>
              </div>
            )}
          </li>
        ))}
      </ol>
      {q.status !== "closed" ? (
        <form className="mt-4 space-y-2" onSubmit={(e) => send(e)}>
          <label htmlFor={`reply-${q.id}`} className="sr-only">
            {side === "official" ? "Reply to the resident" : "Add a follow-up"}
          </label>
          <Textarea id={`reply-${q.id}`} rows={3} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder={side === "official" ? "Write your answer…" : "Add more detail or reply to the department…"} />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!text.trim()}>
              <Send className="h-4 w-4" /> {side === "official" ? "Send answer" : "Send"}
            </Button>
            {side === "official" ? (
              <>
                <Button type="button" variant="secondary" disabled={!text.trim()} onClick={(e) => send(e, "in-progress")}>
                  Reply &amp; keep in progress
                </Button>
                {q.status === "open" ? (
                  <Button type="button" variant="ghost" onClick={() => setQueryStatus(q.id, "in-progress", me)}>
                    Mark in progress
                  </Button>
                ) : null}
                <Button type="button" variant="ghost" onClick={() => setQueryStatus(q.id, "closed", me)}>
                  Close
                </Button>
                {role === "commissioner" ? (
                  <Select aria-label="Forward to department" className="h-9 w-auto" value={q.dept} onChange={(e) => reassignQuery(q.id, e.target.value as Dept, me)}>
                    {DEPTS.map((x) => (
                      <option key={x.id} value={x.id}>
                        Forward to: {x.label}
                      </option>
                    ))}
                  </Select>
                ) : null}
              </>
            ) : q.status === "answered" ? (
              <span className="text-[12px] text-muted">Happy with the answer? Rate it below to close the query.</span>
            ) : null}
          </div>
        </form>
      ) : null}
      {side === "citizen" && (q.status === "answered" || q.status === "closed") ? <Rating q={q} /> : null}
    </Panel>
  );
}

function Rating({ q }: { q: Query }) {
  const [hover, setHover] = useState(0);
  const val = hover || q.rating || 0;
  return (
    <div className="mt-4 flex items-center gap-2 border-t border-hair pt-3 text-[13px]">
      <span className="text-muted">{q.rating ? "You rated this answer" : "Rate the answer"}</span>
      <div role="radiogroup" aria-label="Rating" className="flex" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={q.rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onMouseEnter={() => setHover(n)} onClick={() => rateQuery(q.id, n)} className="p-0.5">
            <Star className={cn("h-5 w-5", n <= val ? "fill-warning text-warning" : "text-muted")} />
          </button>
        ))}
      </div>
    </div>
  );
}

function formatDue(t: number) {
  const h = Math.round((t - Date.now()) / 3600e3);
  return h <= 1 ? "within the hour" : h < 24 ? `in ${h} h` : `in ${Math.round(h / 24)} days`;
}
