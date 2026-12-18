"use client";

import { chartColors } from "@/lib/colors";

import type { ApexFormatterOpts, ApexOptions, PointAnnotations, YAxisAnnotations } from "apexcharts";

import type { ChartDataPoint, TabNames } from "@/lib/types";

export const LONG_RANGE_THRESHOLD = 365; // days; at or above this range, the chart defaults to area charts

// Annotation text and lines, in Tailwind's gray-400 like the Svelte app's.
const ANNOTATION_GRAY = "#99a1af";

// A mask leak above 24 L/min is large, so the Mask Seal chart draws a line there, as the Svelte app does.
const leakThreshold: YAxisAnnotations = {
  y: 24,
  borderColor: ANNOTATION_GRAY,
  strokeDashArray: 0,
  label: {
    text: "Threshold 24 L/min",
    borderWidth: 0,
    style: { background: "transparent", color: ANNOTATION_GRAY, fontSize: "12px" },
  },
};

// https://stackoverflow.com/a/35970186/7082724
function invertColor(hex: string) {
  if (hex.indexOf("#") === 0) {
    hex = hex.slice(1);
  }
  // convert 3-digit hex to 6-digits.
  if (hex.length === 3) {
    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  }
  if (hex.length !== 6) {
    throw new Error("Invalid HEX color.");
  }
  // invert color components
  const r = (255 - parseInt(hex.slice(0, 2), 16)).toString(16),
    g = (255 - parseInt(hex.slice(2, 4), 16)).toString(16),
    b = (255 - parseInt(hex.slice(4, 6), 16)).toString(16);
  // pad each with zeros and return
  return "#" + r.padStart(2, "0") + g.padStart(2, "0") + b.padStart(2, "0");
}

const yAxisOptionsBase: ApexOptions["yaxis"] = {
  axisTicks: { show: true },
  axisBorder: { show: true },
  labels: {
    formatter: function formatter(d: number) {
      return `${Math.floor(d)}`;
    },
  },
  min: 0,
};

const yAxisOptionsHours: ApexOptions["yaxis"] = {
  labels: {
    formatter: function (d: number) {
      return `${Math.floor(d / 30) / 2}`;
    },
  },
  max: (d: number) => (d < 600 ? 600 : Math.floor(d / 60) * 60),
  stepSize: 60,
  title: {
    text: "Hours",
  },
};

const yAxisOptionsLeak: ApexOptions["yaxis"] = {
  title: {
    text: "Leak (L/min)",
  },
};

const yAxisOptionsEvents: ApexOptions["yaxis"] = {
  labels: {
    formatter: function formatter(d: number) {
      return `${d}`;
    },
  },
  max: (d: number) => (d < 3 ? 3 : Math.floor(d)),
  title: {
    text: "Events",
  },
};

const yAxisOptionsMask: ApexOptions["yaxis"] = {
  title: {
    text: "On/Off",
  },
};

const yAxisOptionsScore: ApexOptions["yaxis"] = {
  max: 100,
  title: {
    text: "Score",
  },
};

const yAxisOptions = {
  hours: {
    ...yAxisOptionsBase,
    ...yAxisOptionsHours,
  },
  leak: {
    ...yAxisOptionsBase,
    ...yAxisOptionsLeak,
  },
  events: {
    ...yAxisOptionsBase,
    ...yAxisOptionsEvents,
  },
  mask: {
    ...yAxisOptionsBase,
    ...yAxisOptionsMask,
  },
  score: {
    ...yAxisOptionsBase,
    ...yAxisOptionsScore,
  },
  scoreBreakdown: {
    ...yAxisOptionsBase,
    ...yAxisOptionsScore,
  },
};

type TooltipRuntimeConfig = {
  chart?: { id?: string; stacked?: boolean };
  series?: Array<{ name?: string }>;
};

const chartIds: Record<TabNames, string> = {
  hours: "sleep-data-hours",
  leak: "sleep-data-leak",
  events: "sleep-data-events",
  mask: "sleep-data-mask",
  score: "sleep-data-score",
  scoreBreakdown: "sleep-data-score-breakdown",
};

function getTooltipSeriesContext(opts: ApexFormatterOpts) {
  // ApexCharts runtime exposes `opts.w.config`, but the published typings omit it.
  const config = (opts.w as { config?: TooltipRuntimeConfig }).config;
  const seriesName = config?.series?.[opts.seriesIndex]?.name ?? "";
  const isScoreBreakdownChart = config?.chart?.id === chartIds.scoreBreakdown;
  const isUsageHoursChart = config?.chart?.id === chartIds.hours;

  return { seriesName, isScoreBreakdownChart, isUsageHoursChart };
}

function formatTooltipYValue(value: number, opts?: ApexFormatterOpts): string {
  if (!opts) return `${value}`;

  const { seriesName, isScoreBreakdownChart, isUsageHoursChart } = getTooltipSeriesContext(opts);

  if (isScoreBreakdownChart && seriesName === "Usage") {
    return `${value}`;
  }

  if (isUsageHoursChart) {
    return (value / 60).toFixed(2);
  }

  if (seriesName === "Events" && !isScoreBreakdownChart) {
    return value.toFixed(2);
  }

  if (seriesName.includes("Moving Average")) {
    return value.toFixed(2);
  }

  return `${value}`;
}

