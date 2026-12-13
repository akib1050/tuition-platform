import { AppError } from "@/server/errors";

export interface FormState {
  formError?: string;
  fieldErrors?: Record<string, string[]>;
  values?: Record<string, string>;
  success?: string;
}

/** Map a thrown service error to form state; rethrow anything unexpected. */
export function toFormState(err: unknown, values: Record<string, string>): FormState {
  if (err instanceof AppError) {
    return { formError: err.message, fieldErrors: err.fieldErrors, values };
  }
  throw err;
}

export function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string" && !k.startsWith("$")) out[k] = v;
  return out;
}
