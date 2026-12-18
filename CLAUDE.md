@AGENTS.md

# nextjs-resmed-dashboard

## What this is

A personal dashboard of ResMed myAir CPAP sleep data: Next.js 16 (App Router) + React 19, ApexCharts 8 (`react-apexcharts`), Radix tabs, Tailwind v4 with `@tailwindcss/forms`. It's server-rendered on Vercel, with Supabase auth and Row Level Security. The sleep data is in Supabase; `data/monthlySleepRecords/*.json` is the copy the seed script loads, and the owner can also view it directly (the data source switch). svelte-resmed-dashboard is the same app in SvelteKit, kept in step with this one (see below).

## Commands

```bash
npm run dev            # Next dev server on port 3030, secrets from 1Password (op run)
npm run dev:noenv      # same, without 1Password
npm run check:types    # tsc
npm run lint           # oxlint
npm run fmt:check      # oxfmt --check (npm run fmt to write)
npm run build          # production build, as Vercel runs it (no op run)
npm run build:local    # production build with secrets from 1Password
npm run storybook      # Storybook on port 6006
```

CI (`.github/workflows/quality.yml`) runs lint → fmt:check → `next typegen` → check:types on PRs; `chromatic.yml` publishes Storybook to Chromatic. Run lint, fmt:check and check:types before you call a change done.

There are no `.env` files: secrets come from 1Password Environments through `op run`, and `env.example` lists the names. See DEVELOPMENT.md → Prerequisites.

## Next.js specifics

- `AGENTS.md` (imported above) is written by `next dev`. Read the guides in `node_modules/next/dist/docs/` before using a Next API you're unsure of.
- Next 16 renamed middleware to the proxy: `src/proxy.ts`, which calls `updateSession()` in `src/lib/supabase/proxy.ts`.
- `next.config.ts` redirects `/` to `/sleep-data` before the proxy runs, and `outputFileTracingIncludes` bundles `data/monthlySleepRecords` into the `/sleep-data` function on Vercel.
- **Env vars:** `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are inlined at build time. `DEMO_MODE`, `SUPABASE_DEMO_EMAIL`, `SUPABASE_DEMO_PASSWORD` and `DATA_SOURCE_SWITCH` are server-only and read at runtime (`/login` calls `await connection()` so it isn't prerendered).
- Create Supabase clients per request (`src/lib/supabase/server.ts`), never at module level.

## Data flow

1. **Auth:** `src/lib/supabase/proxy.ts` refreshes the session, sends signed-out visitors to `/login` and signed-in ones away from it, signs out demo sessions when demo mode is off, and returns a 503 if Supabase is unreachable (`src/lib/supabase/connection-error.ts`). `src/app/login/actions.ts` has the `signIn`, `demo` and `signOut` server actions.
   **Loader:** `src/app/sleep-data/page.tsx` verifies the user with `getClaims()` again, then loads from one of two backends in `get-data.ts`: `getFromSupabase()` reads the user's rows in pages of 1,000 (RLS limits them to that user), and `getFromJson()` reads `data/monthlySleepRecords` with `fs`. `toChartSeries()` builds the series from either.
   **Data source switch:** with `DATA_SOURCE_SWITCH=true`, the owner picks the source with a toggle that calls the `setDataSource` server action (`src/app/sleep-data/actions.ts`), which sets a `data-source` cookie. `resolveDataSource()` (`src/lib/data-source.ts`) ignores the cookie for the demo user, who always gets Supabase. See DEVELOPMENT.md → Data source switch.
2. **Series:** `toChartSeries()` turns each `SleepRecord` (`src/lib/types.ts`) into a `ChartSeries`: one `ChartData { date, value }` series per tab key (`events`, `hours`, `leak`, `mask`, `score`), the four score components under `scoreBreakdown`, plus `oldestDate`/`newestDate` as YYYY-MM-DD. `totalUsage` is in **minutes**, and the Hours chart formats it as hours.
3. **Page:** `src/app/sleep-data/page-content.tsx` (a client component) filters by the preset (`presetRange()`, `src/lib/date-range.ts`) or a custom range, computes a trailing 7-night mean (`movingAverage()`, `src/lib/moving-average.ts`), and saves the controls to localStorage (`src/lib/storage.ts`). It renders one ApexCharts chart per tab.

## Keeping the two apps the same

This app and svelte-resmed-dashboard show the same data with the same features; only the framework differs. Two kinds of files tie them together:

- **Byte-identical shared files:** `data/monthlySleepRecords/`, the scripts in `scripts/`, `supabase/` and `src/lib/supabase/database.types.ts`. DEVELOPMENT.md → Files shared lists them. After changing one, copy it to the other repo and run `npm run check:shared`, which fails on any difference.
- **Mirrored logic** (the same code apart from import paths; `types.ts` also has a few app-specific types): `src/lib/types.ts`, `moving-average.ts`, `date-range.ts`, `format.ts`, `storage.ts` and `constants.ts`. Both apps draw the same lines, pick the same ranges and format the same tooltips because of them. Change them in both repos; `check:shared` doesn't cover them.

## Chart (`src/app/sleep-data/chart-constants.ts`, `page-content.tsx`)

- **Options:** `chart-constants.ts` builds each tab's ApexCharts options: the y axis, the per-chart tooltip formatter (from `src/lib/format.ts`), and the 24 L/min threshold on Mask Seal. `series` gives each tab a column series and a moving-average line in the inverted color; the moving average is always the last series.
- **Per render:** `page-content.tsx` fills in the series, picks area or column (`LONG_RANGE_THRESHOLD` in `src/lib/constants.ts`, and the Area/Columns toggle), and adds the last-point marker (`movingAverageMarker()`) to each chart's options.
- **Loading:** ApexCharts is loaded with `next/dynamic` and `ssr: false`, inside an `AutoSizer` that supplies the width and height.
- **Keyboard focus:** ApexCharts 8 makes the chart SVG focusable for its arrow-key navigation. `globals.css` styles its focus ring and the focused bar; the tab panels have `tabIndex={-1}` so Tab goes from the tabs straight to the chart.

## Tailwind v4 / CSS (`src/app/globals.css`)

- `@tailwindcss/forms` puts a blue `:focus` border and 1px ring on inputs and selects, in `@layer base`. Utility classes override it (e.g. `focus:ring-0`, `focus:ring-2 focus:ring-accent-600`), because utilities come after base.
- Shared components (`src/components/`: `Button`, `Input`, `Select`, `SegmentedToggle`) get Storybook stories with play tests.

## Project rules

`.claude/rules/code-review.md` (Supabase, Next.js and data checks) and `.claude/rules/sql-style.md` (for `supabase/**/*.sql`) apply to this repo.

## Git workflow / conventions

- Commit messages follow Conventional Commits (e.g. `feat:`, `fix:`, `chore(deps):`, `refactor:`, `docs:`, `ci:`).
- **Work on a branch, never on `main`.**
- **Claude never pushes, merges, or opens PRs.**
- **Dependency changes get their own commit.**
