
# SENG383-SECTION1-G4

**AI-Assisted Child Development Platform**

SENG 383 – Software Project III Term Project (Fall 2026)

A web-based decision support platform where parents and specialists share schedules, tasks, and observation records. AI-generated summaries support decision-making but do not provide diagnoses or treatment recommendations.

## Tech Stack

- Frontend: React, Vite
- Backend: Node.js, Express
- Database: SQLite
- Testing: Jest, Supertest, Vitest, Playwright
- CI: GitHub Actions

## Prerequisites

Install the following software:

- Node.js 22.9.0 or later
- npm
- Git

Verify the installation:

```bash
node --version
npm --version
git --version
```

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/Yigithosta/SENG383-SECTION1-Yigit-Beyzanur.git
cd SENG383-SECTION1-Yigit-Beyzanur
```

### 2. Install Backend Dependencies

```bash
cd backend
npm install
```

### 3. Configure Environment Variables

The backend can start without a `.env` file. To customize its configuration, copy the example file.

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**

```bash
cp .env.example .env
```

Available environment variables:

| Variable | Description | Default |
|---|---|---|
| `PORT` | Backend HTTP server port | `3001` |
| `DB_FILE` | SQLite database file path | `backend/data/app.sqlite` |
| `JWT_SECRET` | Secret used to sign authentication tokens | Random temporary secret |
| `AI_MODE` | AI summaries (M8): `mock` needs no key; `gemini` calls Google Gemini | `mock` |
| `GEMINI_API_KEY` | Gemini API key, needed only for `AI_MODE=gemini` | Empty |
| `GEMINI_MODEL` | Gemini model for `AI_MODE=gemini` | `gemini-3.5-flash-lite` |

If `JWT_SECRET` is not configured, the backend creates a temporary secret on startup. Login sessions will not survive a server restart.

Generate a permanent secret using:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Do not commit `.env` files or real credentials.

### 4. Seed the Demo Database

From the `backend` directory:

```bash
npm run seed
```

This creates the database schema and inserts synthetic demo accounts.

**Warning:** Seeding deletes existing demo-related records from the `child_specialists`, `children`, and `users` tables. Do not run it against a database containing information you want to preserve.

### 5. Start the Backend

From the `backend` directory:

```bash
npm run dev
```

The backend runs at:

http://localhost:3001

Check its health endpoint:

http://localhost:3001/api/health

Expected response:

```json
{
  "status": "ok",
  "database": "ok"
}
```

Keep this terminal running.

### 6. Start the Frontend

**Open a second terminal** while the backend continues running.

From the repository root:

```bash
cd frontend
npm install
npm run dev
```

Open the application:

http://localhost:5173

**Important:** The backend and frontend must run at the same time. Vite forwards frontend `/api` requests to the backend on port `3001`.

### 7. Log In

Use one of the demo accounts below.

## Demo Accounts

All demo accounts use the password `Demo1234!`.

| Role | Email | Password | Notes |
|---|---|---|---|
| Parent | `parent@demo.test` | `Demo1234!` | Parent account |
| Child | `child@demo.test` | `Demo1234!` | Child account |
| Teacher | `teacher@demo.test` | `Demo1234!` | Linked specialist |
| Psychologist | `psychologist@demo.test` | `Demo1234!` | Linked specialist |
| Doctor | `doctor@demo.test` | `Demo1234!` | Unlinked specialist (bağlı olmayan uzman) |

These accounts contain synthetic data for development and demonstration only.

## Running Tests

Both `backend` and `frontend` have `npm run lint` (ESLint with the recommended rules, and the React hooks rules in the frontend). CI runs it before the tests, and any warning fails the job.

### Backend Tests

From the repository root:

```bash
cd backend
npm install
npm test
```

Backend tests use Jest and Supertest. `npm run test:coverage` also prints line and branch coverage and writes an HTML report to `backend/coverage/`.

### Frontend Tests

From the repository root:

```bash
cd frontend
npm install
npm test
```

Frontend tests use Vitest and Testing Library. `npm run test:coverage` also prints line and branch coverage and writes an HTML report to `frontend/coverage/`.

The course requires at least 60% branch coverage. CI runs both coverage scripts on every pull request and keeps the reports as the `backend-coverage` and `frontend-coverage` artifacts.

### End-to-End Tests

From the repository root:

```bash
cd backend
npm install
cd ../frontend
npm install
cd ../e2e
npm install
npx playwright install chromium
npm run test:e2e
```

Playwright runs six tests in Chromium, one after another:

| Test file | What it checks |
|---|---|
| `login.spec.js` | Parent login, wrong password, child login and role-based navigation |
| `specialist-linking.spec.js` | Critical flow 1: the parent links and removes a specialist; access follows the link |
| `task-completion.spec.js` | Critical flow 2: the parent assigns a task and the child completes it |
| `weekly-progress.spec.js` | Critical flow 3: the parent reviews the weekly statistics and generates an AI summary |

The E2E runner automatically creates a temporary SQLite database, seeds the demo data, and starts both servers. The E2E backend does not read `backend/.env`, so the AI summary uses the mock provider and no API key is needed.

## Continuous Integration

GitHub Actions runs on every pull request and on every push to `main`, with `AI_MODE=mock`. It has three jobs:

1. Backend lint (ESLint) and tests (Jest).
2. Frontend lint (ESLint), tests (Vitest) and the production build.
3. Playwright end-to-end tests, which upload an HTML report if a test fails.

## Development Notes

- Use synthetic data only for development and testing.
- Never commit `.env` files, credentials, or private information.
- Keep changes in feature branches and submit them through pull requests.
- Follow the project's Jira task and GitHub workflow conventions.