export const options: ApexOptions = {
  chart: {
    animations: {
      enabled: false,
    },
    fontFamily: "Inter, sans-serif",
    dropShadow: {
      enabled: false,
    },
    toolbar: {
      show: false,
    },
  },
  legend: {
    show: false,
  },
  tooltip: {
    enabled: true,
    x: {
      format: "dd MMM yyyy",
    },
    y: {
      formatter: formatTooltipYValue,
    },
  },
  fill: {
    type: "solid",
  },
  dataLabels: {
    enabled: false,
  },
  stroke: {
    width: [0, 4],
  },
  grid: {
    show: true,
    strokeDashArray: 4,
    padding: {
      left: 2,
      right: 2,
      top: 0,
    },
  },
  xaxis: {
    type: "datetime",
    axisBorder: {
      show: false,
    },
    axisTicks: {
      show: true,
      color: "#666",
    },
    labels: {
      show: true,
      datetimeFormatter: {
        year: "yyyy",
        month: "MMM yyyy",
        day: "d MMM",
      },
    },
  },
};

// A dot and a "Moving Average" label on the last moving-average point, in the line's color, as the Svelte app has.
export function movingAverageMarker(point: ChartDataPoint, color: string): PointAnnotations {
  return {
    x: point.x,
    y: point.y,
    marker: { size: 3, fillColor: color, strokeColor: color, strokeWidth: 0 },
    label: {
      text: "Moving Average",
      textAnchor: "end",
      borderWidth: 0,
      style: { background: "transparent", color, fontSize: "12px" },
    },
  };
}

function getChartOptions(tab: TabNames): ApexOptions {
  // For the score breakdown we reuse the 'score' y-axis but enable stacked bars and legend
  const base: ApexOptions = {
    ...options,
    yaxis: yAxisOptions[tab],
  };

  if (tab === "scoreBreakdown") {
    return {
      ...base,
      chart: {
        ...base.chart,
        id: chartIds.scoreBreakdown,
        stacked: true,
      },
      // Ensure columns have no stroke and the moving average line has a visible stroke
      stroke: {
        width: [0, 0, 0, 0, 4],
      },
      legend: {
        ...base.legend,
        show: true,
      },
      plotOptions: {
        bar: {
          horizontal: false,
          columnWidth: "60%",
        },
      },
    };
  }

  return {
    ...base,
    chart: {
      ...base.chart,
      id: chartIds[tab],
    },
    ...(tab === "leak" ? { annotations: { yaxis: [leakThreshold] } } : {}),
  };
}

export const chartOptions: Record<TabNames, ApexOptions> = {
  hours: getChartOptions("hours"),
  leak: getChartOptions("leak"),
  events: getChartOptions("events"),
  mask: getChartOptions("mask"),
  score: getChartOptions("score"),
  scoreBreakdown: getChartOptions("scoreBreakdown"),
};

export const series: Record<TabNames, { name?: string; type: string; data: ChartDataPoint[]; color: string }[]> = {
  hours: [
    {
      name: "Usage Hours",
      type: "column",
      data: [],
      color: chartColors.hours,
    },
    {
      name: "Usage Hours Moving Average",
      type: "line",
      data: [],
      color: invertColor(chartColors.hours),
    },
  ],
  events: [
    {
      name: "Events",
      type: "column",
      data: [],
      color: chartColors.events,
    },
    {
      name: "Events Moving Average",
      type: "line",
      data: [],
      color: invertColor(chartColors.events),
    },
  ],
  leak: [
    {
      name: "Leak",
      type: "column",
      data: [],
      color: chartColors.leak,
    },
    {
      name: "Leak Moving Average",
      type: "line",
      data: [],
      color: invertColor(chartColors.leak),
    },
  ],
  mask: [
    {
      name: "Mask On/Off",
      type: "column",
      data: [],
      color: chartColors.mask,
    },
    {
      name: "Mask On/Off Moving Average",
      type: "line",
      data: [],
      color: invertColor(chartColors.mask),
    },
  ],
  score: [
    {
      name: "myAir Score",
      type: "column",
      data: [],
      color: chartColors.score,
    },
    {
      name: "myAir Score Moving Average",
      type: "line",
      data: [],
      color: invertColor(chartColors.score),
    },
  ],
  scoreBreakdown: [
    {
      name: "Usage",
      type: "column",
      data: [],
      color: chartColors.hours,
    },
    {
      name: "Events",
      type: "column",
      data: [],
      color: chartColors.events,
    },
    {
      name: "Mask On/Off",
      type: "column",
      data: [],
      color: chartColors.mask,
    },
    {
      name: "Mask Seal",
      type: "column",
      data: [],
      color: chartColors.leak,
    },
    {
      name: "myAir Score Moving Average",
      type: "line",
      data: [],
      color: invertColor(chartColors.score),
    },
  ],
};
