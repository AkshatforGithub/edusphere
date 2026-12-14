import { readFileSync } from "node:fs";
import dotenv from "dotenv";
import type { User } from "@/lib/user";

dotenv.config({ path: [".env.local", ".env"], quiet: true });
export const hasDb = !!process.env.DATABASE_URL;

export async function resetDb() {
  const { pool } = await import("@/lib/db");
  for (const file of ["db/schema.sql", "db/seed.sql"]) await pool.query(readFileSync(file, "utf8"));
}

export const users = {
  alex: { id: "alex", name: "Alex Rivera", role: "learner" },
  sam: { id: "sam", name: "Sam Lee", role: "learner" },
  jo: { id: "jo", name: "Jo Bennett", role: "learner" },
  lin: { id: "lin", name: "Lin Park", role: "learner" },
  maya: { id: "maya", name: "Maya Chen", role: "instructor" },
  omar: { id: "omar", name: "Omar Haddad", role: "author" },
  grace: { id: "grace", name: "Grace Kim", role: "assessor" },
  admin: { id: "admin", name: "Dana Admin", role: "admin" },
} satisfies Record<string, User>;
