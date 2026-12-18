import { get, put } from "@vercel/blob";
import {
  randomUUID,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import type { cookies } from "next/headers";
import { z } from "zod";
import { seed } from "./seed";
import { upgrade } from "./communities";
import { migrate, type Data } from "./model";

type Store = {
  data: Data;
  accounts: { name: string; email: string; salt: string; hash: string }[];
  sessions: { digest: string; name: string; expires: number }[];
};
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export async function hosted(
  c: Awaited<ReturnType<typeof cookies>>,
  token: string,
  p: Record<string, string>,
) {
  const path =
    process.env.VERCEL_ENV === "production"
      ? "production.json"
      : "preview.json";
  const current = await get(path, { access: "private", useCache: false });
  if (current && current.statusCode !== 200)
    throw Error("Storage unavailable.");
  const store: Store = current
    ? await new Response(current.stream).json()
    : { data: upgrade(seed()), accounts: [], sessions: [] };
  const d = migrate(store.data);
  store.data = d;
  store.sessions = store.sessions.filter((x) => x.expires > Date.now());
  let me = store.sessions.find((x) => x.digest === digest(token))?.name || "";
  async function save(data: Data) {
    const value = JSON.stringify({ ...store, data });
    if (Buffer.byteLength(value) > 3800000) return false;
    try {
      await put(path, value, {
        access: "private",
        addRandomSuffix: false,
        contentType: "application/json",
        ...(current
          ? { allowOverwrite: true, ifMatch: current.blob.etag }
          : {}),
      });
      return true;
    } catch {
      return false;
    }
  }
  const signing = p.action === "login" || p.action === "signup";
  if (signing) {
    if (
      !z.email().max(254).safeParse(p.email).success ||
      !z.string().min(8).max(128).safeParse(p.password).success
    )
      throw Error("Use a valid email and password of 8–128 characters.");
    const email = p.email.toLowerCase();
    let user = store.accounts.find((x) => x.email === email);
    if (p.action === "signup") {
      if (
        user ||
        !z
          .string()
          .regex(/^[a-zA-Z0-9_-]{2,25}$/)
          .safeParse(p.name).success ||
        d.users.includes(p.name)
      )
        throw Error("Choose another email or username.");
      const salt = randomUUID();
      user = {
        name: p.name,
        email,
        salt,
        hash: scryptSync(p.password, salt, 64).toString("hex"),
      };
      store.accounts.push(user);
      d.users.push(user.name);
    } else if (
      !user ||
      !timingSafeEqual(
        Buffer.from(user.hash, "hex"),
        scryptSync(p.password, user.salt, 64),
      )
    )
      throw Error("Incorrect credentials.");
    me = user.name;
    store.sessions = store.sessions.filter((x) => x.digest !== digest(token));
    token = randomUUID();
    store.sessions.push({
      name: me,
      digest: digest(token),
      expires: Date.now() + 2592000000,
    });
  } else if (p.action === "logout") {
    store.sessions = store.sessions.filter((x) => x.digest !== digest(token));
    me = "";
  }
  if (!current || signing || p.action === "logout") {
    if (!(await save(d))) throw Error("Storage busy. Please reload and retry.");
    if (signing)
      c.set("session", token, {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        maxAge: 2592000,
      });
    if (p.action === "logout") c.delete("session");
  }
  return { me, d, save };
}
