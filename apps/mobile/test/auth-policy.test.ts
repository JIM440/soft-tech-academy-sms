import assert from "node:assert/strict";
import test from "node:test";
import { refreshResponseEndsSession } from "../src/auth-policy";

test("mobile clears a saved session only when refresh says it is invalid", () => {
  assert.equal(refreshResponseEndsSession(401), true);
  for (const status of [400, 403, 408, 429, 500, 502, 503]) assert.equal(refreshResponseEndsSession(status), false, `status ${status} must preserve the session for retry`);
});
