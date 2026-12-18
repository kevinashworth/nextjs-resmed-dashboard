"use client";

import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent } from "react";

import dynamic from "next/dynamic";
const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });
import { AutoSizer } from "react-virtualized-auto-sizer";

import SegmentedToggle from "@/components/SegmentedToggle";
import Select from "@/components/Select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LONG_RANGE_THRESHOLD } from "@/lib/constants";
import { presetRange } from "@/lib/date-range";
import { movingAverage } from "@/lib/moving-average";
import { getChartControls, saveChartControls } from "@/lib/storage";

import { chartOptions, movingAverageMarker, series } from "./chart-constants";
import MyTabTriggerTitle from "./my-tab-trigger-title";

import type { ApexOptions } from "apexcharts";

import type { DataSource } from "@/lib/data-source";
import type { ChartData, ChartSeries, SelectedPresets, TabNames } from "@/lib/types";

const INITIAL_STARTDATE_DAYS_AGO = 90; // 30, 60, 90, 180, 365
const INITIAL_SELECTED_PRESET = ("last" + INITIAL_STARTDATE_DAYS_AGO) as SelectedPresets;
const INITIAL_TAB: TabNames = "score";

// A shadow at rest and, on focus, the accent ring SegmentedToggle uses. It's focus:, not focus-visible:, because
// Safari focuses the month/day/year fields inside a date input and then doesn't match :focus-visible on the input.
// Browsers treat every focus of a date input as keyboard focus anyway, so the ring shows on click elsewhere too.
const dateInputClass =
  "rounded border-gray-300 text-sm shadow-sm focus:shadow-none focus:ring-2 focus:ring-accent-600 focus:ring-offset-2 focus:outline-none";

// Keeps a YYYY-MM-DD date within [min, max]. ISO dates compare correctly as strings.
const clampDate = (date: string, min: string, max: string) => (date < min ? min : date > max ? max : date);

// Whole days from one YYYY-MM-DD date to another.
const daysBetween = (start: string, end: string) =>
  Math.round((new Date(end).getTime() - new Date(start).getTime()) / (24 * 60 * 60 * 1000));

