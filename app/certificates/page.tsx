"use client";
import Link from "next/link";
import { Empty, ErrorBox, Loading } from "@/components/ui";
import { shortDate, useApi } from "@/lib/client";
import type { Certificate } from "@/lib/types";

export default function Certificates() {
  const certs = useApi<Certificate[]>("/api/certificates");
  return (
    <main className="page space-y-6">
      <div>
        <h1 className="text-3xl">Certificates</h1>
        <p className="text-muted mt-1">Issued by the platform when every requirement of a course is met. Anyone can verify the code.</p>
      </div>
      {certs.loading ? (
        <Loading />
      ) : certs.error ? (
        <ErrorBox message={certs.error} retry={certs.reload} />
      ) : !certs.data?.length ? (
        <Empty title="No certificates yet">Finish a course to earn your first one.</Empty>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {certs.data.map((c) => (
            <Link key={c.code} href={`/verify/${c.code}`} className="card bg-cream border-[#ecd9a8] p-8 text-center hover:shadow-sm">
              <div className="w-16 h-16 mx-auto mb-3 rounded-full border-[3px] border-double border-ochre grid place-items-center text-ochre font-serif text-2xl">✦</div>
              <div className="label">{c.category}</div>
              <h2 className="text-2xl my-2">{c.course_title}</h2>
              <p className="text-muted">Issued {shortDate(c.issued_at)} · Instructor {c.instructor}</p>
              <p className="font-mono text-sm mt-3 text-forest">{c.code}</p>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
