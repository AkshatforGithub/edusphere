"use client";
import Link from "next/link";
import { Bar, ErrorBox, Loading, Stat } from "@/components/ui";
import { money, useApi } from "@/lib/client";

type Overview = {
  totals: { learners: number; enrollments: number; certificates: number; pending_reviews: number; revenue_cents: number } | null;
  courses: {
    course_id: number;
    title: string;
    enrolled: number;
    completed: number;
    completion_rate: number;
    avg_progress: number;
    avg_score: number | null;
    at_risk: number;
    next_deadline_days: number | null;
    at_risk_learners: string[];
  }[];
};

export default function Admin() {
  const data = useApi<Overview>("/api/analytics");
  if (data.loading) return <main className="page"><Loading /></main>;
  if (data.error || !data.data) return <main className="page"><ErrorBox message={data.error ?? "Error"} retry={data.reload} /></main>;
  const { totals, courses } = data.data;

  return (
    <main className="page space-y-7">
      <div>
        <h1 className="text-3xl">Learning analytics</h1>
        <p className="text-muted mt-1">Completion, scores and at-risk learners across the platform. At-risk rules: no activity for 7+ days, under 30% after 14 days, 2+ failed attempts, or a deadline within 3 days while under 50%.</p>
      </div>
      {totals && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <Stat label="Learners" value={totals.learners} />
          <Stat label="Enrollments" value={totals.enrollments} />
          <Stat label="Certificates" value={totals.certificates} />
          <Stat label="To grade" value={totals.pending_reviews} hint={<Link className="underline" href="/grading">Open queue</Link>} />
          <Stat label="Revenue" value={money(totals.revenue_cents).replace("Free", "$0")} hint="sandbox payments" />
        </div>
      )}
      <section className="card overflow-x-auto p-0">
        <table className="w-full text-left min-w-[720px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-wider text-muted border-b border-line">
              <th className="px-5 py-3 font-medium">Course</th>
              <th className="px-3 py-3 font-medium">Enrolled</th>
              <th className="px-3 py-3 font-medium w-48">Avg progress</th>
              <th className="px-3 py-3 font-medium">Completed</th>
              <th className="px-3 py-3 font-medium">Avg score</th>
              <th className="px-5 py-3 font-medium">At risk</th>
            </tr>
          </thead>
          <tbody>
            {courses.map((c) => (
              <tr key={c.course_id} className="border-b border-line-soft last:border-0 align-top">
                <td className="px-5 py-3.5"><Link href={`/studio/${c.course_id}`} className="font-serif text-[16px] text-forest-dark hover:underline">{c.title}</Link></td>
                <td className="px-3 py-3.5">{c.enrolled}</td>
                <td className="px-3 py-3.5"><div className="flex items-center gap-2"><div className="flex-1"><Bar percent={c.avg_progress} /></div><span className="text-xs w-9">{c.avg_progress}%</span></div></td>
                <td className="px-3 py-3.5">{c.completed} <span className="text-muted text-xs">({c.completion_rate}%)</span></td>
                <td className="px-3 py-3.5">{c.avg_score === null ? "–" : `${c.avg_score}%`}</td>
                <td className="px-5 py-3.5">
                  {c.at_risk ? <span className="text-rust font-medium">{c.at_risk_learners.join(", ")}</span> : <span className="text-muted">None</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
