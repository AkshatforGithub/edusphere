"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Crumbs, ErrorBox, Loading, Notice, StatusPill } from "@/components/ui";
import { api, shortDate, useApi } from "@/lib/client";
import type { CourseProgress } from "@/lib/types";

type History = { id: number; action: string; actor: string | null; created_at: string; detail: Record<string, unknown> };
type Analytics = {
  enrolled: number;
  completion_rate: number;
  avg_progress: number;
  avg_score: number | null;
  at_risk: number;
  learners: { user_id: string; name: string; percent: number; avg_score: number | null; certified: boolean; at_risk: boolean; reasons: string[] }[];
};

type Kind = "lesson" | "quiz" | "assignment";

export default function CourseEditor() {
  const { id } = useParams<{ id: string }>();
  const course = useApi<CourseProgress>(`/api/courses/${id}/progress`);
  const history = useApi<History[]>(`/api/courses/${id}/history`);
  const analytics = useApi<Analytics>(`/api/courses/${id}/analytics`);
  const [topicTitle, setTopicTitle] = useState("");
  const [adding, setAdding] = useState<{ topic: number; kind: Kind } | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  if (course.loading) return <main className="page"><Loading /></main>;
  if (course.error || !course.data) return <main className="page"><ErrorBox message={course.error ?? "Not found"} /></main>;
  const c = course.data;

  async function run(fn: () => Promise<unknown>, ok: string) {
    setMsg(null);
    try {
      await fn();
      setMsg({ kind: "ok", text: ok });
      course.reload();
      history.reload();
      return true;
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
      return false;
    }
  }

  const togglePublish = () =>
    run(() => api(`/api/courses/${id}`, { method: "PATCH", body: JSON.stringify({ published: !c.published }) }), c.published ? "Course unpublished" : "Course published");

  async function addTopic(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => api(`/api/courses/${id}/topics`, { method: "POST", body: JSON.stringify({ title: topicTitle }) }), "Topic added")) setTopicTitle("");
  }

  return (
    <main className="page grid xl:grid-cols-[1fr_360px] gap-7">
      <div className="space-y-6 min-w-0">
        <Crumbs items={[["Studio", "/studio"], [c.title]]} />
        <section className="card flex flex-col sm:flex-row gap-4 sm:items-center">
          <div className="flex-1">
            <div className="flex items-center gap-2"><span className="label">{c.category}</span><StatusPill status={c.published ? "published" : "draft"}>{c.published ? "Published" : "Draft"}</StatusPill></div>
            <h1 className="text-3xl mt-1">{c.title}</h1>
            <p className="text-muted">{c.lesson_count} lessons · {c.minutes} min</p>
          </div>
          <div className="flex gap-2">
            <Link href={`/courses/${c.id}`} className="btn-light">Preview</Link>
            <button className={c.published ? "btn-light" : "btn"} onClick={togglePublish}>{c.published ? "Unpublish" : "Publish"}</button>
          </div>
        </section>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}

        {c.topics.map((t) => (
          <section key={t.id} className="card space-y-3">
            <h2 className="text-xl">Topic {t.position} · {t.title}</h2>
            <ul className="space-y-1.5">
              {t.lessons.map((l) => (
                <li key={`l${l.id}`} className="flex gap-3 items-center"><span className="pill bg-line-soft text-ink">Lesson {l.position}</span>{l.title}<span className="text-xs text-muted ml-auto">{l.minutes} min{l.has_video ? " · video" : ""}</span></li>
              ))}
              {t.assessments.map((a) => (
                <li key={`a${a.id}`} className="flex gap-3 items-center"><span className="pill bg-[#f6e3c3] text-[#8a5a12]">Quiz</span>{a.title}<span className="text-xs text-muted ml-auto">{a.question_count} q · {a.max_attempts} attempts · pass {a.pass_percent}%</span></li>
              ))}
              {t.assignments.map((a) => (
                <li key={`s${a.id}`} className="flex gap-3 items-center"><span className="pill bg-[#e7ecf5] text-[#3b5b8c]">Assignment</span>{a.title}<span className="text-xs text-muted ml-auto">pass {a.pass_percent}%</span></li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2 pt-1">
              {(["lesson", "quiz", "assignment"] as Kind[]).map((k) => (
                <button key={k} className="btn-light h-9" onClick={() => setAdding(adding?.topic === t.id && adding.kind === k ? null : { topic: t.id, kind: k })}>+ {k}</button>
              ))}
            </div>
            {adding?.topic === t.id && (
              <AddForm kind={adding.kind} topicId={t.id} onDone={async (fn, ok) => { if (await run(fn, ok)) setAdding(null); }} />
            )}
          </section>
        ))}

        <form onSubmit={addTopic} className="card flex flex-col sm:flex-row gap-2">
          <label className="flex-1">
            <span className="sr-only">New topic title</span>
            <input className="input" placeholder="New topic title" value={topicTitle} onChange={(e) => setTopicTitle(e.target.value)} required minLength={2} />
          </label>
          <button className="btn">Add topic</button>
        </form>
      </div>

      <aside className="space-y-5">
        <section className="card space-y-3">
          <h3 className="text-lg">Learners</h3>
          {analytics.loading ? <Loading /> : analytics.error ? <p className="text-muted">{analytics.error}</p> : analytics.data && (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div><div className="font-serif text-2xl text-forest">{analytics.data.enrolled}</div><div className="text-xs text-muted">enrolled</div></div>
                <div><div className="font-serif text-2xl text-forest">{analytics.data.completion_rate}%</div><div className="text-xs text-muted">completed</div></div>
                <div><div className="font-serif text-2xl text-rust">{analytics.data.at_risk}</div><div className="text-xs text-muted">at risk</div></div>
              </div>
              <ul>
                {analytics.data.learners.map((l) => (
                  <li key={l.user_id} className="py-2 border-b border-line-soft last:border-0">
                    <div className="flex justify-between"><span className="font-medium">{l.name}</span><span className="text-muted">{l.percent}%</span></div>
                    {l.reasons.map((r) => <div key={r} className="text-xs text-rust">⚠ {r}</div>)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section className="card space-y-2">
          <h3 className="text-lg">Change history</h3>
          {(history.data ?? []).length === 0 ? <p className="text-muted">No changes yet.</p> : (
            <ul className="text-[13px]">
              {history.data!.slice(0, 12).map((h) => (
                <li key={h.id} className="py-1.5 border-b border-line-soft last:border-0">
                  <span className="font-mono text-xs text-moss">{h.action}</span> · {h.actor ?? "system"}
                  <span className="text-muted text-xs"> · {shortDate(h.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </main>
  );
}

function AddForm({ kind, topicId, onDone }: { kind: Kind; topicId: number; onDone: (fn: () => Promise<unknown>, ok: string) => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [minutes, setMinutes] = useState("5");
  const [video, setVideo] = useState("");
  const [attempts, setAttempts] = useState("3");
  const [pass, setPass] = useState(kind === "quiz" ? "70" : "60");
  const [questions, setQuestions] = useState([{ prompt: "", options: "", correct: "1" }]);
  const [rubric, setRubric] = useState("Quality:5\nClarity:5");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (kind === "lesson") {
      onDone(() => api(`/api/topics/${topicId}/lessons`, { method: "POST", body: JSON.stringify({ title, body, minutes: Number(minutes), video_url: video.trim() || null }) }), "Lesson added");
    } else if (kind === "quiz") {
      const qs = questions.map((q) => ({ prompt: q.prompt, options: q.options.split("\n").map((o) => o.trim()).filter(Boolean), correct_index: Number(q.correct) - 1 }));
      onDone(() => api(`/api/topics/${topicId}/assessments`, { method: "POST", body: JSON.stringify({ title, max_attempts: Number(attempts), pass_percent: Number(pass), questions: qs }) }), "Quiz added");
    } else {
      const items = rubric.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
        const [criterion, max] = l.split(":");
        return { criterion: criterion.trim(), max: Number(max) };
      });
      onDone(() => api(`/api/topics/${topicId}/assignments`, { method: "POST", body: JSON.stringify({ title, instructions: body, pass_percent: Number(pass), rubric: items }) }), "Assignment added");
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl bg-paper-2 border border-line p-4 space-y-3">
      <label className="block space-y-1"><span className="text-sm font-medium capitalize">{kind} title</span>
        <input className="input" required minLength={2} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      {kind === "lesson" && (
        <>
          <label className="block space-y-1"><span className="text-sm font-medium">Content</span>
            <textarea className="textarea min-h-28" value={body} onChange={(e) => setBody(e.target.value)} /></label>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block space-y-1"><span className="text-sm font-medium">Minutes</span>
              <input className="input" type="number" min="1" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
            <label className="block space-y-1"><span className="text-sm font-medium">Video (mock://stream/… or URL)</span>
              <input className="input" value={video} onChange={(e) => setVideo(e.target.value)} placeholder="mock://stream/my-video" /></label>
          </div>
        </>
      )}
      {kind !== "lesson" && (
        <div className="grid grid-cols-2 gap-3">
          {kind === "quiz" && <label className="block space-y-1"><span className="text-sm font-medium">Attempts</span>
            <input className="input" type="number" min="1" max="10" value={attempts} onChange={(e) => setAttempts(e.target.value)} /></label>}
          <label className="block space-y-1"><span className="text-sm font-medium">Pass mark %</span>
            <input className="input" type="number" min="0" max="100" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
        </div>
      )}
      {kind === "quiz" && (
        <div className="space-y-3">
          {questions.map((q, i) => (
            <fieldset key={i} className="border border-line rounded-xl p-3 space-y-2 bg-card">
              <legend className="text-sm font-medium px-1">Question {i + 1}</legend>
              <input className="input" placeholder="Prompt" required value={q.prompt} onChange={(e) => setQuestions(questions.map((x, j) => (j === i ? { ...x, prompt: e.target.value } : x)))} aria-label="Prompt" />
              <textarea className="textarea" placeholder="One option per line" required value={q.options} onChange={(e) => setQuestions(questions.map((x, j) => (j === i ? { ...x, options: e.target.value } : x)))} aria-label="Options" />
              <label className="flex items-center gap-2 text-sm">Correct option #
                <input className="input w-20" type="number" min="1" value={q.correct} onChange={(e) => setQuestions(questions.map((x, j) => (j === i ? { ...x, correct: e.target.value } : x)))} /></label>
            </fieldset>
          ))}
          <button type="button" className="btn-light h-9" onClick={() => setQuestions([...questions, { prompt: "", options: "", correct: "1" }])}>+ question</button>
        </div>
      )}
      {kind === "assignment" && (
        <>
          <label className="block space-y-1"><span className="text-sm font-medium">Instructions</span>
            <textarea className="textarea min-h-24" value={body} onChange={(e) => setBody(e.target.value)} /></label>
          <label className="block space-y-1"><span className="text-sm font-medium">Rubric (one &quot;criterion:max points&quot; per line)</span>
            <textarea className="textarea font-mono text-sm" value={rubric} onChange={(e) => setRubric(e.target.value)} /></label>
        </>
      )}
      <button className="btn">Save {kind}</button>
    </form>
  );
}
