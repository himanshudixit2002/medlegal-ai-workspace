import { z } from "zod";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** Wraps a route handler so that every failure becomes a JSON `{ error }` response. */
export function route<Args extends unknown[]>(handler: (request: Request, ...args: Args) => Promise<Response>) {
  return async (request: Request, ...args: Args): Promise<Response> => {
    try {
      return await handler(request, ...args);
    } catch (error) {
      if (error instanceof HttpError) {
        return Response.json({ error: error.message, code: error.code }, { status: error.status });
      }
      console.error("Unhandled API error", error);
      return Response.json({ error: "Something went wrong on the server." }, { status: 500 });
    }
  };
}

/** Passes on messages raised by supabase/schema.sql and hides everything else. */
export function throwDatabaseError(error: { code?: string; message: string }): never {
  const status = { P0001: 409, P0002: 404, "42501": 403 }[error.code ?? ""];
  if (status) throw new HttpError(status, error.message);
  throw new Error(`Database error ${error.code ?? ""}: ${error.message}`);
}

export async function parseBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, z.prettifyError(parsed.error));
  return parsed.data;
}

export async function idFrom({ params }: { params: Promise<{ id: string }> }): Promise<string> {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) throw new HttpError(404, "Not found.");
  return id.data;
}
