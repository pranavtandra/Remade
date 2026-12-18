import { migrate } from "./model";
import { createClient } from "@supabase/supabase-js";
import type { cookies } from "next/headers";
import type { Data } from "./model";
export async function cloud(
  c: Awaited<ReturnType<typeof cookies>>,
  token: string,
  p: Record<string, string>,
) {
  const url = process.env.SUPABASE_URL!,
    options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(
      url,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      options,
    ),
    client = createClient(url, process.env.SUPABASE_ANON_KEY!, options);
  const { data: row, error } = await admin
    .from("remade_state")
    .select("*")
    .eq("id", 1)
    .single();
  if (error) throw Error("Apply the Supabase migration and check credentials.");
  const d: Data = migrate(row.data);
  async function save(value: Data) {
    let result = await admin
      .from("remade_state")
      .update({ data: value, version: row.version + 1 })
      .eq("id", 1)
      .eq("version", row.version)
      .select("id");
    return !!result.data?.length;
  }
  let me = "";
  if (p.action === "logout") c.delete("session");
  else {
    if (["signup", "login"].includes(p.action)) {
      const credentials = { email: p.email, password: p.password };
      const result =
        p.action === "login"
          ? await client.auth.signInWithPassword(credentials)
          : await client.auth.signUp({
              ...credentials,
              options: { data: { name: p.name } },
            });
      if (result.error) throw Error(result.error.message);
      if (!result.data.session) throw Error("Verify your email, then sign in.");
      token = result.data.session.access_token;
      c.set("session", token, {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        maxAge: result.data.session.expires_in,
      });
    }
    if (token) {
      let {
        data: { user },
      } = await client.auth.getUser(token);
      if (user) {
        me =
          String(user.user_metadata.name || "maker")
            .replace(/[^a-zA-Z0-9_-]/g, "")
            .slice(0, 16) +
          "-" +
          user.id;
        if (!d.users.includes(me)) {
          d.users.push(me);
          if (!(await save(d))) throw Error("Retry sign in.");
        }
      }
    }
  }
  return { d, save, me };
}
