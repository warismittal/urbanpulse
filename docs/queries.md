# Queries

Residents raise a question or request with a city department and follow it in a conversation.
Officers answer from their department's inbox.

- Code: `lib/store/queries.ts` (data and actions), `app/queries/page.tsx` (UI).
- Entry points: the navbar (with a badge), **Raise a query** in the Citizen app, and the command
  palette.

## Departments

| `Dept` | Label | Desk | First reply within |
|---|---|---|---|
| `commissioner` | Municipal services | Integrated Command & Control Centre | 48 h |
| `traffic` | Traffic & transport | Traffic Management Centre | 24 h |
| `emergency` | Fire & disaster | Fire, Disaster & Rescue | 12 h |
| `environment` | Environment & pollution | Pollution Control Board | 48 h |
| `health` | Health & ambulance | Civil Hospital · 108 control | 24 h |

- Urgent queries get a quarter of the normal time, and never less than 4 h.
- Department ids match the official roles. An officer's inbox is `inboxFor(role, list)`: the
  Commissioner sees every query, and other officers see their own department.

## Data model

```ts
interface Query {
  id: string;                       // "QRY-4821"
  dept: Dept;
  subject: string;                  // ≤ 120 chars
  priority: "low" | "normal" | "urgent";
  status: "open" | "in-progress" | "answered" | "closed";
  by: { name: string; email: string };
  place?: string;
  contact?: string;                 // optional call-back phone/email (officers only)
  messages: { from: "citizen" | "official" | "system"; name: string; text: string; at: number }[];
  createdAt: number;
  updatedAt: number;
  seenByCitizen: boolean;           // drives the "New reply" badges
  seenByOfficial: boolean;
  rating?: number;                  // 1–5, set when the resident closes it
}
```

## Lifecycle

```
raiseQuery ──▶ open ──(officer: Mark in progress)──▶ in-progress
                │                                        │
                └──(officer: Send answer)──▶ answered ◀──┘
                                               │
          resident follow-up ──▶ open ◀────────┤
                                               │
     resident rates ──▶ closed ◀── officer: Close
```

- `raiseQuery` adds the resident's message plus a system acknowledgement. The acknowledgement
  gives the reference, the desk and the deadline, and for urgent emergency or health queries,
  112/108.
- `replyQuery(id, "official", …)` sets the status to `answered` (or `in-progress` when the
  officer chooses **Reply & keep in progress**) and flags it unread for the resident.
- `replyQuery(id, "citizen", …)` reopens an answered or closed query and flags it unread for
  officers.
- `setQueryStatus` and `reassignQuery` (Commissioner only in the UI) add a system message, so the
  thread is a full audit trail.
- `rateQuery` stores the rating and closes the query.
- `markSeen` runs when a thread is opened.

## Helpers

- `guessDept(text)` suggests a department from keywords: signal, parking or challan → traffic;
  fire or flood → emergency; AQI, noise or burning → environment; hospital or ambulance → health;
  water, garbage, pothole or streetlight → municipal.
- `FAQ` holds common questions with answers. The form shows the matches for what's being typed,
  so many queries answer themselves.

## Storage and live updates

Queries are saved under `localStorage["urbanpulse_queries"]`. `useQueries()` uses
`useSyncExternalStore`, and the store listens to the browser's `storage` event. A citizen tab and
an officer tab on the same browser therefore update each other live.

## Connecting a real API

The UI only uses the exported hook and functions, so a server can replace the store without
touching the page.

1. **Endpoints**, for example:

   | Method and path | Does |
   |---|---|
   | `GET /api/queries` | List (filtered by the caller's role on the server) |
   | `POST /api/queries` | Raise a query |
   | `POST /api/queries/:id/messages` | Reply |
   | `PATCH /api/queries/:id` | Status, department or rating |
2. **Make `read()`/`write()` remote.** Fetch the list into the cache and notify listeners. Make
   each action `await fetch(...)`, then refresh. For live updates, poll, or push changes over
   Server-Sent Events or a WebSocket.
3. **Enforce access on the server:** residents see their own queries, officers see their
   department's, and the Commissioner sees all. The client-side filtering is a convenience, not
   security.
4. **Keep the audit trail:** never rewrite messages, only append.
