"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import MockPlayer from "@/components/MockPlayer";
import PathRow from "@/components/PathRow";
import { Crumbs, ErrorBox, Loading, Notice } from "@/components/ui";
import { api, useApi, useCurrentUser } from "@/lib/client";
import type { CourseProgress } from "@/lib/types";

type Lesson = {
  id: number;
  title: string;
  body: string;
  minutes: number;
  topic_title: string;
  course_id: number;
  status: string;
  video: { provider: string; id?: string; url: string; duration_s: number } | null;
};

export default function LessonPage() {
  const { id } = useParams<{ id: string }>();
  const user = useCurrentUser();
  const lesson = useApi<Lesson>(`/api/lessons/${id}`);
  const course = useApi<CourseProgress>(lesson.data ? `/api/courses/${lesson.data.course_id}/progress` : null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  if (lesson.loading) return <main className="page"><Loading /></main>;
  if (lesson.error || !lesson.data) {
    return (
      <main className="page max-w-2xl space-y-4">
        <ErrorBox message={lesson.error ?? "Lesson not found"} />
        <Link href="/learn" className="btn-light">Back to dashboard</Link>
      </main>
    );
  }
  const l = lesson.data;
  const items = (course.data?.topics ?? []).flatMap((t) => [
    ...t.lessons.map((x) => ({ key: `l${x.id}`, title: x.title, status: x.status, href: `/lessons/${x.id}` })),
    ...t.assessments.map((x) => ({ key: `a${x.id}`, title: x.title, status: x.status, href: `/quiz/${x.id}` })),
    ...t.assignments.map((x) => ({ key: `s${x.id}`, title: x.title, status: x.status, href: `/assignments/${x.id}` })),
  ]);
  const here = items.findIndex((i) => i.key === `l${l.id}`);
  const next = here >= 0 ? items.slice(here + 1).find((i) => i.status !== "locked" && i.status !== "done") : undefined;
  const thisDone = items[here]?.status === "done";

  async function complete() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ percent: number; certificate: { code: string } | null }>(`/api/lessons/${id}/complete`, { method: "POST" });
      setMsg({ kind: "ok", text: r.certificate ? `Course complete! Certificate ${r.certificate.code} issued.` : `Lesson complete · course ${r.percent}% done` });
      course.reload();
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page grid lg:grid-cols-[1fr_320px] gap-7">
      <div className="min-w-0 space-y-6">
        <Crumbs items={[["Dashboard", "/learn"], [course.data?.title ?? "Course", `/courses/${l.course_id}`], [l.title]]} />
        {l.video && <MockPlayer video={l.video} title={l.title} />}
        <article className="card space-y-3">
          <div className="label">{l.topic_title} · {l.minutes} min</div>
          <h1 className="text-3xl">{l.title}</h1>
          <p className="text-[15px] leading-7 text-[#3d3b35] whitespace-pre-line">{l.body}</p>
        </article>
        {user?.role === "learner" && (
          <div className="flex flex-wrap gap-3 items-center">
            {!thisDone && <button className="btn" onClick={complete} disabled={busy}>{busy ? "Saving…" : "Mark as complete"}</button>}
            {thisDone && next && <Link href={next.href} className="btn-gold">Next: {next.title} →</Link>}
            {thisDone && !next && <Link href={`/courses/${l.course_id}`} className="btn-light">Back to course</Link>}
          </div>
        )}
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      </div>
      <aside>
        <h3 className="text-lg mb-3">In this course</h3>
        <ul className="card py-1 text-[13px]">
          {items.map((i) => (
            <PathRow key={i.key} status={i.status} title={i.title} href={i.href} />
          ))}
        </ul>
      </aside>
    </main>
  );
}
