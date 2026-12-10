"use client";

/**
 * Queries: residents raise a question or request with a city department and
 * follow it to an answer; officials answer from their department's inbox.
 *
 * Like the rest of the demo there is no backend: queries live in this
 * browser's localStorage and update live across tabs (sign in as a citizen in
 * one tab and as an officer in another to see both sides). The same shape
 * would back a /api/queries endpoint.
 */
import { useSyncExternalStore } from "react";
import type { Role } from "@/lib/auth/roles";

export type Dept = "commissioner" | "traffic" | "emergency" | "environment" | "health";
export type QueryStatus = "open" | "in-progress" | "answered" | "closed";
export type Priority = "low" | "normal" | "urgent";

export const DEPTS: { id: Dept; label: string; desk: string; topics: string; hours: number }[] = [
  { id: "commissioner", label: "Municipal services", desk: "Integrated Command & Control Centre", topics: "Water, waste, roads, streetlights, property tax, certificates, anything else", hours: 48 },
  { id: "traffic", label: "Traffic & transport", desk: "Traffic Management Centre", topics: "Signals, parking, challans, road closures, buses", hours: 24 },
  { id: "emergency", label: "Fire & disaster", desk: "Fire, Disaster & Rescue", topics: "Fire safety, NOCs, flooding, shelters, evacuation", hours: 12 },
  { id: "environment", label: "Environment & pollution", desk: "Pollution Control Board", topics: "Air quality, noise, burning, trees, industrial smoke", hours: 48 },
  { id: "health", label: "Health & ambulance", desk: "Civil Hospital · 108 control", topics: "Hospitals, ambulances, vaccination, health camps", hours: 24 },
];
export const deptInfo = (d: Dept) => DEPTS.find((x) => x.id === d)!;

export interface QueryMsg {
  from: "citizen" | "official" | "system";
  name: string;
  text: string;
  at: number;
}
export interface Query {
  id: string;
  dept: Dept;
  subject: string;
  priority: Priority;
  status: QueryStatus;
  by: { name: string; email: string };
  /** Where it's about (free text, optional). */
  place?: string;
  /** How to reach the resident besides the app (optional). */
  contact?: string;
  messages: QueryMsg[];
  createdAt: number;
  updatedAt: number;
  /** Has the other side read the latest message? */
  seenByCitizen: boolean;
  seenByOfficial: boolean;
  rating?: number;
}

const KEY = "urbanpulse_queries";
let cache: Query[] | null = null;
const listeners = new Set<() => void>();

function read(): Query[] {
  if (cache) return cache;
  try {
    cache = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Query[];
  } catch {
    cache = [];
  }
  return cache;
}
function write(list: Query[]) {
  cache = list;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or unavailable: keep it in memory */
  }
  listeners.forEach((l) => l());
}
if (typeof window !== "undefined")
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    cache = null;
    listeners.forEach((l) => l());
  });

const EMPTY: Query[] = [];
export function useQueries() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => read(),
    () => EMPTY,
  );
}

/** Which department an official's role answers for (citizens answer for none). */
export const deptOf = (role: Role): Dept | null => (role === "citizen" ? null : role);
/** Queries an official sees: the commissioner sees every department. */
export const inboxFor = (role: Role, list: Query[]) => (role === "commissioner" ? list : list.filter((q) => q.dept === role));

function newId(list: Query[]) {
  let id = "";
  do id = `QRY-${Math.floor(1000 + Math.random() * 9000)}`;
  while (list.some((q) => q.id === id));
  return id;
}

/** Suggest a department from the words in a query. */
export function guessDept(text: string): Dept | null {
  const t = text.toLowerCase();
  const rules: [Dept, RegExp][] = [
    ["traffic", /signal|traffic|parking|challan|jam|bus|road closure|speed|helmet|licen[cs]e/],
    ["emergency", /fire|flood|shelter|evacuat|disaster|rescue|noc|smoke alarm/],
    ["environment", /aqi|air|pollut|noise|burn|smog|dust|tree|industr|smoke/],
    ["health", /hospital|ambulance|doctor|vaccin|health|clinic|108|medicine/],
    ["commissioner", /water|garbage|waste|pothole|street ?light|drain|sewer|tax|certificate|park|electric/],
  ];
  for (const [d, re] of rules) if (re.test(t)) return d;
  return null;
}

