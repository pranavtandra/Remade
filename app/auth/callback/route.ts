import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { authNext } from "../../../lib/redirect";
import { createClient } from "../../../lib/supabase/server";

export const dynamic = "force-dynamic";

const OTP_TYPES = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

/**
 * Completes every auth redirect:
 *  - OAuth (Google/GitHub) and PKCE email links arrive with ?code=… and are exchanged for a session.
 *  - Email templates that use {{ .TokenHash }} arrive with ?token_hash=…&type=… and are verified.
 * Password recovery links continue to /reset-password. Errors return to /login with a readable message.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const params = url.searchParams;
  const type = params.get("type") || "";
  let next = authNext(params.get("next"), url.origin, "/");
  if (type === "recovery") next = "/reset-password";
  // Only a fixed error code is passed on, so a crafted link cannot put arbitrary text on the sign-in page.
  const fail = (code: "oauth" | "expired" | "invalid") => {
    const target = new URL("/login", url.origin);
    target.searchParams.set("error", code);
    return NextResponse.redirect(target);
  };
  if (params.get("error") || params.get("error_description")) return fail("oauth");

  let supabase;
  try {
    supabase = await createClient();
  } catch (e) {
    console.error("[Remade] Auth callback without a usable Supabase configuration:", e instanceof Error ? e.message : e);
    return fail("invalid");
  }
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return fail("expired");
  } else if (tokenHash && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ type: type as EmailOtpType, token_hash: tokenHash });
    if (error) return fail("expired");
  } else {
    return fail("invalid");
  }

  // Record a connected GitHub login on the profile when it is not set yet (public username only; no token is stored).
  const { data } = await supabase.auth.getUser();
  const github = data.user?.identities?.find((i) => i.provider === "github")?.identity_data?.user_name;
  if (data.user && typeof github === "string" && /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(github)) {
    const { error } = await supabase.from("profiles").update({ github_username: github }).eq("id", data.user.id).eq("github_username", "");
    if (error) console.warn("[Remade] Optional GitHub profile sync failed");
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
