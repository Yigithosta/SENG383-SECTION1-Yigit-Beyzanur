# Project Management Plan (PMP)

> The purpose of this PMP is to practice planning and tracking work in Jira. Keep it short: most of the content is a summary of what you set up in Jira.
> Keep this file at `docs/PMP.md`. Each section is one Jira epic (PMP-1 … PMP-6); mark the epic Done when the section is complete.
> Save screenshots in `docs/img/`.

| Section | Content | Required by |
|---|---|---|
| PMP-1 | Project, Jira setup, team and roles | Week 6 |
| PMP-2 | Work packages (epics) and sprint plan | Week 6 |
| PMP-3 | Progress review: mid-term (v0.1) | Mid-term evaluation (Week 8 / 9) |
| PMP-4 | Progress review: end of Sprint 2 (v0.1) | Week 8 |
| PMP-5 | Progress review: v0.2 | Week 10 |
| PMP-6 | Retrospective | Week 11 |

---

## PMP-1. Project and Team

### Project and Jira Setup

**Project in one sentence:** A web-based decision support platform where parents and specialists share one schedule, task list and observation record, with an AI component that summarizes the records for each role but never makes decisions.
**Jira project key:** SCRUM
**Jira board link:** https://seng383-section1-g4.atlassian.net/jira/software/projects/SCRUM/boards/1

### Team and Roles

| Name | Jira / GitHub username | Role |
|---|---|---|
| Yiğit Ahmet Hosta | Yiğit Ahmet Hosta / Yigithosta | Full-stack developer and Jira/GitHub admin. Owns M1, M2, M5, M8, the design document and CI. PMP-1, PMP-3, PMP-5. |
| Beyza Nur Güngör | Beyza Nur Güngör / beyza21b | Full-stack developer. Owns M3, M4, M6, M7, the SRS and the end-to-end tests. PMP-2, PMP-4, PMP-6. |

Both members review and approve each other's pull requests; `main` requires one approval before merging.

---

## PMP-2. Plan

### Work Packages (Epics)

| Epic | Owner | Number of tasks | Planned sprint(s) |
|---|---|---|---|
| M1 | Yiğit Ahmet Hosta | 11 | Sprint 1–4 |
| M2 | Yiğit Ahmet Hosta | 2 | Sprint 2 |
| M3 | Beyza Nur Güngör | 2 | Sprint 2 |
| M4 | Beyza Nur Güngör | 3 | Sprint 2 |
| M5 | Yiğit Ahmet Hosta | 2 | Sprint 3 |
| M6 | Beyza Nur Güngör | 2 | Sprint 3 |
| M7 | Beyza Nur Güngör | 2 | Sprint 3 |
| M8 | Yiğit Ahmet Hosta | 5 | Sprint 3–4 |

Task counts are taken from Jira on 6 December 2026 and include the Sprint 4 tasks. M1 tasks are shared: setup, README and the end-to-end tests are owned by Beyza Nur Güngör.

### Sprint Plan

| Sprint | Weeks | Sprint goal | Ends with |
|---|---|---|---|
| Sprint 1 | Weeks 5–6 (26 Oct – 8 Nov) | Jira and GitHub setup, SRS and design document first version, PMP-1 and PMP-2 | Walking skeleton (v0.0), Week 6 |
| Sprint 2 | Weeks 7–8 (9 – 22 Nov) | M1–M4, first end-to-end test in CI, live demo, PMP-3 and PMP-4 | Release v0.1, mid-term |
| Sprint 3 | Weeks 9–10 (23 Nov – 6 Dec) | M5–M8, end-to-end tests for 3 critical flows, final SRS and design, PMP-5 | Release v0.2, Week 10 |
| Sprint 4 | Weeks 11–12 (7 – 20 Dec) | End-to-end test for each module, final report, PMP-6, presentation | Release v1.0, final |

---

## PMP-3. Progress Review: Mid-term (v0.1)