export function raiseQuery(q: { dept: Dept; subject: string; text: string; priority: Priority; by: { name: string; email: string }; place?: string; contact?: string }) {
  const list = read();
  const now = Date.now();
  const d = deptInfo(q.dept);
  const id = newId(list);
  const query: Query = {
    id,
    dept: q.dept,
    subject: q.subject.trim().slice(0, 120),
    priority: q.priority,
    status: "open",
    by: q.by,
    place: q.place?.trim() || undefined,
    contact: q.contact?.trim() || undefined,
    messages: [
      { from: "citizen", name: q.by.name, text: q.text.trim().slice(0, 2000), at: now },
      {
        from: "system",
        name: d.desk,
        text: `Query ${id} received by ${d.desk}. ${q.priority === "urgent" ? "Marked urgent — an officer will look at it first. " : ""}Expected first reply within ${q.priority === "urgent" ? Math.max(4, Math.round(d.hours / 4)) : d.hours} hours.${q.priority === "urgent" && (q.dept === "emergency" || q.dept === "health") ? " If someone is in danger right now, call 112 (or 108 for an ambulance)." : ""}`,
        at: now + 1,
      },
    ],
    createdAt: now,
    updatedAt: now,
    seenByCitizen: true,
    seenByOfficial: false,
  };
  write([query, ...list]);
  return query;
}

function update(id: string, f: (q: Query) => Query) {
  write(read().map((q) => (q.id === id ? f({ ...q, messages: [...q.messages] }) : q)));
}

/** A reply on the thread (from the resident, or an officer answering). */
export function replyQuery(id: string, from: "citizen" | "official", name: string, text: string, status?: QueryStatus) {
  const t = text.trim();
  if (!t) return;
  update(id, (q) => {
    q.messages.push({ from, name, text: t.slice(0, 2000), at: Date.now() });
    q.updatedAt = Date.now();
    if (from === "official") {
      q.status = status ?? "answered";
      q.seenByCitizen = false;
      q.seenByOfficial = true;
    } else {
      // A follow-up reopens an answered query.
      if (q.status === "answered" || q.status === "closed") q.status = "open";
      q.seenByOfficial = false;
      q.seenByCitizen = true;
    }
    return q;
  });
}

export function setQueryStatus(id: string, status: QueryStatus, by: string) {
  update(id, (q) => {
    if (q.status === status) return q;
    q.status = status;
    q.updatedAt = Date.now();
    q.messages.push({ from: "system", name: by, text: `Status changed to “${STATUS_LABEL[status]}” by ${by}.`, at: Date.now() });
    return q;
  });
}

export function reassignQuery(id: string, dept: Dept, by: string) {
  update(id, (q) => {
    if (q.dept === dept) return q;
    q.messages.push({ from: "system", name: by, text: `Forwarded from ${deptInfo(q.dept).desk} to ${deptInfo(dept).desk}.`, at: Date.now() });
    q.dept = dept;
    q.seenByOfficial = false;
    q.updatedAt = Date.now();
    return q;
  });
}

export function rateQuery(id: string, rating: number) {
  update(id, (q) => ({ ...q, rating, status: "closed", updatedAt: Date.now() }));
}

export function markSeen(id: string, side: "citizen" | "official") {
  const q = read().find((x) => x.id === id);
  if (!q || (side === "citizen" ? q.seenByCitizen : q.seenByOfficial)) return;
  update(id, (x) => ({ ...x, [side === "citizen" ? "seenByCitizen" : "seenByOfficial"]: true }));
}

export const STATUS_LABEL: Record<QueryStatus, string> = { open: "Open", "in-progress": "In progress", answered: "Answered", closed: "Closed" };
export const STATUS_TONE: Record<QueryStatus, "warning" | "info" | "success" | "neutral"> = { open: "warning", "in-progress": "info", answered: "success", closed: "neutral" };

/** Answers to common questions, shown while a resident types (so many queries answer themselves). */
export const FAQ: { q: string; a: string; dept: Dept; re: RegExp }[] = [
  { q: "How do I report a pothole, garbage or a water leak?", a: "Use Citizen app → Report an issue: drop a pin, pick the category and add a photo. It's routed to the right crew with a deadline, and you can track it under My complaints.", dept: "commissioner", re: /pothole|garbage|leak|water|waste/ },
  { q: "How do I pay or contest a traffic challan?", a: "Challans can be paid online on the state transport portal. To contest one, raise a query with Traffic & transport and include the challan number and photos.", dept: "traffic", re: /challan|fine|ticket/ },
  { q: "Is the air safe to go out today?", a: "Citizen app → Traffic & air shows the live AQI near your home and a forecast. Above 200, limit time outdoors, especially for children and older people.", dept: "environment", re: /aqi|air|pollut|smog/ },
  { q: "How do I get an ambulance?", a: "Call 108 (or 112) straight away — don't wait for a reply here. The SOS button at the top of every page also alerts the control room.", dept: "health", re: /ambulance|emergency|accident|108/ },
  { q: "Where is my nearest relief shelter?", a: "Citizen app → Nearby services lists shelters, hospitals and police stations from your home, with directions.", dept: "emergency", re: /shelter|flood|evacuat/ },
  { q: "A streetlight is out on my road", a: "Report it in Citizen app → Report an issue, or raise a query with Municipal services with the street name; crews repair streetlights within 48 hours.", dept: "commissioner", re: /street ?light|lamp|dark road/ },
];
