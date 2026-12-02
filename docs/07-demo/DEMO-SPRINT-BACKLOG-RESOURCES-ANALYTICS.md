# Demo Script — Sprint, Sprint Backlog, Resources & Workspace Analytics

**My slot:** ~6.5 minutes (hard stop) — I present all four features; the extras below add ~3 min only if I get more time.
**Stack:** already running and logged in before the session starts (backend `:8080`, frontend `:5173`).

## Flow (slide layout)

> **1. Select Workspace** → **2. Create Sprint** → **3. Plan Backlog** → **4. Run Board** → **5. Share Resources** → **6. Read Analytics**

| Step | Starts | What the audience sees |
| --- | --- | --- |
| **1. Select Workspace** | 0:00 | Story line + Team Pixel workspace on the Backlog tab |
| **2. Create Sprint** | 0:20 | Sprint created as `PLANNED`; empty start rejected |
| **3. Plan Backlog** | 1:10 | Two items, product↔sprint drag, one 422 validation |
| **4. Run Board** | 2:20 | Start sprint, To do → Done, History, Activity Trail |
| **5. Share Resources** | 3:30 | Document added, signed-ticket download |
| **6. Read Analytics** | 4:20 | KPIs, URL-backed filters, drill-down, XLSX export |
| Close | 5:50 | 20-second recap |

**Extras (+~3 min, only if I get the time):** complete-sprint guard (blocked toast → finish items → **Completed**),
add an external link, and the inverted-date 422 demo. Never trade the board move or the export for these.

---

## Pre-flight (2 minutes, stack already running)

- [ ] Backend and frontend up; browser logged in as admin.
- [ ] Workspace list → **Team Pixel — "Student Support Portal"** opens (sprints + resources already seeded).
- [ ] **Backlog** tab shows sprint boxes + product backlog box.
- [ ] **Analytics → Project Analytics → Demo E-Commerce Hub** shows non-empty KPI cards.
- [ ] Zoom ≥ 110%, notifications off, all tabs pre-opened.

| Screen | URL |
| --- | --- |
| Workspace list | `/management/workspaces/candidates` |
| Sprint Backlogs | `/sprint-backlogs` |
| Project Analytics | `/analytics/projects` |

> Team Nova ("Learning Resource Hub") has **no workspace yet** — do not open it on stage.

---

## Step 1 — Select Workspace (0:00–0:20)

**Do:** Workspace list → **Team Pixel / Student Support Portal** → **Backlog** tab.
**Say:** "One team workspace, end to end: sprint plan → backlog → board → shared resources → delivery analytics. Every action is role-guarded, audited, and read back from the server."
**Expect:** Sprint boxes (name, dates, status, item count) + product backlog box.

---

## Step 2 — Create Sprint (0:20–1:10)

**Do:** **Create sprint** → name `Sprint Demo — Presentation`, goal, start/end → Save.
**Say:** "Created as **Planned** by the server — the client cannot set another status; name is unique per project/team and both dates are required."
**Do:** Click **Start sprint** on the new (empty) sprint.
**Say:** "Rejected: a sprint cannot start without work items — and only one sprint per project may be Active. The API enforces it; the button only reflects the rule."
**Expect:** `Không thể bắt đầu Sprint: Sprint Backlog chưa có Backlog item nào.`

---

## Step 3 — Plan Backlog (1:10–2:20)

**Do:** **+ Create** in the new sprint box → `Payment gateway integration` (Story, High, 8h) and `Fix session timeout bug` (Bug, Urgent, 3h).
**Say:** "Work types and priorities are fixed enums; estimate is hours ≥ 0. An item without a sprint stays in the product backlog."
**Do:** Drag one item from **Backlog** into the sprint box, then drag one back.
**Say:** "Each drop re-assigns through the sprint planning endpoint and reloads from the server — no half-moved state."
**Do (fast):** **Project Management → Sprint Backlogs → Create** → empty title, then a start date with no end date.
**Say:** "Field-keyed 422: title 1–200, description ≤ 1000, start/end both-or-none, assignee must be an active team member."

---

## Step 4 — Run Board (2:20–3:30)

**Do:** Back to the sprint box → **Start sprint** → **Kanban Board** → drag one item To do → In progress → Review → Done.
**Say:** "Only the Active sprint shows here; moves follow an explicit matrix — illegal jumps are rejected. Every move persists immediately."
**Do:** Toggle **List** → **History** on that row → open **Activity Trail**.
**Say:** "Each change is audited with actor, time, before/after and correlation id — the same log that feeds cycle and lead time."

---

## Optional — complete the sprint (extra ~50 s)

