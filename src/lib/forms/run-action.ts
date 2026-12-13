import "server-only";
import { notFound } from "next/navigation";
import { AppError } from "@/server/errors";

/** For simple (non-form-state) actions: map NOT_FOUND to a 404, everything else rethrows. */
export async function runOrNotFound<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") notFound();
    throw err;
  }
}
