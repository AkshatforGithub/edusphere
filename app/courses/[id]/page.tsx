"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import EnrollButton from "@/components/EnrollButton";
import PathRow from "@/components/PathRow";
import { Crumbs, ErrorBox, Loading, Notice, Ring } from "@/components/ui";
import { api, dueLabel, money, shortDate, useApi, useCurrentUser } from "@/lib/client";
import type { CourseProgress } from "@/lib/types";

export default function CoursePage() {
  const { id } = useParams<{ id: string }>();
  const user = useCurrentUser();
  const course = useApi<CourseProgress>(`/api/courses/${id}/progress`);
  const [claimError, setClaimError] = useState("");

  if (course.loading) return <main className="page"><Loading /></main>;
  if (course.error || !course.data) return <main className="page"><ErrorBox message={course.error ?? "Not found"} retry={course.reload} /></main>;
  const c = course.data;
  const isLearner = user?.role === "learner";

  async function claim() {
    setClaimError("");
    try {
      await api(`/api/courses/${id}/certificate`, { method: "POST" });
      course.reload();
    } catch (e) {
      setClaimError((e as Error).message);
    }
  }

  return (
    <main className="page space-y-7">
      <Crumbs items={[["Catalog", "/catalog"], [c.title]]} />
      <section className="card flex flex-col md:flex-row gap-6 md:items-center">
        {isLearner && c.enrolled && <Ring percent={c.percent} dark={false} size={104} />}
        <div className="flex-1 min-w-0 space-y-2">
          <div className="label">{c.category}</div>
          <h1 className="text-3xl">{c.title}</h1>
          <p className="text-muted max-w-2xl">{c.description}</p>
          <p className="text-sm text-muted">
            {c.lesson_count} lessons · {c.minutes} min · by {c.owner_name} · {money(c.price_cents)}
            {c.prerequisite_title && <> · requires <Link className="text-moss underline" href={`/courses/${c.prerequisite_course_id}`}>{c.prerequisite_title}</Link></>}
          </p>
        </div>
        <div className="shrink-0">
          {isLearner && !c.enrolled && <EnrollButton course={c} onEnrolled={course.reload} />}
          {!isLearner && user && (user.role === "admin" || user.id === c.owner_id) && (
            <Link href={`/studio/${c.id}`} className="btn-light">Edit in studio</Link>
          )}
        </div>
      </section>

      {isLearner && c.enrolled && (
        <section className={`card flex flex-col sm:flex-row gap-4 sm:items-center ${c.certificate ? "bg-cream border-[#ecd9a8]" : ""}`}>
          <div className="w-14 h-14 rounded-full border-[3px] border-double border-ochre grid place-items-center text-ochre font-serif text-xl shrink-0">✦</div>
          <div className="flex-1">
            {c.certificate ? (
              <>
                <h3 className="text-lg">Certificate earned</h3>
                <p className="text-muted">Issued {shortDate(c.certificate.issued_at)} · <Link className="text-moss underline" href={`/verify/${c.certificate.code}`}>{c.certificate.code}</Link></p>
              </>
            ) : (
              <>
                <h3 className="text-lg">Certificate</h3>
                <p className="text-muted">Finish every lesson, pass every quiz and pass the assignments to earn it.</p>
              </>
            )}
            {claimError && <div className="mt-2"><Notice kind="error">{claimError}</Notice></div>}
          </div>
          {!c.certificate && c.certificate_eligible && <button className="btn" onClick={claim}>Claim certificate</button>}
        </section>
      )}

      {c.topics.map((t) => (
        <section key={t.id}>
          <h2 className="text-xl mb-3">Topic {t.position} · {t.title}</h2>
          <ul className="card py-2">
            {t.lessons.map((l) => (
              <PathRow key={`l${l.id}`} status={isLearner && c.enrolled ? l.status : isLearner ? "locked" : "done"} title={l.title} href={`/lessons/${l.id}`} meta={`${l.minutes} min`} />
            ))}
            {t.assessments.map((a) => (
              <PathRow key={`a${a.id}`} status={isLearner && c.enrolled ? a.status : isLearner ? "locked" : "done"} title={a.title} href={`/quiz/${a.id}`}
                meta={[`${a.question_count} questions`, isLearner && c.enrolled ? `attempts ${a.attempts_used}/${a.max_attempts}` : `${a.max_attempts} attempts`, a.best_percent !== null ? `best ${a.best_percent}%` : "", dueLabel(a.due_at) ?? ""].filter(Boolean).join(" · ")} />
            ))}
            {t.assignments.map((a) => (
              <PathRow key={`s${a.id}`} status={isLearner && c.enrolled ? a.status : isLearner ? "locked" : "done"} title={a.title} href={`/assignments/${a.id}`}
                meta={dueLabel(a.due_at) ?? undefined} />
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
