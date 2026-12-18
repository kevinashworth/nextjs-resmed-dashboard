"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { DATA_SOURCE_COOKIE, canSwitchDataSource } from "@/lib/data-source";
import { createClient } from "@/lib/supabase/server";

// Stores the owner's choice of data source in a cookie, then re-renders /sleep-data with it.
export async function setDataSource(formData: FormData) {
  // Re-check everything the toggle depends on: a signed-in user who isn't the demo user, with the switch on.
  // page.tsx ignores the cookie for anyone else as well, so a hand-set cookie can't reach the JSON either.
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims || !canSwitchDataSource(auth.claims.email)) return;

  const value = formData.get("dataSource") === "json" ? "json" : "supabase";
  const cookieStore = await cookies();
  cookieStore.set(DATA_SOURCE_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/sleep-data");
}
