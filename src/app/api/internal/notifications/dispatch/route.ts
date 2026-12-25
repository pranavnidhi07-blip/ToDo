import crypto from "crypto";
import { type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env";
import { dispatchDueNotifications } from "@/lib/notifications/push-service";
import { jsonError, jsonOk, unexpectedErrorResponse } from "@/lib/server/api-response";
import { checkRateLimit } from "@/lib/server/rate-limit";

function verifySchedulerSecret(request: NextRequest): boolean {
  const env = getServerEnv();
  if (!env.SCHEDULER_SECRET) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return false;

  const a = Buffer.from(token);
  const b = Buffer.from(env.SCHEDULER_SECRET);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function handleDispatch(request: NextRequest) {
  try {
    if (!verifySchedulerSecret(request)) {
      return jsonError(401, "UNAUTHORIZED_SCHEDULER", "Invalid scheduler credentials.");
    }

    const rl = checkRateLimit("internal-dispatch", 12, 60_000);
    if (!rl.allowed) {
      return jsonError(429, "RATE_LIMITED", "Dispatch rate limit exceeded.");
    }

    const summary = await dispatchDueNotifications(100);
    console.info(JSON.stringify({ level: "info", event: "notifications_dispatch", ...summary }));
    return jsonOk(summary);
  } catch (err) {
    return unexpectedErrorResponse("POST /api/internal/notifications/dispatch", err);
  }
}

export async function POST(request: NextRequest) {
  return handleDispatch(request);
}

export async function GET(request: NextRequest) {
  return handleDispatch(request);
}
