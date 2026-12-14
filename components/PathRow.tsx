import Link from "next/link";
import { StatusPill } from "./ui";

export default function PathRow({ status, title, href, meta }: { status: string; title: string; href: string; meta?: string }) {
  const locked = status === "locked";
  const dot =
    status === "done" ? "bg-sage text-moss" : status === "available" ? "bg-moss text-white" : status === "locked" ? "bg-line-soft text-muted" : "bg-[#f6e3c3] text-[#8a5a12]";
  const icon = status === "done" ? "✓" : status === "available" ? "▶" : status === "locked" ? "🔒" : "•";
  const inner = (
    <>
      <span className={`w-6 h-6 rounded-full grid place-items-center text-xs shrink-0 ${dot}`} aria-hidden>{icon}</span>
      <span className={`flex-1 ${status === "available" ? "font-semibold text-forest" : locked ? "text-[#a9a294]" : ""}`}>{title}</span>
      {meta && <span className="text-xs text-muted hidden sm:inline">{meta}</span>}
      {status !== "locked" && status !== "done" && <StatusPill status={status} />}
    </>
  );
  return (
    <li className="border-b border-dashed border-line last:border-0">
      {locked ? (
        <div className="flex items-center gap-3 px-6 py-3" aria-disabled>{inner}<span className="sr-only">(locked)</span></div>
      ) : (
        <Link href={href} className="flex items-center gap-3 px-6 py-3 hover:bg-paper-2">{inner}</Link>
      )}
    </li>
  );
}
