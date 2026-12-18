// Demo mode: see DEVELOPMENT.md → Demo mode.
export function isDemoMode() {
  return process.env.DEMO_MODE === "true";
}

// True when the signed-in user is the shared demo user, so pages can hide the owner's personal details.
export function isDemoUser(email: string | undefined) {
  const demoEmail = process.env.SUPABASE_DEMO_EMAIL;
  return Boolean(demoEmail && email && email.toLowerCase() === demoEmail.toLowerCase());
}
