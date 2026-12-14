"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { Notice } from "@/components/ui";
import { api, useApi } from "@/lib/client";
import type { Enrollment } from "@/lib/types";

type Source = { lesson_id: number; title: string; course_title: string; excerpt: string };
type Turn = {
  question: string;
  answer?: string;
  sources?: Source[];
  mode?: string;
  error?: string;
  feedback?: "up" | "down" | "pending";
  correction?: string;
  courseId?: number;
};

const SUGGESTIONS = ["How do I remove duplicate rows?", "What is the data science workflow?", "Why does semantic HTML matter?"];

export default function Assistant() {
  const enrollments = useApi<Enrollment[]>("/api/enrollments");
  const [courseId, setCourseId] = useState<number | "">("");
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);

  async function ask(q: string) {
    const text = q.trim();
    if (!text || busy) return;
    setQuestion("");
    setBusy(true);
    const ctl = new AbortController();
    controller.current = ctl;
    const cid = courseId || undefined;
    setTurns((t) => [...t, { question: text, courseId: cid }]);
    try {
      const r = await api<{ answer: string; sources: Source[]; mode: string }>("/api/assistant", {
        method: "POST",
        body: JSON.stringify({ question: text, course_id: cid }),
        signal: ctl.signal,
      });
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, ...r } : x)));
    } catch (e) {
      const msg = (e as Error).name === "AbortError" ? "Cancelled." : (e as Error).message;
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, error: msg } : x)));
    } finally {
      setBusy(false);
      controller.current = null;
    }
  }

  async function sendFeedback(index: number, helpful: boolean) {
    const turn = turns[index];
    if (!turn.answer) return;
    setTurns((t) => t.map((x, i) => (i === index ? { ...x, feedback: helpful ? "up" : "down" } : x)));
    await api("/api/assistant/feedback", {
      method: "POST",
      body: JSON.stringify({
        question: turn.question,
        answer: turn.answer,
        helpful,
        correction: helpful ? null : turn.correction?.trim() || null,
        course_id: turn.courseId ?? null,
      }),
    }).catch(() => null);
  }

  const edit = (index: number, patch: Partial<Turn>) => setTurns((t) => t.map((x, i) => (i === index ? { ...x, ...patch } : x)));

  return (
    <main className="page max-w-3xl space-y-5">
      <div>
        <h1 className="text-3xl">Study assistant</h1>
        <p className="text-muted mt-1">Answers come only from lessons you have unlocked, with the lessons it used listed under each answer.</p>
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="min-h-[320px] max-h-[60vh] overflow-y-auto p-5 space-y-5" aria-live="polite">
          {turns.length === 0 && (
            <div className="text-center py-10 space-y-4">
              <p className="text-muted">Ask about anything in your courses. Try:</p>
              <div className="flex flex-wrap gap-2 justify-center">
                {SUGGESTIONS.map((s) => (
                  <button key={s} className="btn-light" onClick={() => ask(s)}>{s}</button>
                ))}
              </div>
            </div>
          )}
          {turns.map((t, i) => (
            <div key={i} className="space-y-2">
              <div className="flex justify-end">
                <div className="bg-forest text-paper rounded-2xl rounded-br-md px-4 py-2.5 max-w-[85%]">{t.question}</div>
              </div>
              <div className="bg-paper-2 border border-line rounded-2xl rounded-bl-md px-4 py-3 max-w-[90%] space-y-2">
                {!t.answer && !t.error && <span className="text-muted animate-pulse">Looking through your lessons…</span>}
                {t.error && <span className="text-rust">{t.error}</span>}
                {t.answer && <p className="whitespace-pre-line leading-6">{t.answer}</p>}
                {t.sources && t.sources.length > 0 && (
                  <div className="pt-2 border-t border-line-soft">
                    <div className="label mb-1">Sources</div>
                    <ul className="space-y-1">
                      {t.sources.map((s) => (
                        <li key={s.lesson_id}>
                          <Link href={`/lessons/${s.lesson_id}`} className="text-moss underline">{s.title}</Link>
                          <span className="text-muted text-xs"> · {s.course_title}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {t.answer && (
                  <div className="flex items-center gap-2 pt-1 text-xs text-muted">
                    <span>{t.mode === "ai" ? "AI answer" : "Answer from lesson text"}</span>
                    <span className="flex-1" />
                    {t.feedback === "up" || t.feedback === "down" ? (
                      <span>Thanks for the feedback</span>
                    ) : t.feedback !== "pending" ? (
                      <>
                        <button aria-label="Helpful" className="px-2 py-1 rounded-lg hover:bg-sage" onClick={() => sendFeedback(i, true)}>👍</button>
                        <button aria-label="Not helpful" className="px-2 py-1 rounded-lg hover:bg-[#f6dcd5]" onClick={() => edit(i, { feedback: "pending" })}>👎</button>
                      </>
                    ) : null}
                  </div>
                )}
                {t.feedback === "pending" && (
                  <form className="flex gap-2 pt-1" onSubmit={(e) => { e.preventDefault(); sendFeedback(i, false); }}>
                    <label className="flex-1">
                      <span className="sr-only">Correction</span>
                      <input className="input h-9" autoFocus maxLength={1000} placeholder="What should the answer say? (optional)"
                        value={t.correction ?? ""} onChange={(e) => edit(i, { correction: e.target.value })} />
                    </label>
                    <button className="btn-light h-9">Send</button>
                  </form>
                )}
              </div>
            </div>
          ))}
        </div>
        <form className="border-t border-line p-3 flex flex-col sm:flex-row gap-2" onSubmit={(e) => { e.preventDefault(); ask(question); }}>
          <label className="sm:w-48">
            <span className="sr-only">Course</span>
            <select className="input" value={courseId} onChange={(e) => setCourseId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">All my courses</option>
              {(enrollments.data ?? []).map((e) => <option key={e.course_id} value={e.course_id}>{e.title}</option>)}
            </select>
          </label>
          <label className="flex-1">
            <span className="sr-only">Your question</span>
            <input className="input" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} placeholder="Ask a question about your lessons…" />
          </label>
          {busy ? (
            <button type="button" className="btn-light" onClick={() => controller.current?.abort()}>Cancel</button>
          ) : (
            <button className="btn" disabled={!question.trim()}>Ask</button>
          )}
        </form>
      </div>
      <Notice kind="ok">The assistant is optional: every lesson, quiz and assignment works without it.</Notice>
    </main>
  );
}
