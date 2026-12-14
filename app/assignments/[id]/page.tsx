"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Crumbs, ErrorBox, Loading, Notice, StatusPill } from "@/components/ui";
import { api, dueLabel, shortDate, useApi, useCurrentUser } from "@/lib/client";

type Assignment = {
  id: number;
  title: string;
  instructions: string;
  rubric: { criterion: string; max: number }[];
  pass_percent: number;
  due_at: string | null;
  past_due: boolean;
  course_id: number;
  course_title: string;
  status: string;
  submission: {
    id: number;
    content: string;
    file_url: string | null;
    status: string;
    scores: number[] | null;
    total: number | null;
    max_total: number | null;
    passed: boolean | null;
    feedback: string | null;
    submitted_at: string;
    graded_at: string | null;
  } | null;
};

export default function AssignmentPage() {
  const { id } = useParams<{ id: string }>();
  const user = useCurrentUser();
  const data = useApi<Assignment>(`/api/assignments/${id}`);
  const [content, setContent] = useState<string | null>(null);
  const [fileUrl, setFileUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  if (data.loading) return <main className="page"><Loading /></main>;
  if (data.error || !data.data) return <main className="page max-w-2xl"><ErrorBox message={data.error ?? "Not found"} /></main>;
  const a = data.data;
  const sub = a.submission;
  const canSubmit = user?.role === "learner" && a.status !== "locked" && !a.past_due && (!sub || (sub.status === "graded" && !sub.passed));
  const text = content ?? "";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await api(`/api/assignments/${id}/submit`, { method: "POST", body: JSON.stringify({ content: text, file_url: fileUrl.trim() || null }) });
      setMsg({ kind: "ok", text: "Submitted. An assessor will grade it soon." });
      setContent(null);
      data.reload();
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page max-w-3xl space-y-6">
      <Crumbs items={[["Dashboard", "/learn"], [a.course_title, `/courses/${a.course_id}`], [a.title]]} />
      <section className="card space-y-3">
        <div className="flex justify-between gap-3 items-start">
          <div>
            <div className="label">Assignment</div>
            <h1 className="text-3xl mt-1">{a.title}</h1>
          </div>
          {a.due_at && <span className={`pill ${a.past_due ? "bg-[#f6dcd5] text-rust" : "bg-[#f6e3c3] text-[#8a5a12]"}`}>{dueLabel(a.due_at)}</span>}
        </div>
        <p className="leading-7">{a.instructions}</p>
        <div>
          <div className="text-sm font-semibold mb-1.5">Rubric · pass at {a.pass_percent}%</div>
          <div className="flex flex-wrap gap-2">
            {a.rubric.map((r, i) => (
              <span key={i} className="pill bg-line-soft text-ink">{r.criterion} · {sub?.scores ? `${sub.scores[i]}/` : ""}{r.max}</span>
            ))}
          </div>
        </div>
      </section>

      {a.status === "locked" && <Notice kind="error">This assignment unlocks after you finish the topic&apos;s lessons.</Notice>}

      {sub && (
        <section className="card space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="text-xl">Your submission</h2>
            {sub.status === "submitted" ? <StatusPill status="submitted" /> : sub.passed ? <StatusPill status="passed">Passed</StatusPill> : <StatusPill status="failed">Not passed</StatusPill>}
          </div>
          <p className="whitespace-pre-line text-[#3d3b35]">{sub.content}</p>
          {sub.file_url && <a className="text-moss underline break-all" href={sub.file_url} target="_blank" rel="noreferrer">{sub.file_url}</a>}
          <p className="text-xs text-muted">Submitted {shortDate(sub.submitted_at)}</p>
          {sub.status === "graded" && (
            <div className="rounded-xl bg-paper-2 border border-line p-4">
              <div className="font-serif text-xl text-forest-dark">{sub.total} / {sub.max_total}</div>
              <p className="mt-1">{sub.feedback}</p>
              <p className="text-xs text-muted mt-1">Graded {shortDate(sub.graded_at)}</p>
            </div>
          )}
        </section>
      )}

      {canSubmit && (
        <form onSubmit={submit} className="card space-y-3">
          <h2 className="text-xl">{sub ? "Resubmit" : "Submit your work"}</h2>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Write-up</span>
            <textarea className="textarea min-h-40" value={text} onChange={(e) => setContent(e.target.value)} required minLength={20}
              placeholder="Summarize what you did and what you found (at least 20 characters)." />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Link to your notebook or file (optional)</span>
            <input className="input" type="url" value={fileUrl} onChange={(e) => setFileUrl(e.target.value)} placeholder="https://…" />
          </label>
          <button className="btn" disabled={busy || text.trim().length < 20}>{busy ? "Submitting…" : "Submit"}</button>
        </form>
      )}
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
    </main>
  );
}
