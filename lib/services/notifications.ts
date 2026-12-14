import { query } from "../db";
import type { User } from "../user";

export async function listNotifications(user: User) {
  return query<{ id: number; kind: string; message: string; read: boolean; created_at: string }>(
    "SELECT id, kind, message, read, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30",
    [user.id],
  );
}

export async function markAllRead(user: User) {
  const rows = await query("UPDATE notifications SET read = true WHERE user_id = $1 AND NOT read RETURNING id", [user.id]);
  return { marked: rows.length };
}
