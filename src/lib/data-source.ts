// The owner can switch /sleep-data between Supabase and the JSON files in data/monthlySleepRecords.
// See DEVELOPMENT.md → Data source switch.
import { isDemoUser } from "@/lib/demo";

export type DataSource = "supabase" | "json";

// A cookie, not localStorage, so the server can read it and the first paint already uses the right source.
export const DATA_SOURCE_COOKIE = "data-source";

// Server-only flag, read at runtime. When it isn't "true", the app always uses Supabase.
function isDataSourceSwitchEnabled() {
  return process.env.DATA_SOURCE_SWITCH === "true";
}

// Only the owner may switch: the JSON files hold the owner's real nights, so the demo user always gets
// Supabase, whatever the cookie says.
export function canSwitchDataSource(email: string | undefined) {
  return isDataSourceSwitchEnabled() && !isDemoUser(email);
}

export function resolveDataSource(cookieValue: string | undefined, email: string | undefined): DataSource {
  return canSwitchDataSource(email) && cookieValue === "json" ? "json" : "supabase";
}
