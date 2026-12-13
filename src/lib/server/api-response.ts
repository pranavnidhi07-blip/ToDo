import crypto from "crypto";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function createCorrelationId(): string {
  return crypto.randomUUID();
}

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  extra?: {
    fields?: Record<string, string[]>;
    conflicts?: string[];
    correlationId?: string;
  }
) {
  const correlationId = extra?.correlationId ?? createCorrelationId();
  return NextResponse.json(
    {
      error: {
        code,
        message,
        correlationId,
        ...(extra?.fields ? { fields: extra.fields } : {}),
        ...(extra?.conflicts ? { conflicts: extra.conflicts } : {}),
      },
    },
    { status }
  );
}

export function validationErrorResponse(error: ZodError) {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_root";
    if (!fields[key]) fields[key] = [];
    fields[key].push(issue.message);
  }
  return jsonError(422, "VALIDATION_ERROR", "Input validation failed.", { fields });
}

export function unexpectedErrorResponse(context: string, err: unknown) {
  const correlationId = createCorrelationId();
  // Never log raw secrets or user note/task bodies; log structured correlation metadata only.
  const errName = err instanceof Error ? err.name : "UnknownError";
  console.error(JSON.stringify({ level: "error", context, correlationId, errName }));
  return jsonError(500, "INTERNAL_ERROR", "An unexpected error occurred.", { correlationId });
}
