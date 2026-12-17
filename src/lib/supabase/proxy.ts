import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { isDemoMode, isDemoUser } from "@/lib/demo";

import { isSupabaseReachable, reportSupabaseUnreachable, supabaseUnreachableResponse } from "./connection-error";

export async function updateSession(request: NextRequest) {
  if (!(await isSupabaseReachable())) {
    reportSupabaseUnreachable();
    return supabaseUnreachableResponse();
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  // With Fluid compute, don't put this client in a global environment
  // variable. Always create a new one on each request.
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => supabaseResponse.headers.set(key, value));
        },
      },
    },
  );

  // Do not run code between createServerClient and
  // supabase.auth.getClaims(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  // IMPORTANT: If you remove getClaims() and you use server-side rendering
  // with the Supabase client, your users may be randomly logged out.
  const { data, error } = await supabase.auth.getClaims();

  // A network failure isn't the same as being signed out, so don't redirect to the login page.
  if (error && isAuthRetryableFetchError(error)) {
    reportSupabaseUnreachable();
    return supabaseUnreachableResponse();
  }

  let user = data?.claims;

  // Turning demo mode off also ends demo sessions that are still signed in. "local" signs out only this
  // browser. signOut() clears the session cookies on supabaseResponse, and the redirect below copies them.
  if (user && !isDemoMode() && isDemoUser(user.email)) {
    await supabase.auth.signOut({ scope: "local" });
    user = undefined;
  }

  const isLoginPage = request.nextUrl.pathname.startsWith("/login");

  // Signed-out visitors go to the login page. Copy the cookies too, so a demo sign-out above clears them.
  if (!user && !isLoginPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    const redirectResponse = NextResponse.redirect(url);
    supabaseResponse.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
    return redirectResponse;
  }

  // Signed-in users don't need the login page. Copy any refreshed session cookies onto the redirect.
  if (user && isLoginPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/sleep-data";
    const redirectResponse = NextResponse.redirect(url);
    supabaseResponse.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
    return redirectResponse;
  }

  // IMPORTANT: You *must* return the supabaseResponse object as it is. If you're
  // creating a new response object with NextResponse.next() make sure to:
  // 1. Pass the request in it, like so:
  //    const myNewResponse = NextResponse.next({ request })
  // 2. Copy over the cookies, like so:
  //    myNewResponse.cookies.setAll(supabaseResponse.cookies.getAll())
  // 3. Change the myNewResponse object to fit your needs, but avoid changing
  //    the cookies!
  // 4. Finally:
  //    return myNewResponse
  // If this is not done, you may be causing the browser and server to go out
  // of sync and terminate the user's session prematurely!

  return supabaseResponse;
}
