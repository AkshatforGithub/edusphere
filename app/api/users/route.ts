import { query } from "@/lib/db";
import { handle } from "@/lib/errors";

// demo login: the list of accounts to pick from
export const GET = handle(async () =>
  query(
    `SELECT id, name, role FROM users ORDER BY
       array_position(ARRAY['learner','instructor','author','assessor','admin'], role), name`,
  ),
);
