import type { PoolClient } from "pg";
import { pool } from "./db";

type Db = Pick<PoolClient, "query">;

export async function audit(
  actorId: string | null,
  action: string,
  entity: string,
  entityId: string | number,
  detail: Record<string, unknown> = {},
  db: Db = pool,
) {
  await db.query(
    "INSERT INTO audit_log (actor_id, action, entity, entity_id, detail) VALUES ($1, $2, $3, $4, $5)",
    [actorId, action, entity, String(entityId), JSON.stringify(detail)],
  );
}

export async function notify(userId: string, kind: string, message: string, db: Db = pool) {
  await db.query("INSERT INTO notifications (user_id, kind, message) VALUES ($1, $2, $3)", [userId, kind, message]);
}
