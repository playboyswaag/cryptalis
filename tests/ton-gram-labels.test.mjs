import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("TON stays the blockchain identifier while GRAM is identified as its native coin", () => {
  assert.match(html, /value="native:ton">TON · Jettons \(native GRAM\)<\/option>/);
  assert.match(html, /TON's native coin is Gram \(GRAM\)/);
  assert.match(html, /Основная монета сети TON — Gram \(GRAM\)/);
});

test("TON scanner clearly asks for a Jetton master, not a native GRAM wallet", () => {
  assert.match(html, /TON Jetton master address \(native coin: GRAM\)/);
  assert.match(html, /адрес контракта Jetton Master, а не адрес обычного кошелька GRAM/i);
  assert.match(html, /tonNativeNote\.hidden=value!=="native:ton"/);
});

test("TON and GRAM distinction is localized for all supported languages", () => {
  for (const language of ["en", "ru", "es", "de", "fr", "pt", "tr", "zh", "ar", "hi"]) {
    assert.match(html, new RegExp(language + ":\\" + "{", "i"));
  }
  assert.match(html, /const tonNativeNoteText=\{/);
  assert.equal((html.match(/tonNativeNoteText/g) || []).length >= 2, true);
});
