"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, initials, roleLabel, setCurrentUser, useCurrentUser, type Role } from "@/lib/client";

const navByRole: Record<Role, [string, string][]> = {
  learner: [["/learn", "Dashboard"], ["/catalog", "Catalog"], ["/certificates", "Certificates"], ["/assistant", "Assistant"]],
  author: [["/studio", "My courses"], ["/catalog", "Catalog"]],
  instructor: [["/studio", "My courses"], ["/grading", "Grading"], ["/catalog", "Catalog"]],
  assessor: [["/grading", "Grading queue"], ["/catalog", "Catalog"]],
  admin: [["/admin", "Overview"], ["/studio", "Courses"], ["/grading", "Grading"]],
};

type Note = { id: number; kind: string; message: string; read: boolean; created_at: string };

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`font-serif text-[22px] font-semibold text-forest ${className}`}>
      Edu<span className="text-ochre">Sphere</span>
    </span>
  );
}

function Bell() {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    api<Note[]>("/api/notifications").then(setNotes).catch(() => setNotes([]));
  }, [pathname]);

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const unread = notes.filter((n) => !n.read).length;
  async function toggle() {
    setOpen(!open);
    if (!open && unread) {
      await api("/api/notifications/read", { method: "POST" }).catch(() => null);
      setNotes((ns) => ns.map((n) => ({ ...n, read: true })));
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button onClick={toggle} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open}
        className="relative w-10 h-10 rounded-full border border-line grid place-items-center hover:bg-paper text-forest">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && <span className="absolute -top-1 -right-1 bg-rust text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] grid place-items-center px-1">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] card p-0 shadow-lg z-30">
          <div className="px-5 py-3 border-b border-line font-serif text-base text-forest-dark">Notifications</div>
          {notes.length === 0 ? (
            <p className="px-5 py-6 text-muted">Nothing yet.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {notes.map((n) => (
                <li key={n.id} className="px-5 py-3 border-b border-line-soft last:border-0">
                  <div className="text-ink">{n.message}</div>
                  <div className="text-xs text-muted mt-0.5">{new Date(n.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useCurrentUser();
  const isPublic = pathname === "/" || pathname.startsWith("/verify");

  useEffect(() => {
    if (!isPublic && user === null) router.replace("/");
  }, [isPublic, user, router]);

  if (pathname === "/" || !user) return null;

  function switchUser() {
    setCurrentUser(null);
    router.push("/");
  }

  const nav = navByRole[user.role];
  return (
    <header className="bg-paper-2 border-b border-line">
      <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center gap-4 md:gap-8">
        <Link href={nav[0][0]} className="shrink-0"><Logo /></Link>
        <nav className="hidden md:flex gap-7 text-[14px]" aria-label="Main">
          {nav.map(([href, label]) => {
            const active = pathname.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={active ? "text-forest font-semibold border-b-2 border-forest pb-1" : "text-[#6b665b] hover:text-forest pb-1 border-b-2 border-transparent"}>
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="flex-1" />
        <Bell />
        <button onClick={switchUser} title="Switch user" className="flex items-center gap-2.5 rounded-full hover:bg-paper pl-1 pr-1 md:pr-3 py-1">
          <span className="w-9 h-9 rounded-full bg-forest text-paper grid place-items-center font-semibold text-sm">{initials(user.name)}</span>
          <span className="hidden md:flex flex-col leading-tight text-left">
            <span className="text-sm font-semibold">{user.name}</span>
            <span className="text-xs text-muted">{roleLabel[user.role]} · Switch</span>
          </span>
        </button>
      </div>
      <nav className="md:hidden flex gap-5 px-4 pb-2.5 overflow-x-auto text-sm" aria-label="Main">
        {nav.map(([href, label]) => (
          <Link key={href} href={href} className={pathname.startsWith(href) ? "text-forest font-semibold" : "text-muted"}>{label}</Link>
        ))}
      </nav>
    </header>
  );
}
