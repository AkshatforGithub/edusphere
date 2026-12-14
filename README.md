# EduSphere

**Live:** https://edusphere-two-alpha.vercel.app

A learning platform where authors build courses (topics → lessons, quizzes, assignments), learners enroll and work through them in order, assessors grade submissions with rubrics, and certificates are issued by the server once every requirement is met.

Built with Next.js (App Router, TypeScript, Tailwind), PostgreSQL on Neon through `pg`, and zod for input validation.

## Features

- **Course hierarchy**: courses, topics, lessons (text plus a mock streaming video), quizzes and assignments, with drafts, publishing and a change history.
- **Enrollment**: free courses in one click; paid courses through a sandbox checkout with idempotency keys, so a retry never charges twice. Course prerequisites are checked on enroll.
- **Sequential unlocks**: lessons open one at a time. A topic's quiz opens after its lessons, and later topics stay locked until that quiz is passed. Locked lessons are refused by the API, not just hidden.
- **Quizzes**: limited attempts per learner (enforced in a transaction), deadlines, and server-side grading. The answer key never reaches the browser. Fixing an answer key re-scores every graded attempt and notifies learners whose score changed.
- **Assignments**: written submissions with an optional link. Assessors (or the course's instructor) score each rubric criterion and leave feedback. Failed work can be resubmitted, and re-grades are kept in the audit log.
- **Certificates**: issued automatically when the last requirement is met. Each one gets a code that anyone can check on a public page, and admins can revoke them.
- **Notifications** for grades, re-grades, certificates, enrollments and new submissions.
- **Analytics**: completion rate, average progress and scores per course, with at-risk learners and the reason they were flagged (no activity for 7+ days, under 30% after 14 days, 2+ failed attempts, or a deadline within 3 days while under 50%).
- **Study assistant**: answers questions from the lessons a learner has unlocked, lists the source lessons, and accepts 👍/👎 feedback with an optional correction. It uses a model through the AI Gateway when `AI_GATEWAY_API_KEY` is set; otherwise it answers from the matching lesson text.

## Demo accounts

There is no password login. Pick an account on the start page; the choice is kept in `localStorage` and sent as the `x-demo-user` header.

| Account | Role | Starts on |
|---|---|---|
| Alex Rivera, Sam Lee, Jo Bennett, Lin Park | Learner | Dashboard |
| Omar Haddad | Course author | Studio |
| Maya Chen | Instructor | Studio |
| Grace Kim | Assessor | Grading queue |
| Dana Admin | Administrator | Analytics |

The seed data includes the following:
- Alex is midway through *Intro to Data Science* and already holds a certificate for *Web Accessibility Basics*.
- Sam has a report waiting to be graded.
- Jo and Lin show up as at-risk.

Sandbox cards: any 12–19 digit number works, and numbers ending in `0002` are declined.

## Run locally

```bash
npm install
cp .env.example .env.local     # set DATABASE_URL to a Postgres connection string
npm run db:setup               # creates the tables and loads the demo data (also resets it)
npm run dev                    # http://localhost:3000
```

Optional settings in `.env.local`:

- `AI_GATEWAY_API_KEY` and `AI_MODEL`: model answers for the study assistant
- `AI_ENABLED=false`: turns the assistant off (everything else keeps working)

## Tests

```bash
npm test
```

The suite runs against the database in `DATABASE_URL` and resets it before each file. It covers:
- the unlock rules, grading and the at-risk rules
- course building and permissions
- enrollment, payments and idempotent retries
- attempt limits under parallel requests, deadlines, and answer-key re-evaluation
- assignment grading and certificate issuing
- assistant retrieval limits
- a tamper suite that calls the route handlers with forged requests: locked lessons, extra attempts, a forged score, learner grading, early certificate claims

## API

Every request except certificate verification needs an `x-demo-user` header. Errors come back as `{ "error": { "code", "message" } }`.

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/courses?q=&category=&mine=1` | all | Catalog (drafts only for their owner) |
| POST | `/api/courses` | author, instructor | Create a draft course |
| GET / PATCH | `/api/courses/:id` | owner, admin for PATCH | Outline / edit or publish |
| POST | `/api/courses/:id/topics` | owner | Add a topic |
| POST | `/api/topics/:id/lessons` · `/assessments` · `/assignments` | owner | Add content |
| GET | `/api/courses/:id/history` | owner | Change history |
| POST | `/api/courses/:id/enroll` | learner | Enroll (`card` and `idempotency_key` for paid courses) |
| GET | `/api/enrollments` | learner | My courses with progress |
| GET | `/api/courses/:id/progress` | all | Outline with my status on every item |
| GET | `/api/lessons/:id` | enrolled learner | Lesson content (403 when locked) |
| POST | `/api/lessons/:id/complete` | learner | Mark a lesson done |
| GET | `/api/assessments/:id` | enrolled learner | Quiz without answers, attempts used |
| POST | `/api/assessments/:id/attempts` | learner | Start or resume an attempt |
| POST | `/api/attempts/:id/submit` | attempt owner | `{ answers: number[] }` → graded result |
| PATCH | `/api/questions/:id` | owner | Fix an answer key and re-grade |
| GET | `/api/assignments/:id` | enrolled learner, graders | Assignment, rubric, my submission |
| POST | `/api/assignments/:id/submit` | learner | Submit or resubmit |
| GET | `/api/grading?status=submitted\|graded` | assessor, instructor, admin | Grading queue |
| POST | `/api/submissions/:id/grade` | assessor, instructor, admin | `{ scores: number[], feedback }` |
| POST | `/api/courses/:id/certificate` | learner | Claim (only when eligible) |
| GET | `/api/certificates` | learner | My certificates |
| GET / DELETE | `/api/certificates/:code` | public / admin | Verify / revoke |
| GET | `/api/notifications` · POST `/api/notifications/read` | all | Notifications |
| GET | `/api/analytics` · `/api/courses/:id/analytics` | owner, admin | Course and platform analytics |
| POST | `/api/assistant` · `/api/assistant/feedback` | all | Ask / rate an answer |
