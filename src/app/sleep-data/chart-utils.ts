import type { TChartData } from "@/lib/data-types";

// Trailing moving average with a sliding window, in O(n). The first windowSize - 1 points average what's available.
export const movingAverage = (data: TChartData[], windowSize: number) => {
  if (data.length === 0) return [];

  const result: TChartData[] = [];
  let sum = 0;
  let count = 0;

  // Initialize the first window
  for (let i = 0; i < Math.min(windowSize, data.length); i++) {
    sum += data[i].value;
    count++;
    result.push({
      timestamp: data[i].timestamp,
      value: sum / count,
    });
  }

  // Slide the window
  for (let i = windowSize; i < data.length; i++) {
    sum = sum + data[i].value - data[i - windowSize].value;
    result.push({
      timestamp: data[i].timestamp,
      value: sum / windowSize,
    });
  }

  return result;
};
