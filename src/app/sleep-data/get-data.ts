import fs from "node:fs/promises";
import path from "node:path";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import type { ChartData, ChartSeries, SleepRecord } from "@/lib/types";

const PAGE_SIZE = 1000;

// The signed-in user's records from Supabase, oldest first. Row Level Security limits the rows to that user.
export async function getFromSupabase(supabase: SupabaseClient<Database>): Promise<SleepRecord[]> {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("sleep_records")
      // Only the columns the charts use, not user_id or created_at.
      .select(
        "start_date,total_usage,sleep_score,usage_score,ahi_score,mask_score,leak_score,ahi,mask_pair_count,leak_percentile",
      )
      .order("start_date")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }

  // Database rows are snake_case; SleepRecord uses the JSON files' camelCase names.
  return rows.map((row) => ({
    startDate: row.start_date,
    totalUsage: row.total_usage,
    sleepScore: row.sleep_score,
    usageScore: row.usage_score,
    ahiScore: row.ahi_score,
    maskScore: row.mask_score,
    leakScore: row.leak_score,
    ahi: row.ahi,
    maskPairCount: row.mask_pair_count,
    leakPercentile: row.leak_percentile,
  }));
}

// The owner's records from the JSON files, oldest first. Only the owner can reach this (see
// src/lib/data-source.ts). next.config.ts traces the files into the /sleep-data function on Vercel.
// The files already use SleepRecord's camelCase names (as written by scripts/process-data.mjs).
export async function getFromJson(): Promise<SleepRecord[]> {
  const dataDir = path.join(process.cwd(), "data", "monthlySleepRecords");
  const fileNames = (await fs.readdir(dataDir)).filter((name) => name.endsWith(".json")).sort();
  const files = await Promise.all(
    fileNames.map(async (fileName) => {
      const text = await fs.readFile(path.join(dataDir, fileName), "utf8");
      return JSON.parse(text) as SleepRecord[];
    }),
  );
  return files.flat().sort((a, b) => a.startDate.localeCompare(b.startDate));
}

// One series per chart from either source. Returns null when there are no records, so a
// signed-in user with no records gets an empty state instead of an error page.
export function toChartSeries(records: SleepRecord[]): ChartSeries | null {
  if (records.length === 0) return null;

  const series = (value: (record: SleepRecord) => number): ChartData[] =>
    records.map((record) => ({ date: new Date(record.startDate), value: value(record) }));

  return {
    oldestDate: records[0].startDate,
    newestDate: records[records.length - 1].startDate,
    events: series((r) => r.ahi),
    hours: series((r) => r.totalUsage),
    leak: series((r) => r.leakPercentile),
    mask: series((r) => r.maskPairCount),
    score: series((r) => r.sleepScore),
    scoreBreakdown: {
      usage: series((r) => r.usageScore),
      ahi: series((r) => r.ahiScore),
      mask: series((r) => r.maskScore),
      leak: series((r) => r.leakScore),
    },
  };
}
