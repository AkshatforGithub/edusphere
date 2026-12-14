// Capstone: a learner must not unlock restricted lessons, exceed attempt limits, alter grades,
// or issue a certificate by manipulating browser state or API requests.
import { beforeAll, describe, expect, it } from "vitest";
import { hasDb, resetDb } from "./helpers";

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

function call(handler: unknown, opts: { user?: string; body?: unknown; params?: Record<string, string>; method?: string; url?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.user) headers["x-demo-user"] = opts.user;
  const req = new Request(opts.url ?? "http://test.local/api", {
    method: opts.method ?? "POST",
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  return (handler as Handler)(req, { params: Promise.resolve(opts.params ?? {}) });
}

async function json(res: Response) {
  return { status: res.status, body: await res.json() };
}

describe.skipIf(!hasDb)("tampering attempts are rejected by the server", async () => {
  const lessonComplete = await import("@/app/api/lessons/[id]/complete/route");
  const lesson = await import("@/app/api/lessons/[id]/route");
  const startAttempt = await import("@/app/api/assessments/[id]/attempts/route");
  const submitAttempt = await import("@/app/api/attempts/[id]/submit/route");
  const grade = await import("@/app/api/submissions/[id]/grade/route");
  const question = await import("@/app/api/questions/[id]/route");
  const claim = await import("@/app/api/courses/[id]/certificate/route");
  const cert = await import("@/app/api/certificates/[code]/route");
  const course = await import("@/app/api/courses/[id]/route");
  const { query } = await import("@/lib/db");
  beforeAll(resetDb);

  it("no user or an unknown user gets 401", async () => {
    expect((await json(await call(lessonComplete.POST, { params: { id: "6" } }))).status).toBe(401);
    expect((await json(await call(lessonComplete.POST, { user: "hacker", params: { id: "6" } }))).status).toBe(401);
  });

  it("cannot open or complete a locked lesson by calling the API directly", async () => {
    // jo has only finished lesson 1
    const read = await json(await call(lesson.GET, { user: "jo", params: { id: "6" }, method: "GET" }));
    expect(read).toMatchObject({ status: 403, body: { error: { code: "LESSON_LOCKED" } } });
    const done = await json(await call(lessonComplete.POST, { user: "jo", params: { id: "6" } }));
    expect(done.status).toBe(403);
    expect(await query("SELECT 1 FROM lesson_progress WHERE user_id = 'jo' AND lesson_id = 6")).toHaveLength(0);
  });

  it("cannot start a quiz before its lessons are done", async () => {
    const r = await json(await call(startAttempt.POST, { user: "jo", params: { id: "1" } }));
    expect(r.body.error.code).toBe("ASSESSMENT_LOCKED");
  });

  it("ignores a forged score in the submit body and grades on the server", async () => {
    const start = await json(await call(startAttempt.POST, { user: "lin", params: { id: "1" } }));
    expect(start.status).toBe(200);
    const sub = await json(
      await call(submitAttempt.POST, {
        user: "lin",
        params: { id: String(start.body.attempt_id) },
        body: { answers: [0, 0, 1, 0], score: 4, percent: 100, passed: true },
      }),
    );
    expect(sub.body).toMatchObject({ percent: 0, passed: false });
  });

  it("cannot exceed the attempt limit", async () => {
    // lin has now used all 3 attempts
    const r = await json(await call(startAttempt.POST, { user: "lin", params: { id: "1" } }));
    expect(r).toMatchObject({ status: 409, body: { error: { code: "ATTEMPT_LIMIT" } } });
  });

  it("cannot resubmit a graded attempt to improve the score", async () => {
    const [att] = await query<{ id: number }>("SELECT id FROM attempts WHERE user_id = 'lin' ORDER BY id DESC LIMIT 1");
    const r = await json(await call(submitAttempt.POST, { user: "lin", params: { id: String(att.id) }, body: { answers: [1, 1, 0, 1] } }));
    expect(r.body.error.code).toBe("ALREADY_SUBMITTED");
  });

  it("cannot grade submissions or change answer keys as a learner", async () => {
    const g = await json(await call(grade.POST, { user: "sam", params: { id: "1" }, body: { scores: [5, 5, 5, 5], feedback: "perfect" } }));
    expect(g.status).toBe(403);
    const q = await json(await call(question.PATCH, { user: "lin", params: { id: "1" }, body: { correct_index: 0 } }));
    expect(q.status).toBe(403);
    const [s] = await query<{ status: string }>("SELECT status FROM submissions WHERE id = 1");
    expect(s.status).toBe("submitted");
  });

  it("cannot publish or edit a course as a learner", async () => {
    const r = await json(await call(course.PATCH, { user: "alex", params: { id: "5" }, body: { published: true }, method: "PATCH" }));
    expect(r.status).toBe(403);
  });

  it("cannot claim a certificate early or revoke someone else's", async () => {
    const c = await json(await call(claim.POST, { user: "lin", params: { id: "1" } }));
    expect(c).toMatchObject({ status: 403, body: { error: { code: "NOT_ELIGIBLE" } } });
    const d = await json(await call(cert.DELETE, { user: "alex", params: { code: "ES-4F2A9C" }, method: "DELETE", url: "http://test.local/api" }));
    expect(d.status).toBe(403);
    expect(await query("SELECT 1 FROM certificates WHERE user_id = 'lin'")).toHaveLength(0);
  });

  it("errors never leak stack traces or SQL", async () => {
    const r = await json(await call(lessonComplete.POST, { user: "alex", params: { id: "abc" } }));
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).not.toMatch(/at |SELECT|stack/i);
  });
});
