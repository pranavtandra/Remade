// A local stand-in for a Supabase project, so browser tests can exercise the hosted code path (cookies,
// sessions, RLS, triggers) without an account, Docker or the network. The database is real Postgres (PGlite)
// with supabase/migrations applied. Only the REST, Auth and Storage HTTP layers are imitated, and only the
// parts Remade uses. Realtime is not provided: the app falls back to polling. Never use it outside tests.
//
//   node tests/local-supabase.mjs [port]
//
// GET /__mail returns the auth emails that would have been sent. POST /__sql runs admin SQL for assertions.
import { createServer } from "node:http";
import { createHmac, randomUUID, scryptSync } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";

export const KEY = "sb_publishable_local_test_only_000000000000";
const SECRET = "local-test-secret-not-used-anywhere-else";
const root = new URL("../", import.meta.url);

const lit = (v) => (v === null || v === undefined ? "null" : "'" + String(v).replaceAll("'", "''") + "'");
const name = (v) => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(v)) throw Object.assign(Error("Unsupported identifier " + v), { code: "PGRST100" });
  return '"' + v + '"';
};
/** Split on commas that are not inside parentheses or quotes. */
function list(text) {
  const out = [""];
  let depth = 0, quoted = false;
  for (const c of text) {
    if (c === '"') quoted = !quoted;
    if (!quoted && c === "(") depth++;
    if (!quoted && c === ")") depth--;
    if (c === "," && !depth && !quoted) out.push("");
    else out[out.length - 1] += c;
  }
  return out.map((x) => x.trim()).filter(Boolean);
}
const unquote = (v) => (v.startsWith('"') ? v.slice(1, -1).replace(/\\(.)/g, "$1") : v);

function condition(column, spec) {
  const [, not, op, value] = /^(not\.)?([a-z]+)\.([\s\S]*)$/.exec(spec) || [];
  const ops = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like", ilike: "ilike" };
  let sql;
  if (op === "is") sql = `${column} is ${{ null: "null", true: "true", false: "false" }[value]}`;
  else if (op === "in") {
    const values = list(value.slice(1, -1)).map((v) => lit(unquote(v)));
    sql = values.length ? `${column} in (${values.join(",")})` : "false";
  } else if (ops[op]) sql = `${column} ${ops[op]} ${lit(/like/.test(op) ? value.replaceAll("*", "%") : value)}`;
  else throw Object.assign(Error("Unsupported filter " + spec), { code: "PGRST100" });
  return not ? `not (${sql})` : sql;
}

