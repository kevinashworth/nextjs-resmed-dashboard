"use client";

import { useOptimistic, useTransition } from "react";

import SegmentedToggle from "@/components/SegmentedToggle";

import { setDataSource } from "./actions";

import type { DataSource } from "@/lib/data-source";

// Switches /sleep-data between Supabase and the JSON files. The server action sets the cookie and
// re-renders the page. The toggle shows the new choice at once (useOptimistic) and stays disabled until
// the new data arrives (useTransition).
export default function DataSourceToggle({ dataSource }: { dataSource: DataSource }) {
  const [isPending, startTransition] = useTransition();
  const [shownSource, setShownSource] = useOptimistic(dataSource);

  function handleChange(value: string) {
    const formData = new FormData();
    formData.set("dataSource", value);
    startTransition(async () => {
      setShownSource(value === "json" ? "json" : "supabase");
      await setDataSource(formData);
    });
  }

  return (
    <SegmentedToggle
      label="Data Source"
      options={[
        { label: "Supabase", value: "supabase" },
        { label: "JSON", value: "json" },
      ]}
      value={shownSource}
      onChange={handleChange}
      disabled={isPending}
    />
  );
}