// `actions` is rendered by the server page and shown at the right end of the controls row.
// `sourceToggle` is the owner's Supabase/JSON switch, or null when it's not available.
// `showOwnerName` is false for the demo user, so the heading doesn't include the owner's name.
function PageContent({
  data,
  dataSource = "supabase",
  sourceToggle,
  actions,
  showOwnerName = true,
}: {
  data: ChartSeries;
  dataSource?: DataSource;
  sourceToggle?: React.ReactNode;
  actions?: React.ReactNode;
  showOwnerName?: boolean;
}) {
  const [selectedPreset, setSelectedPreset] = useState<SelectedPresets>(INITIAL_SELECTED_PRESET);
  const [startDate, setStartDate] = useState(
    () => presetRange(INITIAL_SELECTED_PRESET, data.oldestDate, data.newestDate)?.startDate ?? data.oldestDate,
  );
  const [endDate, setEndDate] = useState(data.newestDate);
  const [useColumnsOverride, setUseColumnsOverride] = useState(() => INITIAL_STARTDATE_DAYS_AGO < LONG_RANGE_THRESHOLD);
  const [currentTab, setCurrentTab] = useState<TabNames>(INITIAL_TAB);

  // Switching the data source re-renders this component with new data but keeps the controls. The other
  // source can cover different dates, so clamp the range to it (adjusting state during render, as in
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes).
  const [bounds, setBounds] = useState({ oldest: data.oldestDate, newest: data.newestDate });
  if (bounds.oldest !== data.oldestDate || bounds.newest !== data.newestDate) {
    setBounds({ oldest: data.oldestDate, newest: data.newestDate });
    setStartDate(clampDate(startDate, data.oldestDate, data.newestDate));
    setEndDate(clampDate(endDate, data.oldestDate, data.newestDate));
  }
  // The date range and tab are saved to localStorage, as in the Svelte app. The server render can't read it, so
  // restore once after mounting, then save on every change. The counterpart of the Svelte app's onMount and $effect.
  const [controlsRestored, setControlsRestored] = useState(false);
  useEffect(() => {
    if (controlsRestored) return;
    const stored = getChartControls();
    if (stored) {
      // Recompute preset ranges so they move forward when newer data arrives.
      const range = presetRange(stored.selectedPreset, data.oldestDate, data.newestDate) ?? stored;
      setSelectedPreset(stored.selectedPreset);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
      setCurrentTab(stored.currentTab);
      setUseColumnsOverride(daysBetween(range.startDate, range.endDate) < LONG_RANGE_THRESHOLD);
    }
    setControlsRestored(true);
  }, [controlsRestored, data.oldestDate, data.newestDate]);

  useEffect(() => {
    if (!controlsRestored) return;
    saveChartControls({ startDate, endDate, selectedPreset, currentTab });
  }, [controlsRestored, startDate, endDate, selectedPreset, currentTab]);

  const startTs = new Date(startDate).getTime();
  const endTs = new Date(endDate).getTime();

  const isLongRange = daysBetween(startDate, endDate) >= LONG_RANGE_THRESHOLD;

  function toggleColumn() {
    setUseColumnsOverride((prev) => !prev);
  }

  function resetColumnsForRange(start: string, end: string) {
    setUseColumnsOverride(daysBetween(start, end) < LONG_RANGE_THRESHOLD);
  }

  function renderTabChart(tab: TabNames, height: number, width: number) {
    if (currentTab !== tab) return null;

    return (
      <Chart key={tab} options={dynamicChartOptions[tab]} series={chartSeries[tab]} height={height} width={width} />
    );
  }

  const filteredData = useMemo(() => {
    const timestampFilter = (point: ChartData): boolean => {
      const ts = point.date.getTime();
      return ts >= startTs && ts <= endTs;
    };

    return {
      events: data.events.filter(timestampFilter),
      hours: data.hours.filter(timestampFilter),
      leak: data.leak.filter(timestampFilter),
      mask: data.mask.filter(timestampFilter),
      score: data.score.filter(timestampFilter),
      scoreBreakdown: {
        usage: data.scoreBreakdown.usage.filter(timestampFilter),
        ahi: data.scoreBreakdown.ahi.filter(timestampFilter),
        mask: data.scoreBreakdown.mask.filter(timestampFilter),
        leak: data.scoreBreakdown.leak.filter(timestampFilter),
      },
    };
  }, [data, startTs, endTs]);

  const chartSeries = useMemo(() => {
    const typeFor = (tab: TabNames) => {
      if (useColumnsOverride && tab === currentTab) return "column";
      return "area";
    };

    const xy = (data: ChartData[]) => data.map((p) => ({ x: p.date.getTime(), y: p.value }));

    return {
      hours: [
        { ...series.hours[0], type: typeFor("hours"), data: xy(filteredData.hours) },
        { ...series.hours[1], data: xy(movingAverage(filteredData.hours, 7)) },
      ],
      leak: [
        { ...series.leak[0], type: typeFor("leak"), data: xy(filteredData.leak) },
        { ...series.leak[1], data: xy(movingAverage(filteredData.leak, 7)) },
      ],
      events: [
        { ...series.events[0], type: typeFor("events"), data: xy(filteredData.events) },
        { ...series.events[1], data: xy(movingAverage(filteredData.events, 7)) },
      ],
      mask: [
        { ...series.mask[0], type: typeFor("mask"), data: xy(filteredData.mask) },
        { ...series.mask[1], data: xy(movingAverage(filteredData.mask, 7)) },
      ],
      score: [
        { ...series.score[0], type: typeFor("score"), data: xy(filteredData.score) },
        { ...series.score[1], data: xy(movingAverage(filteredData.score, 7)) },
      ],
      scoreBreakdown: [
        { ...series.scoreBreakdown[0], type: typeFor("scoreBreakdown"), data: xy(filteredData.scoreBreakdown.usage) },
        { ...series.scoreBreakdown[1], type: typeFor("scoreBreakdown"), data: xy(filteredData.scoreBreakdown.ahi) },
        { ...series.scoreBreakdown[2], type: typeFor("scoreBreakdown"), data: xy(filteredData.scoreBreakdown.mask) },
        { ...series.scoreBreakdown[3], type: typeFor("scoreBreakdown"), data: xy(filteredData.scoreBreakdown.leak) },
        { ...series.scoreBreakdown[4], data: xy(movingAverage(filteredData.score, 7)) },
      ],
    };
  }, [filteredData, useColumnsOverride, currentTab]);

  // Each chart's options, plus a marker on the last moving-average point, as the Svelte app has. The moving
  // average is the last series of every chart.
  const dynamicChartOptions: Record<TabNames, ApexOptions> = useMemo(() => {
    const getOpts = (key: TabNames): ApexOptions => {
      const opts = chartOptions[key];
      const movingAverageSeries = chartSeries[key].at(-1);
      const lastPoint = movingAverageSeries?.data.at(-1);
      return {
        ...opts,
        ...(key === "scoreBreakdown" ? { chart: { ...opts.chart, stackOnlyBar: false } } : {}),
        annotations: {
          ...opts.annotations,
          points: lastPoint && movingAverageSeries ? [movingAverageMarker(lastPoint, movingAverageSeries.color)] : [],
        },
      };
    };

    return {
      hours: getOpts("hours"),
      leak: getOpts("leak"),
      events: getOpts("events"),
      mask: getOpts("mask"),
      score: getOpts("score"),
      scoreBreakdown: getOpts("scoreBreakdown"),
    };
  }, [chartSeries]);

  function handlePresetChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextPreset = event.target.value as SelectedPresets;
    setSelectedPreset(nextPreset);

    const range = presetRange(nextPreset, data.oldestDate, data.newestDate);
    if (!range) return; // "custom": the user picks the dates
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    resetColumnsForRange(range.startDate, range.endDate);
  }

  function handleStartDateChange(event: ChangeEvent<HTMLInputElement>) {
    setSelectedPreset("custom");
    setStartDate(event.target.value);
    resetColumnsForRange(event.target.value, endDate);
  }

  function handleEndDateChange(event: ChangeEvent<HTMLInputElement>) {
    setSelectedPreset("custom");
    setEndDate(event.target.value);
    resetColumnsForRange(startDate, event.target.value);
  }

  return (
    <div>
      {/* <!-- Date Range Controls --> */}
      <div className="mb-6 rounded-lg p-4">
        <h1 className="mb-4 text-xl font-bold text-accent-500">
          {showOwnerName ? "Kevin’s " : null}
          <span className="text-accent-600">
            Resmed <span className="font-normal">my</span>Air
          </span>{" "}
          Sleep Data
          {dataSource === "json" ? (
            <span className="ml-2 rounded bg-accent-100 px-1.5 py-0.5 align-middle text-xs font-semibold text-accent-700">
              JSON
            </span>
          ) : null}
        </h1>
        <div className="flex flex-row items-start gap-4">
          <Select
            id="preset-range"
            name="Date Range"
            autoComplete="off"
            value={selectedPreset}
            onChange={handlePresetChange}
            selectClassName="min-w-[180px]"
          >
            <option value="last30">Last 30 Days</option>
            <option value="last60">Last 60 Days</option>
            <option value="last90">Last 90 Days</option>
            <option value="last180">Last 180 Days</option>
            <option value="last365">Last 365 Days</option>
            <option value="lastMonth">Last Calendar Month</option>
            <option value="lastYear">Last Calendar Year</option>
            <option value="thisMonth">This Calendar Month</option>
            <option value="thisYear">This Calendar Year</option>
            <option value="allTime">All Days</option>
            <option value="custom">Custom Range →</option>
          </Select>
          <div className="flex items-center gap-3">
            <label htmlFor="start-date" className="text-sm font-medium whitespace-nowrap text-gray-700">
              Start Date
            </label>
            <input
              type="date"
              id="start-date"
              autoComplete="off"
              className={dateInputClass}
              value={startDate}
              onChange={handleStartDateChange}
              min={data.oldestDate}
              max={data.newestDate}
            />
          </div>
          <div className="flex items-center gap-3">
            <label htmlFor="end-date" className="text-sm font-medium whitespace-nowrap text-gray-700">
              End Date
            </label>
            <input
              type="date"
              id="end-date"
              autoComplete="off"
              className={dateInputClass}
              value={endDate}
              onChange={handleEndDateChange}
              min={data.oldestDate}
              max={data.newestDate}
            />
          </div>
          <SegmentedToggle
            label="Chart Type"
            options={[
              { label: "Area", value: "area" },
              { label: "Columns", value: "columns" },
            ]}
            value={useColumnsOverride ? "columns" : "area"}
            onChange={() => toggleColumn()}
          />
          {/* The data source toggle and sign out sit together at the right end of the row. */}
          {sourceToggle || actions ? (
            <div className="ml-auto flex items-center gap-4">
              {sourceToggle}
              {actions}
            </div>
          ) : null}
        </div>
      </div>

      <div className="h-[60vh] w-full pr-8 2xl:h-[65vh] 3xl:h-[70vh]">
        <AutoSizer
          renderProp={({ height, width }) => (
            <div>
              <Tabs
                value={currentTab}
                onValueChange={(v) => {
                  setCurrentTab(v as TabNames);
                  if (isLongRange) setUseColumnsOverride(!isLongRange);
                }}
              >
                <div className="pl-10">
                  <TabsList>
                    <TabsTrigger
                      value="hours"
                      className="rounded-t-2xl transition-transform duration-100 hover:border-gray-300 hover:bg-gray-50/50 focus-visible:outline-hours active:scale-90 active:bg-gray-100/50 data-[state=active]:border-b-2 data-[state=active]:border-hours/80 data-[state=active]:p-4"
                    >
                      <MyTabTriggerTitle name="hours" title="Usage Hours" />
                    </TabsTrigger>
                    <TabsTrigger
                      value="leak"
                      className="rounded-t-2xl transition-transform duration-100 hover:border-gray-300 hover:bg-gray-50/50 focus-visible:outline-leak active:scale-90 active:bg-gray-100/50 data-[state=active]:border-b-2 data-[state=active]:border-leak/80 data-[state=active]:p-4"
                    >
                      <MyTabTriggerTitle name="leak" title="Mask Seal" />
                    </TabsTrigger>
                    <TabsTrigger
                      value="events"
                      className="rounded-t-2xl transition-transform duration-100 hover:border-gray-300 hover:bg-gray-50/50 focus-visible:outline-events active:scale-90 active:bg-gray-100/50 data-[state=active]:border-b-2 data-[state=active]:border-events/80 data-[state=active]:p-4"
                    >
                      <MyTabTriggerTitle name="events" title="Events" />
                    </TabsTrigger>
                    <TabsTrigger
                      value="mask"
                      className="rounded-t-2xl transition-transform duration-100 hover:border-gray-300 hover:bg-gray-50/50 focus-visible:outline-mask active:scale-90 active:bg-gray-100/50 data-[state=active]:border-b-2 data-[state=active]:border-mask/80 data-[state=active]:p-4"
                    >
                      <MyTabTriggerTitle name="mask" title="Mask On/Off" />
                    </TabsTrigger>
                    <TabsTrigger
                      value="score"
                      className="rounded-t-2xl transition-transform duration-100 hover:border-gray-300 hover:bg-gray-50/50 focus-visible:outline-score active:scale-90 active:bg-gray-100/50 data-[state=active]:border-b-2 data-[state=active]:border-score/80 data-[state=active]:p-4"
                    >
                      <MyTabTriggerTitle name="score" title="myAir Score" />
                    </TabsTrigger>
                    <TabsTrigger
                      value="scoreBreakdown"
                      className="rounded-t-2xl transition-transform duration-100 hover:border-gray-300 hover:bg-gray-50/50 focus-visible:outline-score active:scale-90 active:bg-gray-100/50 data-[state=active]:border-b-2 data-[state=active]:border-score/80 data-[state=active]:p-4"
                    >
                      <MyTabTriggerTitle name="scoreBreakdown" title="(Breakdown)" />
                    </TabsTrigger>
                  </TabsList>
                </div>
                {/* tabIndex -1: the ApexCharts SVG is focusable itself (arrow keys move between bars), so Tab goes
                    from the tabs straight to the chart instead of stopping on the panel first. */}
                {!height || !width ? null : (
                  <>
                    <TabsContent value="hours" className="relative" tabIndex={-1}>
                      {renderTabChart("hours", height, width)}
                    </TabsContent>
                    <TabsContent value="leak" className="relative" tabIndex={-1}>
                      {renderTabChart("leak", height, width)}
                    </TabsContent>
                    <TabsContent value="events" className="relative" tabIndex={-1}>
                      {renderTabChart("events", height, width)}
                    </TabsContent>
                    <TabsContent value="mask" className="relative" tabIndex={-1}>
                      {renderTabChart("mask", height, width)}
                    </TabsContent>
                    <TabsContent value="score" className="relative" tabIndex={-1}>
                      {renderTabChart("score", height, width)}
                    </TabsContent>
                    <TabsContent value="scoreBreakdown" className="relative" tabIndex={-1}>
                      {renderTabChart("scoreBreakdown", height, width)}
                    </TabsContent>
                  </>
                )}
              </Tabs>
            </div>
          )}
        />
      </div>
    </div>
  );
}

export default PageContent;