export async function startLocalSupabase({ port = 0, migrations = () => true } = {}) {
  const db = new PGlite();
  await db.exec(readFileSync(new URL("tests/supabase-stubs.sql", root), "utf8"));
  await db.exec("alter table auth.users add column encrypted_password text, add column email_confirmed_at timestamptz");
  const dir = new URL("supabase/migrations/", root);
  for (const f of readdirSync(dir).filter((f) => f >= "003" && migrations(f)).sort())
    await db.exec(readFileSync(new URL(f, dir), "utf8"));
  // Uploaded files are served over plain http here; the hosted project only ever has https addresses.
  await db.exec(`alter table public.project_images drop constraint project_images_url_check, add constraint project_images_url_check
    check (char_length(url) <= 1000 and url ~ '^(https://|http://127\\.0\\.0\\.1:|/[0-9]+\\.webp$)');
    alter table public.profiles drop constraint profiles_avatar_url_check, add constraint profiles_avatar_url_check
    check (char_length(avatar_url) <= 500 and avatar_url ~ '^($|https://|http://127\\.0\\.0\\.1:)')`);
  const rows = async (sql) => (await db.query(sql)).rows;

  let schema;
  /** Foreign keys, primary keys and function signatures, read once like PostgREST's schema cache. */
  async function loadSchema() {
    const fks = await rows(`select c.conname, c.conrelid::regclass::text as src, c.confrelid::regclass::text as dst,
        (select attname from pg_attribute where attrelid = c.conrelid and attnum = c.conkey[1]) as col,
        (select attname from pg_attribute where attrelid = c.confrelid and attnum = c.confkey[1]) as ref
      from pg_constraint c where contype = 'f' and connamespace = 'public'::regnamespace`);
    const pks = await rows(`select c.conrelid::regclass::text as t, array(select attname::text from pg_attribute where attrelid = c.conrelid and attnum = any(c.conkey)) as cols
      from pg_constraint c where contype = 'p' and connamespace = 'public'::regnamespace`);
    const fns = await rows(`select proname, proretset, prorettype::regtype::text as ret, coalesce(proargnames, '{}') as names,
        coalesce(proargmodes::text[], '{}') as modes, array(select t::regtype::text from unnest(proargtypes) t) as types
      from pg_proc where pronamespace = 'public'::regnamespace`);
    const clean = (t) => t.replace(/^public\./, "").replaceAll('"', "");
    const tables = new Set((await rows("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','v')")).map((r) => r.relname));
    schema = { fks: fks.map((f) => ({ ...f, src: clean(f.src), dst: clean(f.dst) })), pks: new Map(pks.map((p) => [clean(p.t), p.cols])), fns: new Map(fns.map((f) => [f.proname, f])), tables };
  }
  await loadSchema();

  function embed(table, spec) {
    const m = /^(?:([a-z_]+):)?([a-z_]+)((?:![a-z_]+)*)\(([\s\S]*)\)$/i.exec(spec);
    if (!m) return null;
    const [, alias, target, hints, inner] = m;
    const flags = hints.split("!").filter(Boolean), hint = flags.find((h) => h !== "inner" && h !== "left");
    const options = schema.fks.filter((f) => ((f.src === table && f.dst === target) || (f.src === target && f.dst === table)) && (!hint || f.conname === hint));
    if (options.length !== 1) throw Object.assign(Error(`Could not find a relationship between '${table}' and '${target}'`), { code: options.length ? "PGRST201" : "PGRST200" });
    const fk = options[0], one = fk.src === table;
    return { key: alias || target, target, inner, one, required: flags.includes("inner"), on: (a, b) => (one ? `${b}.${name(fk.ref)} = ${a}.${name(fk.col)}` : `${b}.${name(fk.col)} = ${a}.${name(fk.ref)}`) };
  }
  let n = 0;
  function columns(table, alias, select) {
    return list(select || "*").map((spec) => {
      if (spec === "*") return alias + ".*";
      const e = embed(table, spec);
      if (!e) {
        const [out, col] = spec.includes(":") ? spec.split(":") : [spec, spec];
        return `${alias}.${name(col)} as ${name(out)}`;
      }
      const b = "e" + ++n, x = "x" + n;
      const from = `from (select ${columns(e.target, b, e.inner)} from public.${name(e.target)} ${b} where ${e.on(alias, b)}) ${x}`;
      return (e.one ? `(select to_jsonb(${x}) ${from})` : `(select coalesce(jsonb_agg(to_jsonb(${x})), '[]'::jsonb) ${from})`) + " as " + name(e.key);
    }).join(", ");
  }
  function where(table, alias, params) {
    const out = [], embeds = new Map(list(params.get("select") || "*").map((s) => embed(table, s)).filter(Boolean).map((e) => [e.key, e]));
    const nested = new Map();
    for (const [key, value] of params) {
      if (["select", "order", "limit", "offset", "columns", "on_conflict"].includes(key)) continue;
      if (key === "or") {
        out.push("(" + list(value.slice(1, -1)).map((part) => {
          const dot = part.indexOf(".");
          return condition(`${alias}.${name(part.slice(0, dot))}`, part.slice(dot + 1));
        }).join(" or ") + ")");
      } else if (key.includes(".")) {
        const [e, col] = key.split(".");
        nested.set(e, [...(nested.get(e) || []), [col, value]]);
      } else out.push(condition(`${alias}.${name(key)}`, value));
    }
    for (const [key, e] of embeds)
      if (e.required)
        out.push(`exists (select 1 from public.${name(e.target)} f where ${[e.on(alias, "f"), ...(nested.get(key) || []).map(([c, v]) => condition("f." + name(c), v))].join(" and ")})`);
    return out.length ? " where " + out.join(" and ") : "";
  }

  // --- Auth ---------------------------------------------------------------------------------------
  const mail = [], tokens = new Map(), refresh = new Map(), files = new Map();
  const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
  const sign = (text) => createHmac("sha256", SECRET).update(text).digest("base64url");
  function jwt(user, seconds = 3600) {
    const now = Math.floor(Date.now() / 1000);
    const text = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: user.id, email: user.email, aud: "authenticated", role: "authenticated", iat: now, exp: now + seconds, app_metadata: { provider: "email", providers: ["email"] } });
    return text + "." + sign(text);
  }
  function subject(req) {
    const token = (req.headers.authorization || "").replace(/^Bearer /, "");
    if (!token || token === KEY) return null;
    const [h, p, s] = token.split(".");
    if (sign(h + "." + p) !== s) throw Object.assign(Error("invalid JWT"), { status: 401, code: "PGRST301" });
    const claims = JSON.parse(Buffer.from(p, "base64url"));
    if (claims.exp * 1000 < Date.now()) throw Object.assign(Error("JWT expired"), { status: 401, code: "PGRST303" });
    return claims.sub;
  }
  const hash = (password) => scryptSync(password, "test", 32).toString("hex");
  const publicUser = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: u.email_confirmed_at, app_metadata: { provider: "email", providers: ["email"] }, user_metadata: u.raw_user_meta_data, identities: [{ id: u.id, user_id: u.id, provider: "email", identity_data: { email: u.email } }], created_at: u.created_at });
  const userBy = async (col, value) => (await rows(`select * from auth.users where ${col} = ${lit(value)}`))[0];
  function session(u) {
    const token = randomUUID();
    refresh.set(token, u.id);
    return { access_token: jwt(u), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: token, user: publicUser(u) };
  }
  function send(u, type) {
    const token_hash = randomUUID();
    tokens.set(token_hash, u.id);
    mail.push({ to: u.email, type, token_hash });
  }
  const bad = (status, message, code) => ({ status, body: { code: status, error_code: code, msg: message, message } });
  async function auth(req, path, params, body) {
    if (path === "/signup") {
      if (await userBy("email", body.email)) return { body: { ...publicUser({ id: randomUUID(), email: body.email }), identities: [] } };
      const [u] = await rows(`insert into auth.users (email, encrypted_password, raw_user_meta_data, raw_app_meta_data) values (${lit(body.email)}, ${lit(hash(body.password))}, ${lit(JSON.stringify(body.data || {}))}, '{"provider":"email"}') returning *`);
      send(u, "signup");
      return { body: publicUser(u) };
    }
    if (path === "/token" && params.get("grant_type") === "password") {
      const u = await userBy("email", body.email);
      if (!u || u.encrypted_password !== hash(body.password)) return bad(400, "Invalid login credentials", "invalid_credentials");
      if (!u.email_confirmed_at) return bad(400, "Email not confirmed", "email_not_confirmed");
      return { body: session(u) };
    }
    if (path === "/token") {
      const id = refresh.get(body.refresh_token), u = id && (await userBy("id", id));
      return u ? { body: session(u) } : bad(400, "Invalid Refresh Token: Refresh Token Not Found", "refresh_token_not_found");
    }
    if (path === "/verify") {
      const id = tokens.get(body.token_hash);
      if (!id) return bad(403, "Email link is invalid or has expired", "otp_expired");
      tokens.delete(body.token_hash);
      await rows(`update auth.users set email_confirmed_at = now() where id = ${lit(id)}`);
      return { body: session(await userBy("id", id)) };
    }
    if (path === "/recover") {
      const u = await userBy("email", body.email);
      if (u) send(u, "recovery");
      return { body: {} };
    }
    if (path === "/logout") {
      const id = subject(req);
      for (const [t, u] of refresh) if (u === id) refresh.delete(t);
      return { status: 204 };
    }
    if (path === "/user") {
      const id = subject(req), u = id && (await userBy("id", id));
      if (!u) return bad(403, "User from sub claim in JWT does not exist", "user_not_found");
      if (req.method === "PUT" && body.password) await rows(`update auth.users set encrypted_password = ${lit(hash(body.password))} where id = ${lit(id)}`);
      return { body: publicUser(u) };
    }
    return bad(404, "Not found", "not_found");
  }

  // --- REST ---------------------------------------------------------------------------------------
  const as = (uid, work) => db.transaction(async (tx) => {
    await tx.query(`select set_config('role', ${lit(uid ? "authenticated" : "anon")}, true), set_config('request.jwt.claim.sub', ${lit(uid || "")}, true)`);
    return work(async (sql) => (await tx.query(sql)).rows);
  });
  async function rest(req, path, params, body) {
    const uid = subject(req), prefer = req.headers.prefer || "";
    if (path.startsWith("/rpc/")) {
      const fn = schema.fns.get(path.slice(5));
      const inputs = fn && fn.names.map((arg, i) => ({ arg, mode: fn.modes[i] || "i" })).filter((a) => a.mode === "i").map((a, i) => ({ ...a, type: fn.types[i] }));
      if (!fn || Object.keys(body || {}).some((k) => !inputs.some((a) => a.arg === k)))
        return { status: 404, body: { code: "PGRST202", message: "Could not find the function public." + path.slice(5) + " in the schema cache" } };
      const args = Object.entries(body || {}).map(([k, v]) => {
        const type = inputs.find((a) => a.arg === k).type;
        const value = v === null ? "null" : /json/.test(type) ? lit(JSON.stringify(v)) : Array.isArray(v) ? `array(select jsonb_array_elements_text(${lit(JSON.stringify(v))}))` : lit(v);
        return `${name(k)} => ${value}::${type}`;
      }).join(", ");
      const out = await as(uid, (q) => q(`select * from public.${name(fn.proname)}(${args})`));
      return { body: fn.proretset ? out : fn.ret === "void" ? null : out[0][fn.proname] };
    }
    const table = path.slice(1);
    if (!schema.tables.has(table)) return { status: 404, body: { code: "PGRST205", message: `Could not find the table 'public.${table}' in the schema cache` } };
    const t = "public." + name(table), object = (req.headers.accept || "").includes("vnd.pgrst.object");
    let out, total;
    if (req.method === "GET" || req.method === "HEAD") {
      const filter = where(table, "t", params);
      const order = list(params.get("order") || "").map((o) => { const [c, d, nulls] = o.split("."); return `t.${name(c)} ${d === "desc" ? "desc" : "asc"}${nulls ? " nulls " + nulls.replace("nulls", "") : ""}`; });
      const tail = (order.length ? " order by " + order.join(", ") : "") + (params.get("limit") ? " limit " + Number(params.get("limit")) : "") + (params.get("offset") ? " offset " + Number(params.get("offset")) : "");
      const [r, c] = await as(uid, async (q) => [
        req.method === "HEAD" ? [] : await q(`select to_jsonb(r) as r from (select ${columns(table, "t", params.get("select"))} from ${t} t${filter}${tail}) r`),
        prefer.includes("count=exact") ? await q(`select count(*)::int as n from ${t} t${filter}`) : null,
      ]);
      out = r.map((x) => x.r);
      total = c?.[0].n;
    } else {
      const data = lit(JSON.stringify(body)), back = prefer.includes("return=representation");
      const filter = where(table, "t", new URLSearchParams([...params].filter(([k]) => k !== "select")));
      let sql;
      if (req.method === "POST") {
        const input = Array.isArray(body) ? body : [body];
        const cols = [...new Set(input.flatMap(Object.keys))].map(name).join(", ");
        const conflict = prefer.includes("resolution=") ? ` on conflict (${(params.get("on_conflict")?.split(",") || schema.pks.get(table)).map(name).join(", ")}) do ${prefer.includes("ignore") ? "nothing" : "update set " + Object.keys(input[0]).map((c) => `${name(c)} = excluded.${name(c)}`).join(", ")}` : "";
        sql = `insert into ${t} as t (${cols}) select ${cols} from jsonb_populate_recordset(null::${t}, ${lit(JSON.stringify(input))})${conflict}`;
      } else if (req.method === "PATCH") sql = `update ${t} t set ${Object.keys(body).map((c) => `${name(c)} = v.${name(c)}`).join(", ")} from (select * from jsonb_populate_record(null::${t}, ${data})) v${filter}`;
      else sql = `delete from ${t} t${filter}`;
      // Every write needs a filter, as PostgREST's safe-update setting on Supabase enforces.
      if (req.method !== "POST" && !filter) return { status: 400, body: { code: "21000", message: req.method + " requires a WHERE clause" } };
      out = await as(uid, (q) => q(sql + (back ? ` returning ${params.get("select") ? columns(table, "t", params.get("select")) : "t.*"}` : "")));
      if (!back) return { status: req.method === "POST" ? 201 : 204 };
    }
    const headers = { "content-range": `${out.length ? "0-" + (out.length - 1) : "*"}/${total ?? "*"}` };
    if (object) {
      if (out.length !== 1) return { status: 406, body: { code: "PGRST116", message: "Cannot coerce the result to a single JSON object", details: `The result contains ${out.length} rows` } };
      return { body: out[0], headers };
    }
    return { body: out, headers };
  }

  // --- Storage ------------------------------------------------------------------------------------
  async function storage(req, path, raw) {
    const open = /^\/object\/public\/(.+)$/.exec(path);
    if (open) {
      const file = files.get(decodeURIComponent(open[1]));
      return file ? { raw: file.bytes, headers: { "content-type": file.type } } : { status: 404, body: { message: "Object not found" } };
    }
    const [, bucket, key] = /^\/object\/([^/]+)\/?(.*)$/.exec(path) || [];
    const uid = subject(req);
    if (req.method === "DELETE") {
      const { prefixes } = JSON.parse(raw);
      const gone = await as(uid, (q) => q(`delete from storage.objects where bucket_id = ${lit(bucket)} and name in (${prefixes.map(lit).join(",")}) returning name`));
      for (const g of gone) files.delete(bucket + "/" + g.name);
      return { body: gone };
    }
    const type = req.headers["content-type"] || "";
    let bytes = raw, kind = type;
    if (type.startsWith("multipart/")) {
      const form = await new Request("http://local", { method: "POST", headers: { "content-type": type }, body: raw }).formData();
      const file = [...form.values()].find((v) => typeof v !== "string");
      bytes = Buffer.from(await file.arrayBuffer());
      kind = file.type;
    }
    await as(uid, (q) => q(`insert into storage.objects (bucket_id, name, owner) values (${lit(bucket)}, ${lit(decodeURIComponent(key))}, ${lit(uid)})`));
    files.set(bucket + "/" + decodeURIComponent(key), { bytes, type: kind });
    return { body: { Key: bucket + "/" + key, Id: randomUUID() } };
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://local");
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": req.headers["access-control-request-headers"] || "*", "access-control-allow-methods": "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS", "access-control-expose-headers": "*" };
    let result;
    try {
      if (req.method === "OPTIONS") result = { status: 204 };
      else {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const raw = Buffer.concat(chunks);
        const [, api, rest_] = /^\/(rest\/v1|auth\/v1|storage\/v1|__\w+)(.*)$/.exec(url.pathname) || [];
        const json = () => (raw.length ? JSON.parse(raw) : undefined);
        if (api === "rest/v1") result = await rest(req, rest_, url.searchParams, json());
        else if (api === "auth/v1") result = await auth(req, rest_, url.searchParams, json());
        else if (api === "storage/v1") result = await storage(req, rest_, raw);
        else if (api === "__mail") result = { body: mail };
        else if (api === "__sql") result = { body: await rows(json().sql) };
        else result = { status: 404, body: { message: "Not found" } };
      }
    } catch (e) {
      const status = e.status || { 42501: 403, 23505: 409, 23503: 409 }[e.code] || 400;
      if (process.env.LOG_ERRORS) console.error(req.method, url.pathname, e.code, e.message, e.constraint || "");
      result = { status, body: { code: e.code || "XX000", message: e.message, details: null, hint: null } };
    }
    res.writeHead(result.status || 200, { ...cors, ...(result.raw ? {} : { "content-type": "application/json" }), ...result.headers });
    res.end(req.method === "HEAD" || result.status === 204 ? undefined : result.raw ?? JSON.stringify(result.body ?? null));
  });
  await new Promise((done) => server.listen(port, "127.0.0.1", done));
  return {
    url: "http://127.0.0.1:" + server.address().port, key: KEY, mail, sql: rows,
    /** A confirmed account, ready to sign in. */
    async member(username, password = "Password123") {
      const email = username.toLowerCase() + "@example.test";
      const [u] = await rows(`insert into auth.users (email, encrypted_password, email_confirmed_at, raw_user_meta_data) values (${lit(email)}, ${lit(hash(password))}, now(), ${lit(JSON.stringify({ username, display_name: username }))}) returning *`);
      await rows(`update public.profiles set onboarded = true where id = ${lit(u.id)}`);
      return { id: u.id, username, email, password };
    },
    async close() { server.closeAllConnections(); await new Promise((done) => server.close(done)); await db.close(); },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const local = await startLocalSupabase({ port: Number(process.argv[2]) || 54321 });
  for (const who of ["avery", "blake"]) console.log(await local.member(who));
  console.log(local.url, local.key);
}
