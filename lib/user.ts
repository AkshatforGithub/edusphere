import { query } from "./db";
import { AppError, forbidden } from "./errors";

export type Role = "learner" | "instructor" | "author" | "assessor" | "admin";
export type User = { id: string; name: string; role: Role };

export async function currentUser(req: Request): Promise<User> {
  const id = req.headers.get("x-demo-user");
  if (!id) throw new AppError(401, "NO_USER", "Pick a demo user first");
  const [user] = await query<User>("SELECT id, name, role FROM users WHERE id = $1", [id]);
  if (!user) throw new AppError(401, "UNKNOWN_USER", "Unknown user");
  return user;
}

export function requireRole(user: User, ...roles: Role[]) {
  if (!roles.includes(user.role)) throw forbidden(`Only ${roles.join("/")} can do this`);
}

/** Staff who build courses. They may edit only courses they own; admins may edit any. */
export const BUILDERS: Role[] = ["author", "instructor", "admin"];
/** Staff who grade submissions. */
export const GRADERS: Role[] = ["assessor", "instructor", "admin"];
