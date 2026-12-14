"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/AppHeader";

type Verified = { code: string; issued_at: string; learner: string; course_title: string };

// public page: no demo user needed
export default function Verify() {
  const { code } = useParams<{ code: string }>();
  const [state, setState] = useState<{ data?: Verified; error?: string }>({});

  useEffect(() => {
    fetch(`/api/certificates/${encodeURIComponent(code)}`)
      .then(async (r) => {
        const d = await r.json();
        setState(r.ok ? { data: d } : { error: d?.error?.message ?? "Not found" });
      })
      .catch(() => setState({ error: "Could not check this code" }));
  }, [code]);

  return (
    <main className="min-h-[80vh] grid place-items-center p-6">
      <div className="w-full max-w-xl">
        {!state.data && !state.error && <p className="text-center text-muted animate-pulse">Checking…</p>}
        {state.error && (
          <div className="card text-center space-y-2">
            <h1 className="text-2xl">Not a valid certificate</h1>
            <p className="text-muted">{state.error}. Check the code <span className="font-mono">{code}</span> and try again.</p>
          </div>
        )}
        {state.data && (
          <div className="rounded-2xl bg-cream border-[6px] border-double border-[#d8be82] p-10 text-center space-y-4">
            <Logo />
            <div className="label">Certificate of completion</div>
            <p className="text-muted">This certifies that</p>
            <h1 className="text-4xl">{state.data.learner}</h1>
            <p className="text-muted">has completed every lesson, quiz and assignment of</p>
            <h2 className="text-2xl text-moss">{state.data.course_title}</h2>
            <p className="text-sm text-muted">
              Issued {new Date(state.data.issued_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} ·{" "}
              <span className="font-mono">{state.data.code}</span>
            </p>
            <p className="inline-flex items-center gap-2 pill bg-sage text-moss text-xs">✓ Verified by EduSphere</p>
          </div>
        )}
        <p className="text-center mt-6"><Link href="/" className="text-moss underline">EduSphere home</Link></p>
      </div>
    </main>
  );
}
