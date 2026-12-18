import { NextResponse } from "next/server";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const errorJson = (message: string, status = 400, code?: string) => json({ error: message, code }, status);

/** Wraps a handler so unexpected errors never leak stack traces or secrets. */
export function safe<A extends unknown[]>(fn: (...a: A) => Promise<Response>) {
  return async (...a: A): Promise<Response> => {
    try {
      return await fn(...a);
    } catch (e) {
      console.error("[api]", (e as Error)?.message);
      return errorJson("Something went wrong. Please try again.", 500, "internal");
    }
  };
}
