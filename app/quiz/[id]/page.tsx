"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Crumbs, ErrorBox, Loading, Notice, StatusPill } from "@/components/ui";
import { api, dueLabel, shortDate, useApi } from "@/lib/client";

type Question = { id: number; prompt: string; options: string[]; points: number };
type Assessment = {
  id: number;
  title: string;
  course_id: number;
  course_title: string;
  max_attempts: number;
  pass_percent: number;
  due_at: string | null;
  past_due: boolean;
  status: string;
  attempts: { id: number; attempt_no: number; status: string; percent: number | null; passed: boolean | null; submitted_at: string | null }[];
  attempts_left: number;
  questions: Question[];
};
type Result = { percent: number; passed: boolean; score: number; max_score: number; results: { question_id: number; correct: boolean }[]; certificate: { code: string } | null };

export default function QuizPage() {
  const { id } = useParams<{ id: string }>();
  const quiz = useApi<Assessment>(`/api/assessments/${id}`);
  const [attempt, setAttempt] = useState<{ id: number; no: number; questions: Question[] } | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warned, setWarned] = useState(false);

  if (quiz.loading) return <main className="page"><Loading /></main>;
  if (quiz.error || !quiz.data) return <main className="page max-w-2xl"><ErrorBox message={quiz.error ?? "Not found"} /></main>;
  const q = quiz.data;
  const passed = q.status === "done";
  const open = q.attempts.find((a) => a.status === "in_progress");

  async function start() {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const r = await api<{ attempt_id: number; attempt_no: number; questions: Question[] }>(`/api/assessments/${id}/attempts`, { method: "POST" });
      setAttempt({ id: r.attempt_id, no: r.attempt_no, questions: r.questions });
      setAnswers(r.questions.map(() => null));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!attempt) return;
    if (answers.some((a) => a === null) && !warned) {
      setWarned(true);
      setError("Some questions are unanswered. Press submit again to send anyway.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await api<Result>(`/api/attempts/${attempt.id}/submit`, { method: "POST", body: JSON.stringify({ answers }) });
      setResult(r);
      setAttempt(null);
      setWarned(false);
      quiz.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page max-w-3xl space-y-6">
      <Crumbs items={[["Dashboard", "/learn"], [q.course_title, `/courses/${q.course_id}`], [q.title]]} />
      <section className="card space-y-2">
        <div className="label">Assessment</div>
        <h1 className="text-3xl">{q.title}</h1>
        <p className="text-muted">
          Pass mark {q.pass_percent}% · {q.max_attempts} attempts · {q.attempts_left} left
          {q.due_at && <> · <span className={q.past_due ? "text-rust" : ""}>{dueLabel(q.due_at)}</span></>}
        </p>
      </section>

      {result && (
        <section className={`card ${result.passed ? "bg-sage/60 border-sage" : "bg-[#fbeee9] border-[#f0cfc5]"}`} role="status">
          <h2 className="text-2xl">{result.passed ? "Passed" : "Not passed yet"} · {result.percent}%</h2>
          <p className="text-muted mt-1">{result.score} of {result.max_score} points. Graded on the server.</p>
          {result.certificate && <p className="mt-2 font-semibold text-moss">Course complete! Certificate {result.certificate.code} issued.</p>}
          <div className="mt-3">
            <Link href={`/courses/${q.course_id}`} className="btn-light">Back to course</Link>
          </div>
        </section>
      )}

      {q.status === "locked" ? (
        <Notice kind="error">This quiz unlocks after you finish the topic&apos;s lessons.</Notice>
      ) : attempt ? (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-muted">Attempt {attempt.no} of {q.max_attempts}</p>
          {attempt.questions.map((question, i) => (
            <fieldset key={question.id} className="card space-y-3">
              <legend className="sr-only">Question {i + 1}</legend>
              <div className="font-serif text-lg text-forest-dark">{i + 1}. {question.prompt}</div>
              <div className="grid gap-2">
                {question.options.map((opt, j) => (
                  <label key={j} className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border cursor-pointer ${answers[i] === j ? "border-moss bg-sage/40" : "border-line hover:bg-paper-2"}`}>
                    <input type="radio" name={`q${question.id}`} className="accent-[#2d6a4f]" checked={answers[i] === j}
                      onChange={() => setAnswers((a) => a.map((x, k) => (k === i ? j : x)))} />
                    {opt}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {error && <Notice kind="error">{error}</Notice>}
          <button className="btn" disabled={busy}>{busy ? "Grading…" : "Submit answers"}</button>
        </form>
      ) : (
        !passed && (
          <div className="space-y-3">
            {q.attempts_left > 0 && !q.past_due ? (
              <button className="btn" onClick={start} disabled={busy}>
                {open ? "Resume attempt" : `Start attempt ${q.attempts.length + 1} of ${q.max_attempts}`}
              </button>
            ) : (
              <Notice kind="error">{q.past_due ? "The deadline has passed." : "You have used all attempts. Contact your instructor."}</Notice>
            )}
            {error && <Notice kind="error">{error}</Notice>}
          </div>
        )
      )}

      {q.attempts.length > 0 && (
        <section>
          <h3 className="text-lg mb-2">Your attempts</h3>
          <ul className="card py-1">
            {q.attempts.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2.5 border-b border-line-soft last:border-0">
                <span className="flex-1">Attempt {a.attempt_no}</span>
                <span className="text-muted text-xs">{shortDate(a.submitted_at)}</span>
                <span className="font-semibold w-12 text-right">{a.percent ?? "–"}{a.percent !== null && "%"}</span>
                {a.status === "in_progress" ? <StatusPill status="available">Open</StatusPill> : a.passed ? <StatusPill status="passed">Passed</StatusPill> : <StatusPill status="failed">Failed</StatusPill>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
