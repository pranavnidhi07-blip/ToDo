import { NextResponse } from "next/server";
import { getPublicEnv } from "@/lib/env";

export async function GET() {
  try {
    getPublicEnv();
    return NextResponse.json({ status: "ok", timestamp: new Date().toISOString() });
  } catch (err) {
    return NextResponse.json(
      {
        status: "misconfigured",
        message: err instanceof Error ? err.message : "Invalid configuration",
      },
      { status: 500 }
    );
  }
}