**Do:** **Backlog** tab → **Complete sprint** with one item still open → toast → finish it to Done → **Complete sprint** again.
**Say:** "Completion needs every item and subtask Done; then the scope locks."
**Expect:** Blocked with the unfinished count, then **Completed**.

---

## Step 5 — Share Resources (3:30–4:20)

**Do:** Workspace → **Resources** tab → search → switch **ALL / FILE / LINK**.
**Say:** "Documents and links grouped per project; search covers title, description, URL and file name."
**Do:** **Add resource → Document** → attach a small PDF/DOCX → Save.
**Say:** "Extensions and size limit come from the server and are re-checked on upload; files live in private storage."
**Do:** **Download** that file.
**Say:** "No permanent URL: a 5-minute ticket is issued per file, then the download uses the token."

---

## Step 6 — Read Analytics (4:20–5:50)

**Do:** **Analytics → Project Analytics → Demo E-Commerce Hub** → point at the four KPI cards.
**Say:** "Read-only: data endpoints are GET, the only POST is export, and responses are `no-store`. Cycle time = first In progress → Done, lead time = created → Done, in whole days — so same-day moves report 0.0."
**Do:** Scope → `Sprint scope`, pick a sprint, set a date range → **Apply** → reload the page.
**Say:** "Applied filters live in the URL (`scope, sprintId, startDate, endDate, itemType`), so a reload or shared link keeps the view."
**Do:** Click a bar in the creation trend → drawer → **Open detail**.
**Say:** "Every chart point drills into the exact items behind it, with the same filters."
**Do:** **Export report → Export as Excel (.xlsx)** → open the file.
**Say:** "Export needs `PROJECT_ANALYTICS_EXPORT`, uses the same filtered payload, is audited, and returns 7 sheets."

---

## Close (5:50–6:10)

> "Sprint = the iteration contract with server guards. Sprint Backlog = work units with a workflow and
> audit trail. Resources = briefs and documents through signed downloads. Analytics = traceable KPIs you
> can export — read-only, permission-scoped, never cached."

If asked about roles: students hold read + download only, and analytics export is a separate authority
(seeded student login `student@example.com` / `password123`) — enforced by the API, not by hidden buttons.

---

## Q&A cheat sheet (if asked)

**Endpoints**
- `GET/POST/PUT/DELETE /api/sprints` · `GET|PUT /api/sprints/{id}/backlog-items` · `GET /api/sprints/{id}/audit-logs`
- `GET/POST/PUT/DELETE /api/sprint-backlogs` · `/{id}/audit-logs` · `/by-key/{taskKey}` · `/by-sprint/{sprintId}` · `/milestone-options` · `/assignee-options`
- `GET/POST /api/workspaces/{id}/resources` · `PUT|DELETE /{resourceId}` · `POST /{resourceId}/files` · `GET .../download-ticket` → `.../download?token=…`
- `GET /api/projects/analytics/options` · `GET /api/projects/{projectId}/analytics` · `/drill-down` · `POST /api/projects/{projectId}/analytics/export?format=CSV|XLSX|PDF`

**Rules**
- Sprint: created `PLANNED`; dates required; one Active per project; start needs ≥1 item; complete needs all items + subtasks Done.
- Sprint Backlog: `TODO→IN_PROGRESS→REVIEW→DONE` (one step back allowed); optimistic locking → 409; audit + outbox per change.
- Resources: read `PROJECT_RESOURCE_READ` / `..._FILE_READ`; mutations `PROJECT_RESOURCE_CREATE|UPDATE|DELETE`; ticket TTL 300 s.
- Analytics: source `sprint_backlog` (`sprint_id IS NULL` = product backlog); cycle/lead from `sprint_backlog_audit_log`; 422 for unknown scope/type, inverted range, foreign sprint.

---

## If something breaks

| Symptom | Immediate action |
| --- | --- |
| Backlog box empty | Create 1–2 items live; move on |
| Analytics charts empty | Stay on the KPI cards; jump to drill-down/export talking points |
| Export disabled | Check the filters have data; the tooltip states the reason |
| Running late | Skip the optional completion step, the extra link and the 422 demo — keep the board move and the export |

Do not reset the DB or edit seeds during the slot.

---

## Evidence to capture (after the run)

1. Sprint box `Planned → Active → Completed`.
2. Blocked "Complete sprint" toast.
3. Kanban after the 3-step move + **History**.
4. Resources with link + document + completed download.
5. Analytics KPI strip + drill-down drawer.
6. Downloaded XLSX open in Excel.

---

### Rehearsal

Run it twice with a stopwatch on a fresh backend start; 6.5 minutes assumes no re-typing. Reuse the sprint
name `Sprint Demo — Presentation` and clear any leftover Active sprint before the real run.
