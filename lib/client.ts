"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

export type Role = "learner" | "instructor" | "author" | "assessor" | "admin";
export type DemoUser = { id: string; name: string; role: Role };

const USER_KEY = "demo-user";
const EVENT = "demo-user-change";

function read(): string | null {
  return typeof window === "undefined" ? null : localStorage.getItem(USER_KEY);
}

export function getUserId(): string {
  const raw = read();
  if (!raw) return "";
  try {
    return (JSON.parse(raw) as DemoUser).id;
  } catch {
    return "";
  }
}

export function setCurrentUser(user: DemoUser | null) {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

// undefined before hydration, null when nobody is picked
export function useCurrentUser(): DemoUser | null | undefined {
  const raw = useSyncExternalStore(subscribe, read, () => undefined as unknown as string | null);
  if (raw === undefined) return undefined;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DemoUser;
  } catch {
    return null;
  }
}

export const roleHome: Record<Role, string> = {
  learner: "/learn",
  instructor: "/studio",
  author: "/studio",
  assessor: "/grading",
  admin: "/admin",
};

export const roleLabel: Record<Role, string> = {
  learner: "Learner",
  instructor: "Instructor",
  author: "Course author",
  assessor: "Assessor",
  admin: "Administrator",
};

export function initials(name: string) {
  return name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", "x-demo-user": getUserId(), ...(init.headers ?? {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? "ERROR", data?.error?.message ?? `Request failed (${res.status})`);
  return data as T;
}

/** Small fetch hook: data, error, loading and a reload function. */
export function useApi<T>(path: string | null) {
  // remember which path the data belongs to, so a new path counts as loading right away
  const [state, setState] = useState<{ key: string | null; data?: T; error?: string }>({ key: null });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    api<T>(path)
      .then((data) => alive && setState({ key: path, data }))
      .catch((e: Error) => alive && setState({ key: path, error: e.message }));
    return () => {
      alive = false;
    };
  }, [path, tick]);
  const fresh = state.key === path;
  return {
    data: fresh ? state.data : undefined,
    error: fresh ? state.error : undefined,
    loading: !!path && !fresh,
    reload,
  };
}

export const money = (cents: number) => (cents ? `$${(cents / 100).toFixed(2)}` : "Free");

export function shortDate(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function dueLabel(iso: string | null) {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (ms < 0) return "Past due";
  const d = Math.ceil(ms / 86_400_000);
  return d <= 1 ? "Due tomorrow" : `Due in ${d} days`;
}
