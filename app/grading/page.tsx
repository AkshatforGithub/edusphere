"use client";
import { useState } from "react";
import { Empty, ErrorBox, Loading, Notice, StatusPill } from "@/components/ui";
import { api, dueLabel, shortDate, useApi } from "@/lib/client";

type Item = {
  id: number;
  status: string;
  content: string;
  file_url: string | null;
  submitted_at: string;
  total: number | null;
  max_total: number | null;
  passed: boolean | null;
  feedback: string | null;
  scores: number[] | null;
  learner: string;
  assignment_title: string;
  rubric: { criterion: string; max: number }[];
  pass_percent: number;
  due_at: string | null;
  course_title: string;
};

export default function Grading() {
  const [tab, setTab] = useState<"submitted" | "graded">("submitted");
  const queue = useApi<Item[]>(`/api/grading?status=${tab}`);
  const [selected, setSelected] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const item = queue.data?.find((i) => i.id === selected) ?? null;

  return (
    <main className="page space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end gap-4 justify-between">
        <div>
          <h1 className="text-3xl">Grading queue</h1>
          <p className="text-muted mt-1">Score each rubric criterion and leave feedback. Grades are sent to the learner right away.</p>
        </div>
        <div className="flex gap-2" role="tablist">
          {(["submitted", "graded"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setSelected(null); setMsg(null); }}
              className={`px-4 h-10 rounded-full border text-sm ${tab === t ? "bg-forest text-paper border-forest" : "border-line bg-card"}`}>
              {t === "submitted" ? "To grade" : "Graded"}
            </button>
          ))}
        </div>
      </div>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      {queue.loading ? (
        <Loading />
      ) : queue.error ? (
        <ErrorBox message={queue.error} retry={queue.reload} />
      ) : !queue.data?.length ? (
        <Empty title={tab === "submitted" ? "Nothing to grade" : "Nothing graded yet"}>New submissions appear here.</Empty>
      ) : (
        <div className="grid lg:grid-cols-[360px_1fr] gap-6">
          <ul className="card py-1 self-start">
            {queue.data.map((i) => (
              <li key={i.id} className="border-b border-line-soft last:border-0">
                <button onClick={() => { setSelected(i.id); setMsg(null); }} aria-current={selected === i.id}
                  className={`w-full text-left px-2 py-3 rounded-xl ${selected === i.id ? "bg-sage/50" : "hover:bg-paper-2"}`}>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold">{i.learner}</span>
                    {i.status === "graded" ? <StatusPill status={i.passed ? "passed" : "failed"}>{i.total}/{i.max_total}</StatusPill> : i.due_at && <span className="text-xs text-muted">{dueLabel(i.due_at)}</span>}
                  </div>
                  <div className="text-sm">{i.assignment_title}</div>
                  <div className="text-xs text-muted">{i.course_title} · {shortDate(i.submitted_at)}</div>
                </button>
              </li>
            ))}
          </ul>
          {item ? (
            <GradeForm key={item.id} item={item} onGraded={(text) => { setMsg({ kind: "ok", text }); setSelected(null); queue.reload(); }} onError={(text) => setMsg({ kind: "error", text })} />
          ) : (
            <div className="card text-muted grid place-items-center min-h-48">Pick a submission to grade.</div>
          )}
        </div>
      )}
    </main>
  );
}

function GradeForm({ item, onGraded, onError }: { item: Item; onGraded: (t: string) => void; onError: (t: string) => void }) {
  const [scores, setScores] = useState<string[]>(item.rubric.map((_, i) => String(item.scores?.[i] ?? "")));
  const [feedback, setFeedback] = useState(item.feedback ?? "");
  const [busy, setBusy] = useState(false);
  const total = scores.reduce((s, x) => s + (Number(x) || 0), 0);
  const max = item.rubric.reduce((s, r) => s + r.max, 0);
  const pct = max ? Math.round((total / max) * 100) : 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ total: number; max: number; passed: boolean; certificate: { code: string } | null }>(`/api/submissions/${item.id}/grade`, {
        method: "POST",
        body: JSON.stringify({ scores: scores.map(Number), feedback }),
      });
      onGraded(`${item.learner}: ${r.total}/${r.max} (${r.passed ? "passed" : "not passed"})${r.certificate ? ` · certificate ${r.certificate.code} issued` : ""}`);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <div>
        <div className="label">{item.course_title}</div>
        <h2 className="text-2xl mt-1">{item.assignment_title}</h2>
        <p className="text-muted">by {item.learner} · submitted {shortDate(item.submitted_at)}</p>
      </div>
      <blockquote className="rounded-xl bg-paper-2 border border-line p-4 whitespace-pre-line leading-6">{item.content}</blockquote>
      {item.file_url && <a href={item.file_url} target="_blank" rel="noreferrer" className="text-moss underline break-all">{item.file_url}</a>}
      <div className="grid sm:grid-cols-2 gap-3">
        {item.rubric.map((r, i) => (
          <label key={i} className="flex items-center justify-between gap-3 border border-line rounded-xl px-3 py-2">
            <span>{r.criterion}</span>
            <span className="flex items-center gap-1.5">
              <input className="input w-16 h-9 text-center" type="number" min={0} max={r.max} required value={scores[i]}
                onChange={(e) => setScores(scores.map((s, j) => (j === i ? e.target.value : s)))} />
              <span className="text-muted">/ {r.max}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <span className="font-serif text-2xl text-forest-dark">{total} / {max}</span>
        <StatusPill status={pct >= item.pass_percent ? "passed" : "failed"}>{pct}% · pass at {item.pass_percent}%</StatusPill>
      </div>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Feedback for the learner</span>
        <textarea className="textarea min-h-24" required minLength={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
      </label>
      <button className="btn" disabled={busy}>{busy ? "Saving…" : item.status === "graded" ? "Update grade" : "Release grade"}</button>
    </form>
  );
}
