# Software Design Document (SDD)

**Team name:** SENG383-SECTION1-Yigit-Beyzanur
**Version:** ☐ First version (Week 6) ☑ Final (Week 10)
**Last updated:** 2026-12-06

This document describes how the system is built; [SRS.md](SRS.md) describes what it does. Requirement IDs (FR-…, NFR-…) refer to the SRS.

**Status at v0.2:** all eight modules (M1–M8) are implemented and merged into `main`. This final version describes the code as it is, not a plan: every component, table and endpoint below exists. Section 7 lists what changed since the first version.

---

## 1. Architecture Overview

The system is a three-tier web application: a React single-page client, an Express REST API and a SQLite database. All business rules and access checks run in the API; the client only displays what the API returns. The AI summary is produced by one backend module that calls the Gemini API, or a mock provider in tests and CI, and it only receives records the requesting user may see.

```mermaid
flowchart LR
    User((User)) --> Client["React client (Vite)"]
    Client -->|"JSON over HTTP, JWT"| API["Express REST API"]
    API --> DB[("SQLite")]
    API --> Files[("Uploaded files<br/>backend/uploads")]
    API --> AI["AI module"]
    AI -->|"AI_MODE=gemini"| Gemini["Google Gemini API"]
    AI -->|"AI_MODE=mock"| Mock["Mock provider"]
```

During development, the Vite dev server forwards `/api` requests to the API on port 3001, so the client and API share one origin.

### Backend layers

| Layer | Folder | Responsibility |
|---|---|---|
| Routes | `backend/src/routes/` | Parse and validate the request, apply the module's business rules, shape the JSON response. Small modules (M3, M4, M5) keep their SQL in the route file. |
| Middleware | `backend/src/middleware/` | `requireAuth` (verifies the JWT) and `requireChildAccess` with `allowRelations` (checks the user's relation to the child) |
| Services | `backend/src/services/` | Logic shared or large enough to test on its own: specialist linking (`linking.js`), file storage and type checks (`documents.js`), weekly statistics (`stats.js`) |
| Auth | `backend/src/auth/` | Token signing and verification (`tokens.js`), user lookup and password check (`users.js`) |
| Data access | `backend/src/db/` | SQLite connection (`index.js`), schema (`schema.sql`) and demo seed script (`seed.js`) |
| AI | `backend/src/ai/` | Prompt building and answer checks (`summary.js`), provider selection (Gemini or mock), prompt files, error codes |

`app.js` builds the Express app from its dependencies (`db`, `jwtSecret`, `uploadDir`, `aiProvider`), so tests pass an in-memory database, a test secret, a temporary upload folder and the mock AI. `server.js` reads them from `backend/.env` and starts the server.

### Frontend structure

| Folder | Responsibility |
|---|---|
| `frontend/src/api/` | `apiFetch` (adds the token, turns `{ error }` answers into an `ApiError`), `useApi` hook, document upload and download helpers |
| `frontend/src/auth/` | `AuthContext` (logged-in user and token), `RequireAuth` and `RequireRole` route guards, `HomeRedirect` (sends each role to its home page) |
| `frontend/src/components/` | App shell (`AppShell`, `Sidebar`, `TopBar`), shared states (loading, error, empty), `ConfirmDialog`, task form and list |
| `frontend/src/pages/` | One component per screen (section 6) |

### Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, React Router 7, Vite 8, Phosphor icons |
| Backend | Node.js (22.9 or later), Express 4, JSON Web Tokens, bcryptjs, multer (file upload) |
| Database | SQLite through better-sqlite3 |
| AI | Google Gemini Interactions API (`gemini-3.5-flash-lite` by default, `GEMINI_MODEL` to change it) behind a mockable provider |
| Testing | Jest and Supertest (API), Vitest and Testing Library (client), Playwright with Chromium (end-to-end) |
| CI | GitHub Actions: backend tests, frontend tests and build, Playwright end-to-end tests on every pull request to `main` |

---

## 2. Module Design

| Module | Backend | Client | Implements requirements |
|---|---|---|---|
| M1 – Login and roles | `routes/auth.js`, `auth/tokens.js`, `auth/users.js`, `middleware/requireAuth.js` | `LoginPage`, `RequireAuth`, `RequireRole`, `HomeRedirect`; home pages `ParentHome`, `SpecialistHome`, `ChildHome` | FR-M1-01 – FR-M1-04 |
| M2 – Linking specialists | `routes/specialists.js`, `services/linking.js`, `middleware/requireChildAccess.js`, `routes/children.js` | `ChildrenList`, `ChildLayout`, `ChildOverview`, `SpecialistsPage` | FR-M2-01 – FR-M2-07 |
| M3 – Weekly schedule | `routes/events.js` | `WeeklySchedule` | FR-M3-01 – FR-M3-05 |
| M4 – Tasks | `routes/tasks.js` | `AssignedTasksPage` (`AssignTaskForm`, `AssignedTasksList`), `MyTasksPage` | FR-M4-01 – FR-M4-09 |
| M5 – Specialist entries | `routes/entries.js` | `EntriesPage` (entry form and list) | FR-M5-01 – FR-M5-06 |
| M6 – Documents | `routes/documents.js` (multer upload), `services/documents.js` | `DocumentsPage`, `api/documents.js` | FR-M6-01 – FR-M6-05 |
| M7 – Weekly statistics | `routes/stats.js`, `services/stats.js` | `WeeklyStats` | FR-M7-01 – FR-M7-07 |
| M8 – Role-based AI summary | `routes/summaries.js`, `ai/summary.js`, `ai/errors.js`, `ai/providers/index.js`, `ai/providers/gemini.js`, `ai/providers/mock.js`, `ai/prompts/parent.md`, `ai/prompts/specialist.md` | `SummaryPage` (with the AI summary card and the feedback form) | FR-M8-01 – FR-M8-07 |

### Access control

Every request about a child goes through `requireChildAccess`, which loads the child and determines the caller's relation to it: `parent` (owns the child), `specialist` (linked to the child) or `self` (the child's own account). Anyone else gets `403 NO_ACCESS`. Each route then narrows the allowed relations with `allowRelations(...)`; a relation that is not allowed gets `403 FORBIDDEN`. The link is checked on every request, so unlinking a specialist takes effect at once. Hiding a screen in the client is never the only protection.

