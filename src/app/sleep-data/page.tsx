import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { signOut } from "@/app/login/actions";
import { Button } from "@/components/Button";
import { DATA_SOURCE_COOKIE, canSwitchDataSource, resolveDataSource } from "@/lib/data-source";
import { isDemoUser } from "@/lib/demo";
import { createClient } from "@/lib/supabase/server";

import DataSourceToggle from "./data-source-toggle";
import { getFromJson, getFromSupabase, toChartSeries } from "./get-data";
import PageContent from "./page-content";

export default async function Page() {
  const supabase = await createClient();

  // src/proxy.ts already redirects signed-out visitors, but a matcher mistake could skip it,
  // so verify the user here as well. RLS in Postgres is the final safeguard for the data.
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) {
    redirect("/login");
  }

  const email = auth.claims.email;
  const canSwitchSource = canSwitchDataSource(email);
  // The demo user, or anyone when DATA_SOURCE_SWITCH is off, always gets Supabase, whatever the cookie says.
  const dataSource = resolveDataSource((await cookies()).get(DATA_SOURCE_COOKIE)?.value, email);
  const records = dataSource === "json" ? await getFromJson() : await getFromSupabase(supabase);
  const data = toChartSeries(records);
  const showOwnerName = !isDemoUser(email);

  const sourceToggle = canSwitchSource ? <DataSourceToggle dataSource={dataSource} /> : null;
  const signOutForm = (
    <form action={signOut}>
      <Button type="submit" variant="secondary">
        Sign out
      </Button>
    </form>
  );

  if (!data) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="text-gray-700">No sleep data yet.</p>
        {sourceToggle}
        {signOutForm}
      </div>
    );
  }

  return (
    <PageContent
      data={data}
      dataSource={dataSource}
      showOwnerName={showOwnerName}
      sourceToggle={sourceToggle}
      actions={signOutForm}
    />
  );
}
