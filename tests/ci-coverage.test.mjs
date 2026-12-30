import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const testFiles = fs.readdirSync(new URL(".", import.meta.url))
  .filter(file => file.endsWith(".test.mjs"))
  .sort();
const workflow = fs.readFileSync(new URL("../.github/workflows/quality.yml", import.meta.url), "utf8");

test("every regression test file is explicitly executed by the required quality workflow", () => {
  const missing = testFiles.filter(file => !workflow.includes(`node --test tests/${file}`));
  assert.deepEqual(missing, [], "Add every new tests/*.test.mjs file to .github/workflows/quality.yml");
});
