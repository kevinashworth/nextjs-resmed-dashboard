// The same names as svelte-resmed-dashboard's src/lib/types.ts.

// One night, with the JSON files' camelCase names. Supabase rows are mapped to this shape.
export interface SleepRecord {
  ahi: number; // EVENTS (shown as events/hr)
  ahiScore: number;
  leakPercentile: number; // MASK SEAL (shown as L/min)
  leakScore: number;
  maskPairCount: number; // MASK ON/OFF (shown as times)
  maskScore: number;
  sleepScore: number; // MYAIR SCORE (shown as /100)
  startDate: string;
  totalUsage: number; // USAGE HOURS (minutes, shown as hrs and mins)
  usageScore: number;
}

export interface ChartData {
  date: Date;
  value: number;
}

// One series per chart, oldest first. The dates are YYYY-MM-DD.
export interface ChartSeries {
  oldestDate: string;
  newestDate: string;
  events: ChartData[];
  hours: ChartData[];
  leak: ChartData[];
  mask: ChartData[];
  score: ChartData[];
  // The four components of the myAir score, stacked on the Breakdown tab.
  scoreBreakdown: {
    usage: ChartData[];
    ahi: ChartData[];
    mask: ChartData[];
    leak: ChartData[];
  };
}

// An ApexCharts point: x is a timestamp in milliseconds.
export interface ChartDataPoint {
  x: number;
  y: number;
}

export type TabNames = "events" | "hours" | "leak" | "mask" | "score" | "scoreBreakdown";

export type SelectedPresets =
  | "last30"
  | "last60"
  | "last90"
  | "last180"
  | "last365"
  | "lastMonth"
  | "lastYear"
  | "thisMonth"
  | "thisYear"
  | "allTime"
  | "custom";

// The date range and tab, saved to localStorage (src/lib/storage.ts).
export type ChartControls = {
  startDate: string;
  endDate: string;
  selectedPreset: SelectedPresets;
  currentTab: TabNames;
};
