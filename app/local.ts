import { runtimeBackend } from "../lib/supabase/runtime";
import { upgrade } from "./communities";
import { migrate, USERNAME_PATTERN } from "./model";
import { DatabaseSync } from "node:sqlite";
import { scryptSync, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { seed } from "./seed";
import { type Data } from "./model";
if (runtimeBackend().mode !== "demo") throw new Error("Local demo disabled");
const db = new DatabaseSync(process.env.REMADE_LOCAL_DB || "remade.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS accounts(name TEXT PRIMARY KEY,email TEXT UNIQUE,hash TEXT); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,name TEXT)",
);
function load(): Data {
  let row = db.prepare("select data from state where id=1").get();
  if (row) {
    let data = JSON.parse(String(row.data));
    if ((data.version || 0) < 3) save(upgrade(data));
    return migrate(data);
  }
  let d = upgrade(seed());
  save(d);
  return d;
}
function save(d: Data) {
  db.prepare("replace into state values(1,?)").run(JSON.stringify(d));
}
export function local(
  c: Awaited<ReturnType<typeof cookies>>,
  token: string,
  p: Record<string, string>,
) {
  let a = p.action;
  let me = String(
      db.prepare("select name from sessions where token=?").get(token)?.name ||
        "",
    ),
    d = load();
  function fail(error: string): never {
    throw Error(error);
  }
  if (typeof p.expectedViewer === "string" && me !== p.expectedViewer)
    return fail("Account changed. Reload before continuing.");
  if (a === "login" || a === "signup") {
    let { email, password, name } = p;
    if (
      !z.email().safeParse(email).success ||
      !z.string().min(8).max(128).safeParse(password).success
    )
      return fail(
        "Enter a valid email and at least eight password characters.",
      );
    let hash = scryptSync(password, email, 64).toString("hex");
    if (a === "signup") {
      if (
        !z
          .string()
          .regex(USERNAME_PATTERN)
          .safeParse(name).success ||
        d.users.some(user => user.toLowerCase() === name.toLowerCase()) ||
        db.prepare("select name from accounts where email=? collate nocase").get(email)
      )
        return fail("Choose another username or email.");
      db.prepare("insert into accounts values(?,?,?)").run(name, email, hash);
      d.users.push(name);
      save(d);
    }
    let row = db
      .prepare("select name from accounts where email=? and hash=?")
      .get(email, hash);
    if (!row) return fail("Incorrect credentials.");
    me = String(row.name);
    token = randomUUID();
    db.prepare("insert into sessions values(?,?)").run(token, me);
    c.set("session", token, {
      httpOnly: true,
      sameSite: "strict",
      maxAge: 2592000,
    });
  } else if (a === "logout") {
    db.prepare("delete from sessions where token=?").run(token);
    c.delete("session");
    me = "";
  }

  return {
    me,
    d,
    save: async (d: Data) => {
      save(d);
      return true;
    },
  };
}