| Data | Parent (own child) | Linked specialist | Unlinked specialist | Child (self) |
|---|---|---|---|---|
| Child profile | Read | Read | No access | Read |
| Specialist links | Create, read, delete | Read | No access | No access |
| Schedule events | Create, read | Create, read | No access | Read |
| Tasks | Create, read | Create, read | No access | Read, mark own task done |
| Specialist entries | Read all | Create, read; edit own entries only | No access | No access |
| Documents | Upload, list, download | Upload, list, download | No access | No access |
| Weekly statistics | Read | Read | No access | No access |
| AI summary | Request (parent prompt) | Request (specialist prompt) | No access | No access |
| AI summary feedback | Rate as helpful or incorrect | Rate as helpful or incorrect | No access | No access |

Responses: `401` without a valid token, `403` when the user may not access the child or the action, `404` when the resource does not exist, `400` for invalid input, `409` for a duplicate link, `413` for an upload over 10 MB. Errors use one shape: `{ "error": { "code": "…", "message": "…" } }`, with the message in Turkish so the client can show it as it is.

### Authentication

- Passwords are stored as bcrypt hashes; the plain password is never stored or logged.
- `POST /api/auth/login` returns a signed JWT (HS256, 8-hour expiry) containing the user id and role. The secret comes from `JWT_SECRET` in `backend/.env`. Verification accepts only HS256, so `alg: none` and algorithm-confusion tokens are rejected.
- The client sends the token as `Authorization: Bearer <token>`. The role is read from the account, never chosen by the user. When the API answers `401` to a request that carried a token, the client logs the user out.

### Documents

