import Link from "next/link";
import type { ReactNode } from "react";

const pillStyles: Record<string, string> = {
  done: "bg-sage text-moss",
  passed: "bg-sage text-moss",
  certified: "bg-sage text-moss",
  graded: "bg-sage text-moss",
  available: "bg-[#f6e3c3] text-[#8a5a12]",
  submitted: "bg-[#e7ecf5] text-[#3b5b8c]",
  failed: "bg-[#f6dcd5] text-rust",
  locked: "bg-line-soft text-muted",
  draft: "bg-line-soft text-muted",
  published: "bg-sage text-moss",
  risk: "bg-[#f6dcd5] text-rust",
};

const pillText: Record<string, string> = {
  done: "Done",
  available: "In progress",
  submitted: "Awaiting grade",
  failed: "Resubmit",
  locked: "Locked",
};

export function StatusPill({ status, children }: { status: string; children?: ReactNode }) {
  return <span className={`pill ${pillStyles[status] ?? pillStyles.locked}`}>{children ?? pillText[status] ?? status}</span>;
}

export function Ring({ percent, size = 110, dark = true }: { percent: number; size?: number; dark?: boolean }) {
  const inner = size * 0.76;
  return (
    <div
      role="img"
      aria-label={`${percent}% complete`}
      className="rounded-full grid place-items-center shrink-0"
      style={{ width: size, height: size, background: `conic-gradient(#e9c46a ${percent}%, ${dark ? "rgba(255,255,255,.15)" : "#eee6d4"} 0)` }}
    >
      <div
        className={`rounded-full grid place-items-center font-serif ${dark ? "bg-forest text-paper" : "bg-card text-forest-dark"}`}
        style={{ width: inner, height: inner, fontSize: size * 0.22 }}
      >
        {percent}%
      </div>
    </div>
  );
}

export function Bar({ percent }: { percent: number }) {
  return (
    <div className="bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <p className="text-muted py-10 text-center animate-pulse">{label}</p>;
}

export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div role="alert" className="card border-rust/40 bg-[#fbeee9] text-rust flex items-center justify-between gap-4">
      <span>{message}</span>
      {retry && <button className="btn-light" onClick={retry}>Try again</button>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card text-center py-10">
      <h3 className="text-lg mb-1">{title}</h3>
      <div className="text-muted">{children}</div>
    </div>
  );
}

export function Notice({ kind, children }: { kind: "ok" | "error"; children: ReactNode }) {
  return (
    <p role={kind === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-2.5 text-sm ${kind === "ok" ? "bg-sage text-moss" : "bg-[#fbeee9] text-rust"}`}>
      {children}
    </p>
  );
}

export function Crumbs({ items }: { items: [string, string?][] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-muted mb-4 flex flex-wrap gap-1.5">
      {items.map(([label, href], i) => (
        <span key={i} className="flex gap-1.5">
          {i > 0 && <span aria-hidden>›</span>}
          {href ? <Link href={href} className="hover:text-forest underline-offset-2 hover:underline">{label}</Link> : <span className="text-ink">{label}</span>}
        </span>
      ))}
    </nav>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="card p-5">
      <div className="label">{label}</div>
      <div className="font-serif text-3xl text-forest-dark mt-1.5">{value}</div>
      {hint && <div className="text-xs text-muted mt-1">{hint}</div>}
    </div>
  );
}
