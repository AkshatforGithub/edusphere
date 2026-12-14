"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { initials, roleHome, setCurrentUser, type DemoUser, type Role } from "@/lib/client";

const groups: { role: Role; label: string; desc: string }[] = [
  { role: "learner", label: "Learners", desc: "Take courses, quizzes and assignments" },
  { role: "author", label: "Course authors", desc: "Build courses, lessons and quizzes" },
  { role: "instructor", label: "Instructors", desc: "Teach and grade their own courses" },
  { role: "assessor", label: "Assessors", desc: "Grade submissions with rubrics" },
  { role: "admin", label: "Administrators", desc: "Platform analytics and certificates" },
];

export default function Login() {
  const router = useRouter();
  const [users, setUsers] = useState<DemoUser[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/users")
      .then((r) => r.json())
      .then((d) => (Array.isArray(d) ? setUsers(d) : setError("Could not load accounts")))
      .catch(() => setError("Could not load accounts"));
  }, []);

  function pick(u: DemoUser) {
    setCurrentUser(u);
    router.push(roleHome[u.role]);
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      <aside className="lg:w-[460px] bg-forest text-paper p-8 lg:p-14 flex flex-col gap-10 justify-between">
        <div className="font-serif text-2xl">
          Edu<span className="text-gold">Sphere</span>
        </div>
        <div className="space-y-5">
          <h1 className="text-4xl lg:text-5xl leading-[1.1] text-paper">Learn at your own pace, one lesson at a time.</h1>
          <p className="text-[#c9d8c9] text-lg leading-relaxed">
            Courses unlock in order, quizzes are graded on the server, and certificates are issued only when every
            requirement is met.
          </p>
        </div>
        <div className="flex gap-8 text-[#c9d8c9] text-sm">
          <div><div className="font-serif text-3xl text-gold">4</div>courses</div>
          <div><div className="font-serif text-3xl text-gold">14</div>lessons</div>
          <div><div className="font-serif text-3xl text-gold">5</div>roles</div>
        </div>
      </aside>
      <main className="flex-1 p-6 sm:p-8 lg:p-16 flex flex-col justify-center gap-7 max-w-4xl">
        <div>
          <h2 className="text-3xl mb-2">Choose who you are</h2>
          <p className="text-muted">Pick a demo account to continue. You can switch any time from the top bar.</p>
        </div>
        {error && <p role="alert" className="text-rust">{error}</p>}
        {!users.length && !error && <p className="text-muted animate-pulse">Loading accounts…</p>}
        {groups.map((g) => {
          const list = users.filter((u) => u.role === g.role);
          if (!list.length) return null;
          return (
            <section key={g.role} className="space-y-2.5">
              <div className="label">{g.label}</div>
              <div className="grid sm:grid-cols-2 gap-3">
                {list.map((u) => (
                  <button key={u.id} onClick={() => pick(u)}
                    className="flex items-center gap-3.5 p-4 rounded-2xl bg-card border border-line text-left hover:border-moss hover:shadow-sm transition cursor-pointer">
                    <span className="w-11 h-11 rounded-full bg-forest text-paper grid place-items-center font-semibold">{initials(u.name)}</span>
                    <span className="flex-1">
                      <span className="block font-semibold">{u.name}</span>
                      <span className="block text-sm text-muted">{g.desc}</span>
                    </span>
                    <span aria-hidden className="text-ochre text-lg">→</span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </main>
    </div>
  );
}
