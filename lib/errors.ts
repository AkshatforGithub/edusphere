export class AppError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export const badRequest = (msg: string) => new AppError(400, "BAD_REQUEST", msg);
export const forbidden = (msg = "Not allowed") => new AppError(403, "FORBIDDEN", msg);
export const notFound = (msg = "Not found") => new AppError(404, "NOT_FOUND", msg);
export const conflict = (code: string, msg: string) => new AppError(409, code, msg);

export function handle<C>(fn: (req: Request, ctx: C) => Promise<unknown>) {
  return async (req: Request, ctx: C) => {
    try {
      const data = await fn(req, ctx);
      return Response.json(data ?? { ok: true });
    } catch (err) {
      if (err instanceof AppError) {
        return Response.json({ error: { code: err.code, message: err.message } }, { status: err.status });
      }
      console.error(err);
      return Response.json({ error: { code: "INTERNAL", message: "Something went wrong" } }, { status: 500 });
    }
  };
}