Status on 13 November 2026, the end of week 7 and the middle of Sprint 2. Release v0.1 (M1–M4) is shown live in class on Monday 16 November.

**Jira board screenshot:** Sprint 2 board on 13 November.

![Jira board, Sprint 2, 13 November 2026](img/pmp3-jira-board.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M1 – Login and roles | Walking skeleton (v0.0), seed data, JWT login API, login screen with role-based routing, CI with tests and build, README, first end-to-end test | In progress. Walking skeleton, seed and `v0.0` done. JWT login API (PR #9), CI (PR #12) and login screen (PR #13) in review. README update and Playwright test not started. |
| M2 – Linking specialists | Link API with access control, linked specialists screen | In progress. Both in review: API (PR #10) and screen (PR #14). |
| M3 – Weekly schedule | Events table and API, weekly schedule screen | Not started |
| M4 – Tasks | Tasks table and API, task assignment screen, child's "My tasks" screen | Not started |
| M5 – M8 | Planned for Sprint 3 | Not started, as planned |
| SRS | First version (week 6) | First version done. Template fixes moved to Sprint 3. |
| DESIGN | First version (week 6) | First version done. Final version due in week 10. |
| PMP-1, PMP-2 | Project, team, work packages and sprint plan | Done |
| PMP-3 | This section | In progress until this pull request is merged |

**Sprint 2 in numbers:** 16 tasks: 6 in review (including this PMP-3), 1 in progress (SCRUM-25, the parent of the JWT task) and 9 not started. Sprint 1 closed with 8 tasks done and 8 pull requests merged.

**Changes to the plan (if any):**
- **Demo date.** The live demo is on Monday 16 November, in the first class of week 8, not at the end of Sprint 2 (22 November). The due date of every v0.1 task is now 15 November.
- **New tasks.** Sprint 2 got five new tasks:
  - SCRUM-42: M1 login screen.
  - SCRUM-43: M2 link API and access control.
  - SCRUM-44: M2 linked specialists screen.
  - SCRUM-45: PMP-3.
  - SCRUM-46: the v0.1 release tag and demo rehearsal.

  M1 now has 8 tasks instead of 7.
- **Moved.** SCRUM-40 (SRS template fixes) moved to Sprint 3. It does not block the demo.
- **Dependencies in Jira.** "Blocks" links show the order of the work. For example, the M3 and M4 APIs wait for the JWT login API and access control, and the M3 and M4 screens wait for the login screen.
- **Review column in use.** A task moves to "In Review" when its pull request is open. GitHub for Jira shows each task's branch, commits, pull request and CI build. Pull requests that depend on each other are stacked (#9 → #10 → #13 → #14), so work did not wait for each review.

**Risk:** M3 and M4 have not started two days before the demo. Their APIs need the JWT login API and access control, so reviewing PR #9 and PR #10 is the first step for both members.

---


## PMP-4. Progress Review: Week 8 (v0.1)
**Review date:** 21 November 2026

**Sprint:** Sprint 2, Weeks 7–8 (9–22 November 2026)

**Release:** v0.1 (M1–M4)
### 1. Release Progress and Acceptance Criteria

The v0.1 mid-term release was integrated into the main branch and tagged as `v0.1` at commit `59243b7`.

| Epic | Planned deliverables | Acceptance criteria status |
|---|---|---|
| M1 – Login and roles | JWT authentication, demo accounts, role-based routing, CI, README and E2E tests | Implemented and merged. Login and role-routing scenarios passed local E2E tests. |
| M2 – Linking specialists | Specialist linking API, access control, SpecialistsPage, confirmation before unlinking | Implemented and merged. Specialist UI tests passed. |
| M3 – Weekly schedule | Events API, weekly schedule UI, role-based access | Implemented and merged. Events API and schedule UI tests passed. |
| M4 – Tasks | Tasks API, assignment UI, child's My Tasks page | Implemented and merged. Task management tests passed. |

All four planned modules were included in the v0.1 codebase.

### 2. Testing and Continuous Integration

Testing was performed throughout Sprint 2 using Jest, Supertest, Vitest and Playwright.

| Test area | Last locally verified result | Purpose |
|---|---|---|
| Backend | 102 tests passed across 7 suites | Authentication, access control, specialists, events, tasks, seed and health |
| Frontend | 39 tests passed across 6 files | Login, role-based navigation, specialists, schedule and tasks |
| Playwright E2E | 3 tests passed | Parent login, invalid credentials and child navigation |

The Playwright tests use Chromium and start the application with an isolated temporary SQLite database.

GitHub Actions was configured to run automated tests and the frontend build for pull requests targeting `main`.

**CI status at release:** To be verified against the GitHub Actions run for commit `59243b7`.

### 3. Sprint 2 Planned and Completed Work

Sprint 2 focused on completing M1–M4, integrating the first Playwright E2E tests into CI, preparing the v0.1 demo, and updating project documentation.

| Work package | Jira tickets | Result |
|---|---|---|
| M1 – Login and infrastructure | SCRUM-32, SCRUM-38, SCRUM-42 | Implemented and merged |
| M2 – Specialist linking | SCRUM-43, SCRUM-44 | Implemented and merged |
| M3 – Weekly schedule | SCRUM-33, SCRUM-34 | Implemented and merged |
| M4 – Task management | SCRUM-35, SCRUM-36, SCRUM-37 | Implemented and merged |
| Documentation | SCRUM-39, SCRUM-45 | README updated; PMP-3 completed |
| Release preparation | SCRUM-46 | Demo script and v0.1 release prepared |
| Week 8 review | SCRUM-41 | In progress at the time of this review |

SCRUM-40 (SRS template fixes) was moved to Sprint 3, as documented in PMP-3.


**Sprint 2 progress as of 21 November 2026:** The Jira board contains 15 tickets. Of these, 14 are Done, none are In Progress or In Review, and one remains To Do (SCRUM-41, PMP-4). This represents a completion rate of 93.3%.

All M1–M4 development tasks are marked Done. The remaining Sprint 2 activity is completing and submitting this Week 8 progress review.


### 4. Live Demo and Instructor Feedback

The v0.1 live demonstration was conducted in class on Monday, 16 November 2026.

The application was demonstrated successfully, and no technical errors were reported during the presentation.

The instructor gave positive feedback and liked the demonstrated application.

Additional refinements were planned for completion by 22 November 2026, before the end of Sprint 2.

### 5. Delays, Risks and Mitigation

| Risk or issue | Impact | Mitigation |
|---|---|---|
| Dependencies between backend and frontend tickets | Features required coordinated integration | Used dependent pull requests, reviews and automated tests |
| Early demo deadline | v0.1 features needed to be integrated before Sprint 2 ended | Prioritized M1–M4 and prepared a dedicated demo script |
| UI and integration changes | Potential regressions after merging multiple branches | Used frontend tests, backend tests, Playwright and build validation |
| Demo data consistency | Rehearsals could modify demo records | Used synthetic seed data and documented database reset steps |
| Remaining refinements | Additional work before the end of Week 8 | Planned revisions by 22 November and deferred non-critical changes |

### 6. Actions for Sprint 3 (v0.2)

Sprint 3 runs from 23 November to 6 December 2026, according to PMP-2.

The team will:

- Begin the planned M5–M8 work packages.
- Expand E2E coverage to three critical user flows.
- Complete the final SRS and design documentation.
- Address SCRUM-40 and remaining documentation improvements.
- Maintain CI checks and code review for every pull request.
- Track dependencies and progress in Jira.

These activities remain aligned with the Sprint 3 scope defined in PMP-2.

### 7. Jira Board Evidence

**Jira board screenshot:** Sprint 2 status at the end of Week 8.

![Jira Sprint 2 board – Week 8](img/pmp4-jira-board.png)
The screenshot will be stored in `docs/img/` and used to verify the final Sprint 2 ticket statuses and completion totals.

---


## PMP-5. Progress Review: Week 10 (v0.2)

**Review date:** 6 December 2026, the last day of Sprint 3

**Sprint:** Sprint 3, Weeks 9–10 (23 November – 6 December 2026)

**Release:** v0.2 (M1–M8)

**Jira board screenshot:** Sprint 3 board on 6 December, before the last pull requests were merged. Section 3 gives the final state.

![Jira board, Sprint 3, 6 December 2026](img/pmp5-jira-board.png)

### 1. Release Progress

All eight modules are merged into `main`. M1–M4 came with v0.1; M5–M8 were built in Sprint 3 and merged on 6 December, together with the end-to-end tests for the 3 critical flows and the final SRS and design document.

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M1 – Login and roles | Login, roles and role-based routing (v0.1); end-to-end tests for the 3 critical flows | Done. Module done in v0.1; end-to-end tests for the 3 critical flows merged (SCRUM-57, PR #37). |
| M2 – Linking specialists | Done in v0.1 | Done |
| M3 – Weekly schedule | Done in v0.1 | Done |
| M4 – Tasks | Done in v0.1 | Done |
| M5 – Specialist entries | `entries` table and API (SCRUM-47, PR #25), entries screen (SCRUM-48, PR #26) | Done. Linked specialists write dated notes of up to 2000 characters and edit only their own; edited notes are marked "Düzenlendi"; the parent reads all notes. |
| M6 – Documents | `documents` table and API (SCRUM-53, PR #29), documents screen (SCRUM-54, PR #30) | Done. PDF, PNG and JPEG up to 10 MB; upload, list, view and download for the parent and linked specialists. |
| M7 – Weekly statistics | Statistics API (SCRUM-55, PR #31), statistics screen (SCRUM-56, PR #32) | Done. Completion rate for the week and for each of the five development areas. |
| M8 – Role-based AI summary | Gemini key and plan (SCRUM-23), summary API with mock and Gemini providers (SCRUM-49, PR #27), summary screen (SCRUM-50, PR #28) | Done. Separate parent and specialist prompts, "AI-generated" label, source links, safety check against diagnosis and treatment wording. The Gemini model fix (SCRUM-59, PR #33) is merged. Open at v0.2: "helpful / incorrect" feedback on the parent's summary (assignment Appendix A.2), added in Sprint 4 (SCRUM-60). |
| SRS | Template fixes (SCRUM-40), final version (SCRUM-58) | Done. Template fixes (PR #34) and final version (PR #38) merged. |
| DESIGN | Final version (SCRUM-51) | Done (PR #35). Describes the code on `main` and has screenshots of all 11 screens. |
| PMP-5 | This section (SCRUM-52) | Done (PR #36); updated with the final state of Sprint 3 in SCRUM-61 |

The `v0.2` tag was set on `main` (commit `a830465`) on 6 December, after all week-10 pull requests were merged.

### 2. Testing and Continuous Integration

| Test area | Result on `main` (tag `v0.2`, commit `a830465`) | Change since v0.1 |
|---|---|---|
| Backend (Jest, Supertest) | 271 tests passed in 12 suites; branch coverage 85.87% | +169 tests, +5 suites (entries, summaries, AI providers, documents, statistics) |
| Frontend (Vitest, Testing Library) | 107 tests passed in 11 files | +68 tests, +5 files |
| Playwright end-to-end | 6 tests passed | +3: the 3 critical flows (linking a specialist, completing a task, weekly statistics and AI summary) |

GitHub Actions ran all three jobs (backend tests, frontend tests and build, Playwright) on every pull request in Sprint 3, and on `main` after each merge; the run for `a830465` passed. Tests and CI use `AI_MODE=mock`, so they never call Gemini and need no API key (NFR-04). The real Gemini provider was checked by hand with a key that is kept only in `backend/.env`.

### 3. Sprint 3 Planned and Completed Work

| Work package | Jira tickets | Result |
|---|---|---|
| M5 – Specialist entries | SCRUM-47, SCRUM-48 | Done, merged |
| M6 – Documents | SCRUM-53, SCRUM-54 | Done, merged |
| M7 – Weekly statistics | SCRUM-55, SCRUM-56 | Done, merged |
| M8 – AI summary | SCRUM-23, SCRUM-49, SCRUM-50 | Done, merged |
| M8 – Gemini model fix | SCRUM-59 | Done, merged (PR #33) |
| End-to-end tests for 3 critical flows | SCRUM-57 | Done, merged (PR #37) |
| SRS | SCRUM-40, SCRUM-58 | Done, merged (PR #34, PR #38) |
| Design document | SCRUM-51 | Done, merged (PR #35) |
| PMP-5 | SCRUM-52 | Done, merged (PR #36) |

**Sprint 3 result:** at the time of the board screenshot, 9 of the 15 tasks were Done (60%). By the end of 6 December all 15 tasks were merged and Done (100%), and Sprint 3 was closed with nothing carried over. The M2–M7, SRS and DESIGN epics are closed. M1 and M8 stay open for their Sprint 4 tasks (SCRUM-62 and SCRUM-63; SCRUM-60), and PMP-5 closes when this update (SCRUM-61) is merged.

There was no class demo in Sprint 3. The next presentation is the final presentation in week 13.

### 4. Changes to the Plan

- **New task.** SCRUM-59 was added on 6 December. The default Gemini model (`gemini-3.8-flash`) answered "high demand" errors or timed out, so the summary failed with the real service. The fix switches to `gemini-3.5-flash-lite`, which answered in 2–4 seconds, and sends a request once more after a `503` or `429`.
- **Carried over from Sprint 1.** SCRUM-23 (Gemini key and AI plan) was planned in Sprint 1 and finished in Sprint 3, where the AI module was built.
- **Late merge.** The M5 and M8 pull requests (#25–#28) were ready on 28 November but were reviewed and merged only on 6 December, together with M6 and M7. The four modules changed the same files (`app.js`, `schema.sql`, `App.jsx`, `ChildLayout.jsx`, `styles.css`), so each later pull request had to be updated from `main` before it could be merged.
- **Nothing carried over.** SCRUM-57 and SCRUM-58 were merged on 6 December, so Sprint 3 closed with all its tasks Done.
- **New scope item.** The final SRS (SCRUM-58) found that Appendix A.2 of the assignment requires "helpful / incorrect" feedback on the parent's AI summary. It is not built yet; SCRUM-60 adds it in Sprint 4.

### 5. Delays, Risks and Mitigation

| Risk or issue | Impact | Mitigation |
|---|---|---|
| Not every module has an end-to-end test yet (week 12 requirement) | The six tests cover login and the 3 critical flows; M5 and M6 have no end-to-end test of their own, and M3 is reached only through a summary source link | SCRUM-62 early in Sprint 4, so problems can still be fixed before `v1.0` |
| Pull requests waited about a week for review | All of M5–M8 merged on the last day, with merge conflicts | Review within two days; update a branch from `main` before opening its pull request |
| Parallel work on the same files | Conflicts in routing and styles between M5–M8 | Add new routes and tabs at the end of the lists; stack dependent branches as in Sprint 2 |
| Gemini service overloaded or rate-limited | The AI summary fails during a demo | Flash-Lite model with one retry (SCRUM-59); `AI_MODE=mock` as a fallback for the presentation |
| Documents not matching the code | The SRS and design describe a planned system | The design document was rewritten from the code, and the final SRS (SCRUM-58) was checked against it; README, PMP and the demo script were brought up to date in SCRUM-61 |

### 6. Actions for Sprint 4 (v1.0)

Sprint 4 runs from 7 to 20 December 2026, according to PMP-2. It was started in Jira on 6 December with these tasks:

| Task | Jira | Owner |
|---|---|---|
| One end-to-end test for each module (M1–M8) in CI | SCRUM-62 | Beyza Nur Güngör |
| "Helpful / incorrect" feedback on the parent's AI summary | SCRUM-60 | Yiğit Ahmet Hosta |
| PMP-6 (retrospective), week 11 | SCRUM-64 | Beyza Nur Güngör |
| Documentation update after v0.2 | SCRUM-61 | Yiğit Ahmet Hosta |
| Branch coverage of at least 60% and the `v1.0` tag | SCRUM-63 | Yiğit Ahmet Hosta |
| Final report, including how AI tools were used | SCRUM-65 | To be agreed |
| Final presentation, live demo and demo video | SCRUM-66 | To be agreed |

Reviews are kept within two days, and any problem found in testing is fixed before `v1.0`.

---

## PMP-6. Retrospective

Written at the end of Sprint 4 (19 December 2026), looking back at the four sprints from 26 October to 20 December.

- **What worked well in using Jira:**
  - **One epic per module and per document.** M1–M8, SRS, DESIGN and PMP-1 … PMP-6 were each an epic with an owner, so it was always clear who was responsible for what, and the epic list doubled as the progress table in PMP-3 to PMP-5.
  - **Jira keys in branch names, commit messages and pull request titles** (`SCRUM-47-entries-api`, `SCRUM-47 Add …`). With GitHub for Jira, every task showed its branch, commits, pull request and CI build, so the board and the code never told different stories. A task was Done only when its pull request was merged into `main`.
  - **The "In Review" column.** A task moved there when its pull request was opened. In Sprint 2 it made the review queue visible (6 of 16 tasks in review in PMP-3), and it showed us that reviews, not coding, were our bottleneck.
  - **"Blocks" links between tasks.** They showed the order of the work (the M3 and M4 APIs waited for the login API and access control). Together with stacked pull requests (#9 → #10 → #13 → #14) this let the second member start before the first review was finished.
  - **Two-week sprints that end with a release.** v0.0, v0.1 and v0.2 were each tagged at the end of their sprint, and moving or adding tasks during a sprint (SCRUM-40 moved, SCRUM-59 and SCRUM-67 added) was recorded in Jira and explained in the next PMP section instead of being lost.

- **What we would do differently:**
  - **Review within two days.** The M5–M8 pull requests (#25–#28) were ready on 28 November but merged only on 6 December, all on the last day of Sprint 3. The four modules changed the same files, so every later pull request had to be updated from `main` first. A review limit written into the working rules from the first sprint would have avoided this.
  - **Start each sprint's tasks in its first week.** In Sprint 4, most tasks had not been started by the second weekend, so the end-to-end tests, the AI feedback feature and the `v1.0` tag all landed in the last two days. We would split each sprint into a first-week goal and check it on the board halfway through.
  - **Give every task an owner when it is created.** The final report (SCRUM-65) and the presentation (SCRUM-66) stayed unassigned for two weeks. An unassigned task on the board is easy to overlook; we would assign it in sprint planning, even if the owner changes later.
  - **Check the assignment against the SRS earlier.** The "helpful / incorrect" feedback in Appendix A.2 was found only in the final SRS (week 10) and built in Sprint 4 (SCRUM-60). A requirement checklist made in Sprint 1 would have put it in the M8 plan from the start.
  - **Keep course deadlines on the Jira tasks.** PMP-6 was due in week 11 but was written late, in week 12. Setting each course deadline as the due date of its Jira task would make an overdue deliverable stand out on the board.
  - **Plan an end-to-end test with every module.** Only login and the 3 critical flows had end-to-end tests at v0.2; M3, M5 and M6 got theirs in Sprint 4 (SCRUM-62). Adding the module's test to its own task would have spread this work over the term.
