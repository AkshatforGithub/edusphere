"use client";
import { useRef, useState } from "react";
import { api, money } from "@/lib/client";
import type { Course } from "@/lib/types";
import { Notice } from "./ui";

/** Free courses enroll in one click; paid courses open a sandbox checkout. */
export default function EnrollButton({ course, onEnrolled }: { course: Course; onEnrolled: () => void }) {
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState("4242 4242 4242 4242");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // one key per checkout, reused on retries so a double click cannot charge twice
  const key = useRef<string | null>(null);

  async function enroll() {
    setBusy(true);
    setError("");
    try {
      if (course.price_cents > 0) {
        key.current ??= crypto.randomUUID();
        await api(`/api/courses/${course.id}/enroll`, { method: "POST", body: JSON.stringify({ card, idempotency_key: key.current }) });
      } else {
        await api(`/api/courses/${course.id}/enroll`, { method: "POST", body: "{}" });
      }
      onEnrolled();
    } catch (e) {
      // a declined card is final for that key; the next try gets a new one
      key.current = null;
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (course.price_cents === 0) {
    return (
      <div className="space-y-2">
        <button className="btn" onClick={enroll} disabled={busy}>{busy ? "Enrolling…" : "Enroll for free"}</button>
        {error && <Notice kind="error">{error}</Notice>}
      </div>
    );
  }

  if (!open) return <button className="btn" onClick={() => setOpen(true)}>Enroll · {money(course.price_cents)}</button>;

  return (
    <form className="card space-y-3 max-w-sm" onSubmit={(e) => { e.preventDefault(); enroll(); }}>
      <div className="flex justify-between items-baseline">
        <h4 className="text-lg">Checkout</h4>
        <span className="font-serif text-xl text-forest">{money(course.price_cents)}</span>
      </div>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Card number</span>
        <input className="input font-mono" value={card} onChange={(e) => setCard(e.target.value)} inputMode="numeric" autoComplete="off" />
      </label>
      <p className="text-xs text-muted">Sandbox payments: any card works, cards ending in 0002 are declined.</p>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="flex gap-2">
        <button className="btn" disabled={busy}>{busy ? "Paying…" : "Pay and enroll"}</button>
        <button type="button" className="btn-light" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
