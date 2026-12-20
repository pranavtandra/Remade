import test from "node:test";
import assert from "node:assert/strict";
import { bestEffort, describeError, isAuthOutage } from "../lib/errors.ts";

test("only unanswered auth calls count as outages", () => {
  assert.equal(isAuthOutage(null), false);
  assert.equal(isAuthOutage({ name: "AuthSessionMissingError" }), false);
  assert.equal(isAuthOutage({ name: "AuthApiError", status: 400 }), false);
  assert.equal(isAuthOutage({ name: "AuthRetryableFetchError", status: 0 }), true);
  assert.equal(isAuthOutage({ name: "AuthApiError", status: 503 }), true);
  assert.equal(isAuthOutage({ name: "AuthUnknownError" }), true);
});

test("error summaries include the cause chain", () => {
  const db = { name: "PostgrestError", code: "57014", message: "canceling statement" };
  assert.equal(describeError(new Error("Feed unavailable", { cause: db })), "Error Feed unavailable <- PostgrestError 57014 canceling statement");
  assert.equal(describeError("plain"), "plain");
});

test("error summaries stop on cyclic or unreadable errors", () => {
  const loop = new Error("loop");
  loop.cause = loop;
  // The error itself, five causes, then a cut-off marker.
  assert.equal(describeError(loop), Array(6).fill("Error loop").concat("…").join(" <- "));
  const hostile = { get message() { throw new Error("no"); } };
  assert.equal(describeError(hostile), "(unreadable error)");
  // A cause that cannot be read keeps what was already summarised.
  assert.equal(describeError(new Error("outer", { cause: hostile })), "Error outer <- (unreadable error)");
});

test("best-effort work returns its fallback and logs instead of throwing", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  assert.deepEqual(await bestEffort("Optional list unavailable: tags", async () => { throw new Error("down"); }, []), []);
  assert.equal(await bestEffort("never logged", async () => 3, 0), 3);
  assert.deepEqual(log.mock.calls.map((c) => c.arguments[0]), ["[Remade] Optional list unavailable: tags: Error down"]);
});
