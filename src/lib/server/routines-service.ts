import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { expandTemplateOccurrences } from "@/lib/timezone/recurrence";
import {
  confirmRoutineBatchSchema,
  templateOccurrenceExceptionSchema,
} from "@/lib/validation/schemas";
import { DomainNotFoundError } from "@/lib/server/tasks-service";
import type { RoutineCatalogItem, ScheduleTemplateRecord } from "@/types/domain";

export type ConfirmRoutineBatchInput = z.infer<typeof confirmRoutineBatchSchema>;
export type TemplateOccurrenceExceptionInput = z.infer<
  typeof templateOccurrenceExceptionSchema
>;

export async function listRoutineCatalog(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("routine_templates_catalog")
    .select("*")
    .eq("is_published", true)
    .order("title", { ascending: true });

  if (error) throw error;
  return (data ?? []) as RoutineCatalogItem[];
}

export async function listUserScheduleTemplates(
  supabase: SupabaseClient,
  userId: string
) {
  const { data, error } = await supabase
    .from("schedule_templates")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as ScheduleTemplateRecord[];
}

function buildRruleString(weekdays: number[]): string {
  const codes = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
  const byday = weekdays
    .map((d) => codes[d])
    .filter(Boolean)
    .join(",");
  return byday ? `FREQ=WEEKLY;BYDAY=${byday}` : "FREQ=DAILY";
}

export async function confirmAndCreateRoutines(
  supabase: SupabaseClient,
  userId: string,
  input: ConfirmRoutineBatchInput
) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const insertRows = input.activities.map((a) => ({
    user_id: userId,
    title: a.title,
    domain: a.domain,
    category: a.category,
    recurrence_rule: buildRruleString(a.weekdays),
    weekdays: a.weekdays,
    local_start_time: a.local_start_time,
    local_end_time: a.local_end_time,
    timezone: a.timezone,
    active_from: a.active_from ?? todayStr,
    active_until: a.active_until ?? null,
    is_active: true,
    is_paused: false,
  }));

  const { data: createdTemplates, error } = await supabase
    .from("schedule_templates")
    .insert(insertRows)
    .select("*");

  if (error) throw error;
  const templates = (createdTemplates ?? []) as ScheduleTemplateRecord[];

  // Materialize next 14 days of occurrences idempotently via occurrence_key
  const horizonStart = new Date();
  const horizonEnd = new Date(Date.now() + 14 * 86400000);
  const entryRows = templates.flatMap((tpl) =>
    expandTemplateOccurrences(tpl, horizonStart, horizonEnd).map((occ) => ({
      user_id: userId,
      template_id: tpl.id,
      title: occ.title,
      kind: occ.kind,
      domain: occ.domain,
      starts_at: occ.starts_at,
      ends_at: occ.ends_at,
      timezone: occ.timezone,
      occurrence_key: occ.occurrence_key,
      source: "routine" as const,
      status: "scheduled" as const,
    }))
  );

  if (entryRows.length > 0) {
    const { error: occError } = await supabase
      .from("schedule_entries")
      .upsert(entryRows, {
        onConflict: "user_id,template_id,occurrence_key",
        ignoreDuplicates: true,
      });
    if (occError) throw occError;
  }

  return {
    templates,
    materialized_occurrences: entryRows.length,
  };
}

export async function toggleTemplatePause(
  supabase: SupabaseClient,
  userId: string,
  templateId: string,
  isPaused: boolean
) {
  const { data, error } = await supabase
    .from("schedule_templates")
    .update({ is_paused: isPaused })
    .eq("id", templateId)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new DomainNotFoundError("Schedule template not found.");
  return data as ScheduleTemplateRecord;
}

/**
 * Applies a single-occurrence exception (skip/reschedule/replace) without mutating the durable template (AC-04).
 */
export async function applyOccurrenceException(
  supabase: SupabaseClient,
  userId: string,
  templateId: string,
  input: TemplateOccurrenceExceptionInput
) {
  const { data: tpl, error: tplErr } = await supabase
    .from("schedule_templates")
    .select("*")
    .eq("id", templateId)
    .eq("user_id", userId)
    .maybeSingle();

  if (tplErr) throw tplErr;
  if (!tpl) throw new DomainNotFoundError("Schedule template not found.");

  const { data: existing } = await supabase
    .from("schedule_entries")
    .select("*")
    .eq("user_id", userId)
    .eq("template_id", templateId)
    .eq("occurrence_key", input.occurrence_key)
    .maybeSingle();

  if (input.action === "skip") {
    if (existing) {
      const { data: updated, error } = await supabase
        .from("schedule_entries")
        .update({ status: "skipped" })
        .eq("id", existing.id)
        .eq("user_id", userId)
        .select("*")
        .single();
      if (error) throw error;
      return updated;
    }

    const fallbackStart = `${input.occurrence_key}T${tpl.local_start_time}Z`;
    const fallbackEnd = `${input.occurrence_key}T${tpl.local_end_time}Z`;
    const { data: inserted, error } = await supabase
      .from("schedule_entries")
      .insert({
        user_id: userId,
        template_id: templateId,
        title: tpl.title,
        kind: "routine",
        domain: tpl.domain,
        starts_at: fallbackStart,
        ends_at: fallbackEnd,
        timezone: tpl.timezone,
        occurrence_key: input.occurrence_key,
        status: "skipped",
        source: "routine",
      })
      .select("*")
      .single();
    if (error) throw error;
    return inserted;
  }

  // reschedule or replace
  const nextStart = input.starts_at ?? existing?.starts_at;
  const nextEnd = input.ends_at ?? existing?.ends_at;
  if (!nextStart || !nextEnd) {
    throw new Error("starts_at and ends_at are required to reschedule or replace.");
  }

  if (existing) {
    const { data: updated, error } = await supabase
      .from("schedule_entries")
      .update({
        title: input.title ?? existing.title,
        starts_at: nextStart,
        ends_at: nextEnd,
        status: "scheduled",
      })
      .eq("id", existing.id)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error) throw error;
    return updated;
  }

  const { data: inserted, error } = await supabase
    .from("schedule_entries")
    .insert({
      user_id: userId,
      template_id: templateId,
      title: input.title ?? tpl.title,
      kind: "routine",
      domain: tpl.domain,
      starts_at: nextStart,
      ends_at: nextEnd,
      timezone: tpl.timezone,
      occurrence_key: input.occurrence_key,
      status: "scheduled",
      source: "routine",
    })
    .select("*")
    .single();

  if (error) throw error;
  return inserted;
}
