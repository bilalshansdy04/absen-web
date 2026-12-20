import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_PRIMARY_COLOR, relativeLuminance, whiteTextContrast } from "../src/lib/branding-colors.ts";

test("default brand colors can be saved with readable text", () => {
  assert.ok(whiteTextContrast(DEFAULT_PRIMARY_COLOR) >= 4.5);
  assert.ok(relativeLuminance("#F8FAFC") >= 0.75);
});

test("light primary still fails the white text contrast rule", () => {
  assert.ok(whiteTextContrast("#059669") < 4.5);
});
