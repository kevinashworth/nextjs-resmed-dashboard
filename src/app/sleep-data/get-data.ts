import fs from "node:fs/promises";
import path from "node:path";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { TAllData, TChartData, TSleepRecord } from "@/lib/data-types";
import type { Database } from "@/lib/supabase/database.types";

const PAGE_SIZE = 1000;

// The signed-in user's records from Supabase, oldest first. Row Level Security limits the rows to that user.
export async function getFromSupabase(supabase: SupabaseClient<Database>): Promise<TSleepRecord[]> {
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

  // Convert each database row (snake_case) to a TSleepRecord, computing the timestamp once here.
  return rows.map((row) => ({
    startDate: row.start_date,
    timestamp: new Date(row.start_date).getTime(),
    events: row.ahi,
    leak: row.leak_percentile,
    mask: row.mask_pair_count,
    score: row.sleep_score,
    hours: row.total_usage,
    usageScore: row.usage_score,
    ahiScore: row.ahi_score,
    maskScore: row.mask_score,
    leakScore: row.leak_score,
  }));
}

// One record in data/monthlySleepRecords/*.json (camelCase, as written by scripts/process-data.mjs).
type JsonSleepRecord = {
  startDate: string;
  totalUsage: number;
  sleepScore: number;
  usageScore: number;
  ahiScore: number;
  maskScore: number;
  leakScore: number;
  ahi: number;
  maskPairCount: number;
  leakPercentile: number;
};

// The owner's records from the JSON files, oldest first. Only the owner can reach this (see
// src/lib/data-source.ts). next.config.ts traces the files into the /sleep-data function on Vercel.
export async function getFromJson(): Promise<TSleepRecord[]> {
  const dataDir = path.join(process.cwd(), "data", "monthlySleepRecords");
  const fileNames = (await fs.readdir(dataDir)).filter((name) => name.endsWith(".json")).sort();
  const files = await Promise.all(
    fileNames.map(async (fileName) => {
      const text = await fs.readFile(path.join(dataDir, fileName), "utf8");
      return JSON.parse(text) as JsonSleepRecord[];
    }),
  );
  const records = files.flat().sort((a, b) => a.startDate.localeCompare(b.startDate));

  return records.map((record) => ({
    startDate: record.startDate,
    timestamp: new Date(record.startDate).getTime(),
    events: record.ahi,
    leak: record.leakPercentile,
    mask: record.maskPairCount,
    score: record.sleepScore,
    hours: record.totalUsage,
    usageScore: record.usageScore,
    ahiScore: record.ahiScore,
    maskScore: record.maskScore,
    leakScore: record.leakScore,
  }));
}

// Builds one series per chart from either source. Returns null when there are no records, so a
// signed-in user with no records gets an empty state instead of an error page.
export function toAllData(combinedData: TSleepRecord[]): TAllData | null {
  if (combinedData.length === 0) {
    return null;
  }

  const oldestDate = combinedData[0].startDate;
  const newestDate = combinedData[combinedData.length - 1].startDate;
  const totalDates = combinedData.length;

  const eventsData: TChartData[] = combinedData.map((item) => ({
    timestamp: item.timestamp,
    value: item.events,
  }));
  const leakData: TChartData[] = combinedData.map((item) => ({
    timestamp: item.timestamp,
    value: item.leak,
  }));
  const maskData: TChartData[] = combinedData.map((item) => ({
    timestamp: item.timestamp,
    value: item.mask,
  }));
  const scoreData: TChartData[] = combinedData.map((item) => ({
    timestamp: item.timestamp,
    value: item.score,
  }));
  const hoursData: TChartData[] = combinedData.map((item) => ({
    timestamp: item.timestamp,
    value: item.hours,
  }));

  // Score component series
  const usageData: TChartData[] = combinedData.map((item) => ({
    timestamp: item.timestamp,
    value: item.usageScore,
  }));
  const ahiScoreData: TChartData[] = combinedData.map((item) => ({
    timestamp: item.timestamp,
    value: item.ahiScore,
  }));
  const maskScoreData: TChartData[] = combinedData.map((item) => ({
    timestamp: item.timestamp,
    value: item.maskScore,
  }));
  const leakScoreData: TChartData[] = combinedData.map((item) => ({
    timestamp: item.timestamp,
    value: item.leakScore,
  }));
  const allData: TAllData = {
    events: eventsData,
    hours: hoursData,
    mask: maskData,
    leak: leakData,
    score: scoreData,
    // include score breakdown component series
    scoreBreakdown: {
      usage: usageData,
      ahi: ahiScoreData,
      mask: maskScoreData,
      leak: leakScoreData,
    },
    oldestDate,
    newestDate,
    totalDates,
  };

  return allData;
}
