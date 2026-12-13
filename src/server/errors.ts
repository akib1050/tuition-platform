/** Domain errors thrown by services. UI layers translate them into messages or 404s. */
export class AppError extends Error {
  constructor(
    public readonly code: "NOT_FOUND" | "FORBIDDEN" | "CONFLICT" | "VALIDATION",
    message: string,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFoundError = (msg = "Not found") => new AppError("NOT_FOUND", msg);
export const forbiddenError = (msg = "You do not have permission to do that.") =>
  new AppError("FORBIDDEN", msg);
export const conflictError = (msg: string, fieldErrors?: Record<string, string[]>) =>
  new AppError("CONFLICT", msg, fieldErrors);
export const validationError = (fieldErrors: Record<string, string[]>) =>
  new AppError("VALIDATION", "Please fix the highlighted fields.", fieldErrors);
