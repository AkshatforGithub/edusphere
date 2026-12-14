"use client";
import Link from "next/link";
import { useState } from "react";
import { Empty, ErrorBox, Loading, StatusPill } from "@/components/ui";
import { money, useApi, useCurrentUser } from "@/lib/client";
import type { Course, Enrollment } from "@/lib/types";

export default function Catalog() {
  const user = useCurrentUser();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (category) params.set("category", category);
  const courses = useApi<Course[]>(`/api/courses?${params}`);
  const enrollments = useApi<Enrollment[]>(user?.role === "learner" ? "/api/enrollments" : null);
  const enrolled = new Set((enrollments.data ?? []).map((e) => e.course_id));
  const categories = ["Data", "Databases", "Design"];

  return (
    <main className="page space-y-6">
      <div>
        <h1 className="text-3xl">Course catalog</h1>
        <p className="text-muted mt-1">Self-paced courses with quizzes, assignments and certificates.</p>
      </div>
      <div className="flex flex-col sm:flex-row gap-3">
        <label className="flex-1">
          <span className="sr-only">Search courses</span>
          <input className="input" placeholder="Search courses…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="flex gap-2 flex-wrap" role="group" aria-label="Category">
          {["", ...categories].map((c) => (
            <button key={c || "all"} onClick={() => setCategory(c)} aria-pressed={category === c}
              className={`px-4 h-10 rounded-full border text-sm ${category === c ? "bg-forest text-paper border-forest" : "border-line bg-card hover:bg-paper-2"}`}>
              {c || "All"}
            </button>
          ))}
        </div>
      </div>
      {courses.loading ? (
        <Loading />
      ) : courses.error ? (
        <ErrorBox message={courses.error} retry={courses.reload} />
      ) : !courses.data?.length ? (
        <Empty title="No courses match">Try another search.</Empty>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {courses.data.map((c) => (
            <Link key={c.id} href={`/courses/${c.id}`} className="card flex flex-col gap-3 hover:border-moss transition">
              <div className="flex justify-between items-center">
                <span className="label">{c.category}</span>
                {!c.published ? <StatusPill status="draft">Draft</StatusPill> : enrolled.has(c.id) ? <StatusPill status="done">Enrolled</StatusPill> : null}
              </div>
              <h3 className="text-xl">{c.title}</h3>
              <p className="text-muted flex-1">{c.description}</p>
              {c.prerequisite_title && <p className="text-xs text-ochre">Requires: {c.prerequisite_title}</p>}
              <div className="flex justify-between items-center text-sm pt-3 border-t border-line-soft">
                <span className="text-muted">{c.lesson_count} lessons · {c.minutes} min · {c.owner_name}</span>
                <span className="font-semibold text-forest">{money(c.price_cents)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
