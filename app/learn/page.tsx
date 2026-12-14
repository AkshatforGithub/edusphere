"use client";
import Link from "next/link";
import PathRow from "@/components/PathRow";
import { Bar, Empty, ErrorBox, Loading, Ring, StatusPill } from "@/components/ui";
import { dueLabel, shortDate, useApi, useCurrentUser } from "@/lib/client";
import type { Certificate, CourseProgress, Enrollment } from "@/lib/types";

type Note = { id: number; message: string; created_at: string };

export default function LearnerDashboard() {
  const user = useCurrentUser();
  const enrollments = useApi<Enrollment[]>("/api/enrollments");
  const certs = useApi<Certificate[]>("/api/certificates");
  const notes = useApi<Note[]>("/api/notifications");
  const current = enrollments.data?.find((e) => e.percent < 100 && !e.certificate_code) ?? null;
  const progress = useApi<CourseProgress>(current ? `/api/courses/${current.course_id}/progress` : null);

  if (enrollments.loading) return <main className="page"><Loading /></main>;
  if (enrollments.error) return <main className="page"><ErrorBox message={enrollments.error} retry={enrollments.reload} /></main>;

  const list = enrollments.data ?? [];
  const topic = progress.data?.topics.find((t) =>
    [...t.lessons, ...t.assessments, ...t.assignments].some((i) => i.status !== "done" && i.status !== "locked"),
  );
  const nextLesson = topic?.lessons.find((l) => l.status === "available");
  const nextQuiz = topic?.assessments.find((a) => a.status === "available");
  // until the outline arrives, fall back to the next lesson id from the enrollment list
  const resumeHref = nextLesson
    ? `/lessons/${nextLesson.id}`
    : nextQuiz
      ? `/quiz/${nextQuiz.id}`
      : current?.next_lesson_id
        ? `/lessons/${current.next_lesson_id}`
        : current
          ? `/courses/${current.course_id}`
          : "/catalog";
  const resumeTitle = nextLesson?.title ?? nextQuiz?.title ?? (progress.loading ? "Pick up where you left off" : current?.title);
  const deadlines = (progress.data?.topics ?? [])
    .flatMap((t) => [...t.assessments.map((a) => ({ ...a, kind: "Quiz", href: `/quiz/${a.id}` })), ...t.assignments.map((a) => ({ ...a, kind: "Assignment", href: `/assignments/${a.id}` }))])
    .filter((d) => d.due_at && d.status !== "done" && dueLabel(d.due_at) !== "Past due")
    .sort((a, b) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime());

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <main className="page grid lg:grid-cols-[1fr_340px] gap-7">
      <div className="lg:col-span-2">
        <p className="text-muted mb-1">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="text-3xl md:text-[34px]">{greeting}, {user?.name.split(" ")[0]}.</h1>
      </div>

      <div className="min-w-0 space-y-8">
        {current ? (
          <section className="rounded-2xl bg-forest text-paper p-5 md:p-6 flex gap-5 md:gap-6 items-center">
            <Ring percent={current.percent} size={96} />
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-[0.12em] text-[#c9d8c9]">Continue learning</div>
              <h2 className="text-paper text-xl md:text-2xl mt-1.5 mb-1">{resumeTitle}</h2>
              <p className="text-[#c9d8c9]">{current.title} · {current.lessons_done} of {current.lessons_total} lessons</p>
              <Link href={resumeHref} className="btn-gold mt-4">Resume →</Link>
            </div>
          </section>
        ) : (
          <Empty title="You're all caught up">
            <Link href="/catalog" className="btn mt-3">Browse the catalog</Link>
          </Empty>
        )}

        <section>
          <h3 className="text-xl mb-3.5">Your courses</h3>
          {list.length === 0 ? (
            <Empty title="No courses yet">Pick one from the <Link className="text-moss underline" href="/catalog">catalog</Link>.</Empty>
          ) : (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {list.map((e) => (
                <Link key={e.course_id} href={`/courses/${e.course_id}`} className="card p-5 hover:border-moss transition">
                  <div className="label">{e.category}</div>
                  <h4 className="text-[17px] mt-1.5 mb-3.5">{e.title}</h4>
                  <Bar percent={e.percent} />
                  <div className="flex justify-between items-center text-xs text-muted mt-2">
                    <span>{e.certificate_code ? "Completed" : `${e.lessons_done} / ${e.lessons_total} lessons`}</span>
                    {e.certificate_code ? <StatusPill status="certified">Certified</StatusPill> : <span>{e.percent}%</span>}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {topic && progress.data && (
          <section>
            <h3 className="text-xl mb-3.5">Topic {topic.position} · {topic.title}</h3>
            <ul className="card py-2">
              {topic.lessons.map((l) => (
                <PathRow key={`l${l.id}`} status={l.status} title={l.title} href={`/lessons/${l.id}`} />
              ))}
              {topic.assessments.map((a) => (
                <PathRow key={`a${a.id}`} status={a.status} title={a.title} href={`/quiz/${a.id}`}
                  meta={`Attempts ${a.attempts_used} / ${a.max_attempts}`} />
              ))}
              {topic.assignments.map((a) => (
                <PathRow key={`s${a.id}`} status={a.status} title={a.title} href={`/assignments/${a.id}`} />
              ))}
            </ul>
          </section>
        )}
      </div>

      <aside className="space-y-5">
        {deadlines.slice(0, 2).map((d) => (
          <Link key={`${d.kind}${d.id}`} href={d.href} className="card block border-l-4 border-l-rust hover:shadow-sm">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-rust">{dueLabel(d.due_at)}</div>
            <h4 className="text-[17px] my-1.5">{d.title}</h4>
            <p className="text-muted">{d.kind} · {progress.data?.title}</p>
          </Link>
        ))}
        {(certs.data ?? []).slice(0, 2).map((c) => (
          <Link key={c.code} href={`/verify/${c.code}`} className="card block text-center bg-cream border-[#ecd9a8] hover:shadow-sm">
            <div className="w-16 h-16 mx-auto mb-2.5 rounded-full border-[3px] border-double border-ochre grid place-items-center text-ochre font-serif text-2xl">✦</div>
            <h3 className="text-lg">{c.course_title}</h3>
            <p className="text-muted mt-1">Certificate issued {shortDate(c.issued_at)} · {c.code}</p>
          </Link>
        ))}
        <div className="card">
          <h3 className="text-[17px] mb-2">Notifications</h3>
          {(notes.data ?? []).length === 0 ? (
            <p className="text-muted">Nothing new.</p>
          ) : (
            <ul>
              {notes.data!.slice(0, 4).map((n) => (
                <li key={n.id} className="py-2 border-b border-line-soft last:border-0 text-[#5d584d]">{n.message}</li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </main>
  );
}

