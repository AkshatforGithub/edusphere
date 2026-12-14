"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Empty, ErrorBox, Loading, Notice, StatusPill } from "@/components/ui";
import { api, money, useApi, useCurrentUser } from "@/lib/client";
import type { Course } from "@/lib/types";

export default function Studio() {
  const user = useCurrentUser();
  const router = useRouter();
  const courses = useApi<Course[]>("/api/courses?mine=1");
  const [form, setForm] = useState({ title: "", category: "Data", description: "", price: "0" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const c = await api<Course>("/api/courses", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          category: form.category,
          description: form.description,
          price_cents: Math.round(Number(form.price || 0) * 100),
        }),
      });
      router.push(`/studio/${c.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="page grid lg:grid-cols-[1fr_340px] gap-7">
      <div className="space-y-5 min-w-0">
        <div>
          <h1 className="text-3xl">{user?.role === "admin" ? "All courses" : "My courses"}</h1>
          <p className="text-muted mt-1">Build topics, lessons, quizzes and assignments, then publish when ready.</p>
        </div>
        {courses.loading ? (
          <Loading />
        ) : courses.error ? (
          <ErrorBox message={courses.error} retry={courses.reload} />
        ) : !courses.data?.length ? (
          <Empty title="No courses yet">Create your first course with the form.</Empty>
        ) : (
          <ul className="card py-1">
            {courses.data.map((c) => (
              <li key={c.id} className="border-b border-line-soft last:border-0">
                <Link href={`/studio/${c.id}`} className="flex items-center gap-4 py-3.5 px-1 hover:bg-paper-2 rounded-xl">
                  <div className="flex-1 min-w-0">
                    <div className="font-serif text-lg text-forest-dark">{c.title}</div>
                    <div className="text-xs text-muted">{c.category} · {c.lesson_count} lessons · {money(c.price_cents)} · {c.owner_name}</div>
                  </div>
                  <StatusPill status={c.published ? "published" : "draft"}>{c.published ? "Published" : "Draft"}</StatusPill>
                  <span aria-hidden className="text-ochre">→</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {user?.role !== "admin" && (
        <form onSubmit={create} className="card space-y-3 self-start">
          <h2 className="text-xl">New course</h2>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Title</span>
            <input className="input" required minLength={3} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Category</span>
            <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {["Data", "Databases", "Design", "General"].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Price (USD, 0 for free)</span>
            <input className="input" type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Description</span>
            <textarea className="textarea min-h-24" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          {error && <Notice kind="error">{error}</Notice>}
          <button className="btn" disabled={busy}>{busy ? "Creating…" : "Create draft"}</button>
        </form>
      )}
    </main>
  );
}
