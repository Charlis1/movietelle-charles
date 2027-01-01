import assert from "node:assert/strict";
import { test } from "node:test";
import { safeRedirectPath } from "./safe-redirect";

const FALLBACK = "/admin/dashboard";

test("keeps same-origin paths with query and hash", () => {
  for (const path of ["/", "/admin/payments", "/admin/guests?page=2#top"]) {
    assert.equal(safeRedirectPath(path), path);
  }
});

test("rejects values that leave the site", () => {
  for (const value of [
    null,
    "",
    "https://evil.example",
    "javascript:alert(1)",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/.//evil.example",
    "/./\\evil.example",
    "/a/..//evil.example",
    "/%2e//evil.example",
    "/a/%2e%2e//evil.example",
  ]) {
    assert.equal(safeRedirectPath(value), FALLBACK, String(value));
  }
});