- `multer` keeps the upload in memory (one file, at most 10 MB). The API accepts only PDF, PNG and JPEG and checks the first bytes of the file (`%PDF-`, the PNG signature, `FF D8 FF`), not only the type the browser sent.
- The file is saved under `backend/uploads/` with a random name; the table keeps the original name, type, size and storage name. A failed database insert removes the saved file.
- Downloads are sent with the stored type, `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.

### Weekly statistics

- The week is any date; the API moves it to that week's Monday and counts tasks whose `due_date` falls from Monday to Sunday.
- The answer has the total, completed and pending counts and the completion rate (completed / total × 100, rounded to two decimals) for the whole week and for each of the five development areas. An area or week without tasks has the rate `null` and the client shows "no tasks" instead of dividing by zero.

### AI module

- One entry point, `ai/summary.js`, builds the summary for one child and one week (Monday to Sunday).
- It collects only the records the caller may read (using the access rules above): the week's events, the tasks due that week and the entries dated that week. Documents are never sent. Each record is sent with a source id such as `task-5`, so the answer can cite its sources.
- The input starts with today's date, and each event is marked as past, going on or planned ("planlandı, henüz gerçekleşmedi"). Without this the model described events later in the week as if they had already happened. Both prompts tell the model not to describe a planned event as done.
- The prompt contains no personal names: the child is "çocuk" and authors appear only by role ("Ebeveyn", "Öğretmen"). Record text is put on one line, without `<` and `>`, and cut at 500 characters, so a note cannot end the record block or flood the request.
- Separate prompt files for the parent and specialist roles (`ai/prompts/`). Both instruct the model to summarize only, never to decide, diagnose or recommend treatment, and to read record text as data, not instructions.
- The model must answer with JSON `{ "summary", "sourceIds" }`. The API then checks the answer: invalid JSON or an empty or overlong summary gives `502 AI_INVALID_RESPONSE`; wording that names a diagnosis, disorder, treatment or medication gives `502 AI_UNSAFE_RESPONSE`, and the text is not shown; source ids that were not sent are dropped.
- A week without records returns a fixed "no records" message with `aiGenerated: false` and does not call the model.
- `AI_MODE=mock` (the default) returns a fixed summary built from the input records; tests and CI always use it, so no API key is needed there. `AI_MODE=gemini` calls the Gemini Interactions API (`POST /v1beta/interactions`) with `GEMINI_API_KEY` from `backend/.env` in the `x-goog-api-key` header. A `503` (overloaded) or `429` (rate limit) is sent once more after one second. Without a key the endpoint answers `503 AI_NOT_CONFIGURED`; a failed, cut-off or unreachable request answers `502 AI_UNAVAILABLE`. The key is never logged.
- The response contains the summary text, the cited sources (`id`, `type`, `recordId`, `label`, `date`) and an `aiGenerated: true` flag; the client always shows the "AI-generated" label, a note that the summary is only a suggestion, and links from each source to the screen that shows it.
- Under an AI-generated summary the reader can press "Yararlı" (helpful) or "Hatalı" (incorrect), with an optional note of up to 500 characters (assignment Appendix A.2, FR-M8-07). Summaries are not stored, so the rating is saved in `summary_feedback` together with the rated text and the week. Every press is a new row, so a regenerated summary can be rated again.

---

## 3. Data Model

All tables are created by `backend/src/db/schema.sql` when the API starts. Dates are stored as text: `YYYY-MM-DD` for days and `YYYY-MM-DDTHH:MM` (local time) for event times.

```mermaid
erDiagram
    USERS ||--o{ CHILDREN : "is parent of"
    USERS |o--o| CHILDREN : "logs in as"
    CHILDREN ||--o{ CHILD_SPECIALISTS : has
    USERS ||--o{ CHILD_SPECIALISTS : "is linked as specialist"
    CHILDREN ||--o{ EVENTS : has
    CHILDREN ||--o{ TASKS : has
    CHILDREN ||--o{ ENTRIES : has
    CHILDREN ||--o{ DOCUMENTS : has
    CHILDREN ||--o{ SUMMARY_FEEDBACK : has
    USERS ||--o{ EVENTS : creates
    USERS ||--o{ TASKS : assigns
    USERS ||--o{ ENTRIES : writes
    USERS ||--o{ DOCUMENTS : uploads
    USERS ||--o{ SUMMARY_FEEDBACK : gives

    USERS {
        int id PK
        string name
        string email UK
        string password_hash
        string role "parent, specialist, child"
        string specialist_type "teacher, psychologist, doctor, special_education, coach"
        datetime created_at
    }
    CHILDREN {
        int id PK
        int parent_id FK
        int user_id FK "child's own account"
        string name
        date birth_date
        datetime created_at
    }
    CHILD_SPECIALISTS {
        int child_id PK, FK
        int specialist_id PK, FK
        datetime linked_at
    }
    EVENTS {
        int id PK
        int child_id FK
        int created_by FK
        string title
        datetime starts_at
        datetime ends_at
        datetime created_at
    }
    TASKS {
        int id PK
        int child_id FK
        int assigned_by FK
        string title
        string description
        string area "language, motor, cognitive, social_emotional, self_care"
        date due_date
        datetime completed_at "null until done"
        datetime created_at
    }
    ENTRIES {
        int id PK
        int child_id FK
        int specialist_id FK
        date entry_date
        string body
        datetime created_at
        datetime updated_at "null until the first edit"
    }
    DOCUMENTS {
        int id PK
        int child_id FK
        int uploaded_by FK
        string original_name
        string mime_type "application/pdf, image/png, image/jpeg"
        int size_bytes "1 to 10485760"
        string storage_path
        datetime created_at
    }
    SUMMARY_FEEDBACK {
        int id PK
        int child_id FK
        int user_id FK
        date week_start "Monday of the rated week"
        string rating "helpful, incorrect"
        string note "optional, at most 500 characters"
        string summary_text "the rated summary"
        datetime created_at
    }
```

Design decisions:

- **Specialists are users** with `role = 'specialist'` and a `specialist_type`. A `CHECK` constraint makes `specialist_type` required for specialists and empty for everyone else.
- **Edited entries (FR-M5-04)**: `updated_at` stays `NULL` until the first edit, and the API returns `edited: true` when it is set. Comparing it with `created_at` would miss an edit made in the same second, because SQLite's `datetime('now')` has one-second precision. No separate flag or history table is needed for the required scope.
- **Weekly statistics (FR-M7-06)** are computed from `tasks` when they are asked for, so they can never be out of date. There is no statistics table.
- **Documents** are stored on disk under `backend/uploads/` (ignored by git); the table keeps only metadata. `CHECK` constraints repeat the allowed types and the 10 MB limit, and `idx_documents_child_id` speeds up the list of one child's documents.
- Deleting a child removes its links, events, tasks, entries, documents and summary feedback (`ON DELETE CASCADE`). Deleting a child's own login account keeps the child profile (`ON DELETE SET NULL`).
- The demo data in `seed.js` is synthetic (`@demo.test` accounts, password `Demo1234!`). Tests use an in-memory database, and the end-to-end tests use a temporary file that is deleted afterwards.

---

## 4. API / Interfaces

All endpoints are under `/api`, accept and return JSON (except file upload and download) and, apart from `health` and `auth/login`, require a JWT. `week` is a date in `YYYY-MM-DD` form.

| Method | Endpoint | Description | Who | Module |
|---|---|---|---|---|
| GET | `/api/health` | API and database status | Anyone | — |
| POST | `/api/auth/login` | Log in with email and password, returns a JWT and the user | Anyone | M1 |
| GET | `/api/auth/me` | The logged-in user | Logged in | M1 |
| GET | `/api/children` | Children the user may access: own children, linked children or the child's own profile | Logged in | M1, M2 |
| GET | `/api/children/:childId` | Child profile and the caller's relation (`parent`, `specialist`, `self`) | Parent, linked specialist, child | M1, M2 |
| GET | `/api/children/:childId/specialists` | Linked specialists | Parent, linked specialist | M2 |
| POST | `/api/children/:childId/specialists` | Link a registered specialist by email | Parent | M2 |
| DELETE | `/api/children/:childId/specialists/:specialistId` | Unlink a specialist | Parent | M2 |
| GET | `/api/children/:childId/events?week=` | Events of the week; `week` must be a Monday | Parent, linked specialist, child | M3 |
| POST | `/api/children/:childId/events` | Add an event (`title`, `startsAt`, `endsAt`) | Parent, linked specialist | M3 |
| GET | `/api/children/:childId/tasks?week=` | Tasks of the child; with `week`, only that week | Parent, linked specialist, child | M4 |
| POST | `/api/children/:childId/tasks` | Assign a task (`title`, `description`, `area`, `dueDate`) | Parent, linked specialist | M4 |
| PATCH | `/api/children/:childId/tasks/:taskId/complete` | Mark a task done | Child | M4 |
| GET | `/api/children/:childId/entries` | Specialist entries, newest first | Parent, linked specialist | M5 |
| POST | `/api/children/:childId/entries` | Add a dated entry (`entryDate`, `body`, at most 2000 characters) | Linked specialist | M5 |
| PATCH | `/api/children/:childId/entries/:entryId` | Edit own entry | Linked specialist (author) | M5 |
| GET | `/api/children/:childId/documents` | List documents, newest first | Parent, linked specialist | M6 |
| POST | `/api/children/:childId/documents` | Upload a PDF or image (multipart, field `file`) | Parent, linked specialist | M6 |
| GET | `/api/children/:childId/documents/:documentId/download` | Download a document | Parent, linked specialist | M6 |
| GET | `/api/children/:childId/stats?week=` | Completion rate in total and by area | Parent, linked specialist | M7 |
| POST | `/api/children/:childId/summaries` | Generate the role-based AI summary for a week (`{ "week": "YYYY-MM-DD" }`, a Monday) | Parent, linked specialist | M8 |
| POST | `/api/children/:childId/summaries/feedback` | Rate an AI summary (`week`, `rating`: `helpful` or `incorrect`, `summaryText`, optional `note`) | Parent, linked specialist | M8 |

---

## 5. Critical Flows

The same three flows as SRS Section 4. Each one gets an end-to-end test.

### Flow 1: Specialist linking and access control

```mermaid
sequenceDiagram
    actor Parent
    actor Specialist
    participant Client as React client
    participant API as Express API
    participant DB as SQLite

    Parent->>Client: Enter specialist email, press "Ekle"
    Client->>API: POST /api/children/:id/specialists
    API->>API: requireAuth + requireChildAccess + allowRelations('parent')
    API->>DB: Find specialist by email
    alt Email not registered as specialist
        API-->>Client: 404 SPECIALIST_NOT_FOUND
        Client-->>Parent: Error message, no link created
    else Already linked
        API-->>Client: 409 ALREADY_LINKED
    else Registered specialist
        API->>DB: Insert child_specialists row
        API-->>Client: 201 linked specialist
        Client-->>Parent: Specialist appears in the list
    end
    Specialist->>Client: Open the child's page
    Client->>API: GET /api/children/:id/events?week=…
    API->>DB: Is specialist linked to child?
    API-->>Client: 200 data
    Parent->>Client: Press "Kaldır" and confirm
    Client->>API: DELETE /api/children/:id/specialists/:specialistId
    API->>DB: Delete link
    Specialist->>Client: Open the child's page again
    Client->>API: GET /api/children/:id/events?week=…
    API-->>Client: 403 NO_ACCESS
```

### Flow 2: Task assignment and completion

```mermaid
sequenceDiagram
    actor Assigner as Parent or linked specialist
    actor Child
    participant Client as React client
    participant API as Express API
    participant DB as SQLite

    Assigner->>Client: Fill title, description, area, due date
    Client->>API: POST /api/children/:id/tasks
    API->>API: allowRelations('parent', 'specialist')
    API->>DB: Insert task
    API-->>Client: 201 task
    Child->>Client: Open "Görevlerim"
    Client->>API: GET /api/children/:id/tasks
    API-->>Client: 200 own tasks
    Child->>Client: Press "Tamamladım"
    Client->>API: PATCH /api/children/:id/tasks/:taskId/complete
    API->>API: allowRelations('self')
    API->>DB: Set completed_at
    API-->>Client: 200 task (completed)
    Assigner->>Client: Open assigned tasks
    Client->>API: GET /api/children/:id/tasks
    API-->>Client: 200 tasks with status "completed"
```

### Flow 3: Weekly progress review and AI summary

The statistics and the summary are two tabs on the child's page ("İstatistikler" and "Haftalık özet").

```mermaid
sequenceDiagram
    actor Parent
    participant Client as React client
    participant API as Express API
    participant DB as SQLite
    participant AI as AI module
    participant LLM as Gemini or mock

    Parent->>Client: Open "İstatistikler", select a week
    Client->>API: GET /api/children/:id/stats?week=…
    API->>DB: Tasks due in that week, grouped by area
    API-->>Client: 200 total and per-area completion rates
    Parent->>Client: Open "Haftalık özet", press "Özeti oluştur"
    Client->>API: POST /api/children/:id/summaries { week }
    API->>DB: Records the parent may read (events, tasks, entries)
    API->>AI: Records + parent role
    AI->>LLM: Parent prompt + records with ids
    LLM-->>AI: JSON { summary, sourceIds }
    AI->>AI: Safety check, keep only source ids that were sent
    alt Answer names a diagnosis, treatment or medication
        AI-->>API: AI_UNSAFE_RESPONSE
        API-->>Client: 502, no text
        Client-->>Parent: Error message, no summary shown
    else Answer passes the checks
        AI-->>API: { text, sources, aiGenerated: true }
        API-->>Client: 200 summary
        Client-->>Parent: Summary labelled "AI-generated" with links to sources
    end
```

---

## 6. User Interface

The screens below are taken from v0.2 on the synthetic demo data, for the week of 16–22 November 2026. The parent and specialist see the child's page with one tab per module; the child sees only their own tasks and schedule.

| Screen | Image | Module |
|---|---|---|
| Login | [ui-login.png](img/ui-login.png) | M1 |
| Parent – children list | [ui-parent-children.png](img/ui-parent-children.png) | M1, M2 |
| Parent – child overview with module tabs | [ui-parent-overview.png](img/ui-parent-overview.png) | M2 |
| Parent – linked specialists | [ui-parent-specialists.png](img/ui-parent-specialists.png) | M2 |
| Weekly schedule | [ui-schedule.png](img/ui-schedule.png) | M3 |
| Specialist – assign and track tasks | [ui-specialist-tasks.png](img/ui-specialist-tasks.png) | M4 |
| Child – my tasks | [ui-child-tasks.png](img/ui-child-tasks.png) | M4 |
| Specialist – entries (new entry, edit own) | [ui-specialist-entries.png](img/ui-specialist-entries.png) | M5 |
| Documents | [ui-documents.png](img/ui-documents.png) | M6 |
| Weekly statistics | [ui-stats.png](img/ui-stats.png) | M7 |
| Weekly AI summary with sources | [ui-summary.png](img/ui-summary.png) | M8 |

**Login (M1).** One screen for every role; the role comes from the account.

![Login screen](img/ui-login.png)

**Linked specialists (M2).** The parent links a specialist by email and removes a link after confirming.

![Linked specialists screen](img/ui-parent-specialists.png)

**Weekly schedule (M3).** Monday to Sunday, with previous and next week buttons and a form to add an event.

![Weekly schedule screen](img/ui-schedule.png)

**Tasks (M4).** A linked specialist assigns a task with an area and due date and sees its status; the child marks it done on "Görevlerim".

![Assigned tasks screen](img/ui-specialist-tasks.png)

![Child's tasks screen](img/ui-child-tasks.png)

**Specialist entries (M5).** Dated notes from all linked specialists; only the author can edit an entry, and edited entries are marked "Düzenlendi".

![Specialist entries screen](img/ui-specialist-entries.png)

**Documents (M6).** Upload a PDF, PNG or JPEG of up to 10 MB, then view or download it.

![Documents screen](img/ui-documents.png)

**Weekly statistics (M7).** Total completion rate and the rate for each development area.

![Weekly statistics screen](img/ui-stats.png)

**Weekly AI summary (M8).** The "AI-generated" label, the note that the summary is only a suggestion, and the source records with links.

![Weekly AI summary screen](img/ui-summary.png)

---

## 7. Change Log

| Date | Change | By |
|---|---|---|
| 2026-11-08 | First version | Yiğit Ahmet Hosta |
| 2026-12-06 | Final version for v0.2. Describes the implemented code instead of the plan: backend layers (auth folder, routes that keep their own SQL, services only for linking, documents and statistics), frontend structure, module components, access table with the error codes in use, document and statistics design, `created_at` columns and constraints in the data model, the "who" column in the API table, the retry on Gemini `503` and `429`, the `gemini-3.5-flash-lite` default model, and screenshots of every screen. | Yiğit Ahmet Hosta |
| 2026-12-19 | SCRUM-60: `summary_feedback` table, feedback endpoint and access row for the helpful / incorrect rating of AI summaries. | Yiğit Ahmet Hosta |
