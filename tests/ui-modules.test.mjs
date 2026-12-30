import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("scanner module hub exposes EVM, TRON, and other native modules", () => {
  for (const id of ["moduleEvmButton","moduleTronButton","moduleNativeButton"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /value="native:tron"/);
  assert.match(html, /value="native:bitcoin"/);
  assert.match(html, /value="native:solana"/);
  assert.match(html, /value="native:ton"/);
  const selectorStart = html.indexOf('<select id="network"');
  const selectorEnd = html.indexOf("</select>", selectorStart);
  assert.notEqual(selectorStart, -1, "network selector is present");
  assert.notEqual(selectorEnd, -1, "network selector is complete");
  const selector = html.slice(selectorStart, selectorEnd);
  const initialNetworks = ["1","56","137","42161","8453","10","43114","324","59144","native:tron","native:bitcoin","native:solana","native:ton"];
  for (const network of initialNetworks) assert.match(selector, new RegExp('value="' + network + '"'));
  assert.equal((selector.match(/<option\b/g) || []).length, 13);
  for (const deferred of ["xrpl","sui","aptos","cosmos-hub","near","polkadot","cardano"]) {
    assert.doesNotMatch(selector, new RegExp('value="native:' + deferred + '"'));
  }
  const nativeSource = html.slice(html.indexOf("const nativeInputText"), html.indexOf("const moduleEvmButton"));
  for (const deferred of ["xrpl","sui","aptos","cosmos-hub","near","polkadot","cardano"]) {
    assert.match(nativeSource, new RegExp(deferred + 'Label'));
  }
});

test("scanner module selector includes localized labels for all supported languages", () => {
  const block = html.slice(html.indexOf("const moduleUiText"), html.indexOf("const moduleEvmButton"));
  for (const lang of ["en","ru","es","de","fr","pt","tr","zh","ar","hi"]) {
    assert.match(block, new RegExp("^" + lang + ":", "m"));
  }
  assert.equal((block.match(/BTC · SOL · TON · GRAM/g) || []).length, 10);
});

test("module selection updates the actual network selector and active card", () => {
  assert.match(html, /function selectScannerModule\(module\)/);
  assert.match(html, /networkSelect\.dispatchEvent\(new Event\("change"\)\)/);
  assert.match(html, /moduleEvmButton\.classList\.toggle\("active"/);
});

test("native networks receive chain-specific localized input and action labels", () => {
  const block = html.slice(html.indexOf("const nativeInputText"), html.indexOf("const moduleEvmButton"));
  for (const chain of ["tron","bitcoin","solana","ton","xrpl","sui","aptos","cosmos-hub","near","polkadot","cardano"]) {
        assert.match(block, new RegExp('["]?' + chain + 'Label["]?:'));
        assert.match(block, new RegExp('["]?' + chain + 'Button["]?:'));
  }
  assert.match(html, /function updateNativeInputLabel\(\)/);
  assert.match(html, /nativeInputText\[currentLanguage\]\?\.\[labelKey\]\|\|nativeInputText\.en\[labelKey\]/);
  assert.match(html, /nativeInputText\[currentLanguage\]\?\.\[buttonKey\]\|\|nativeInputText\.en\[buttonKey\]/);
});


test("Solana UI validation checks decoded 32-byte public-key length", async () => {
  const vm = await import("node:vm");
  const start = html.indexOf("function isValidSolanaPublicKey(");
  assert.notEqual(start, -1, "Solana public-key validator is present");
  const end = html.indexOf("\n}", start);
  assert.notEqual(end, -1, "Solana public-key validator is complete");
  const source = html.slice(start, end + 2);
  const validate = vm.runInNewContext("(" + source + ")");
  assert.equal(validate("11111111111111111111111111111111"), true);
  assert.equal(validate("So11111111111111111111111111111111111111112"), true);
  assert.equal(validate("1111111111111111111111111111111"), false);
  assert.equal(validate("111111111111111111111111111111111111111111111"), false);
  assert.equal(validate("0OIl111111111111111111111111111111"), false);
});

test("Sui UI validator accepts Move coin types and rejects malformed values", async () => {
  const vm = await import("node:vm");
  const start = html.indexOf("function requestNativeAddressValid(");
  assert.notEqual(start, -1, "native address validator is present");
  const end = html.indexOf("\n}", start);
  assert.notEqual(end, -1, "native address validator is complete");
  const source = html.slice(start, end + 2);
  const context = { isValidSolanaPublicKey: () => true };
  vm.runInNewContext(source + "\nglobalThis.validate = requestNativeAddressValid;", context);
  assert.equal(context.validate("sui", "0x2::sui::SUI"), true);
  assert.equal(context.validate("sui", "0x2::sui"), false);
  assert.equal(context.validate("sui", "0xzz::sui::SUI"), false);
});


test("native critical risk classifications use the red gauge color", () => {
  const start = html.indexOf("function renderNativeAnalysis(data)");
  const end = html.indexOf("\nfunction recordLiquiditySnapshot", start);
  assert.ok(start >= 0 && end > start, "native analysis renderer boundaries must exist");
  const renderer = html.slice(start, end);
  assert.match(renderer, /data\.providerClassification===\"unsafe\"/);
  assert.match(renderer, /item\.severity===\"critical\"/);
  assert.match(renderer, /critical\?\"var\(--red\)\"/);
});


test("Solana Token-2022 security signals have localized labels in all supported languages", () => {
  const keys = ["token2022PermanentDelegate","token2022TransferHook","token2022DefaultFrozen","token2022Extensions"];
  const mapStart = html.indexOf("const nativeKeyMap=");
  const mapEnd = html.indexOf(";\nconst nativeExtraLabels", mapStart);
  assert.ok(mapStart >= 0 && mapEnd > mapStart, "native signal key map must exist");
  const keyMap = html.slice(mapStart, mapEnd);
  for (const key of keys) assert.match(keyMap, new RegExp(key + ':"' + key + '"'));
  const labelsStart = html.indexOf("const nativeExtraLabels=");
  const labelsEnd = html.indexOf(";\nfunction nativeText", labelsStart);
  assert.ok(labelsStart >= 0 && labelsEnd > labelsStart, "native extra labels must exist");
  const labels = html.slice(labelsStart, labelsEnd);
  const languageLines = labels.split("\n");
  for (const lang of ["en","ru","es","de","fr","pt","tr","zh","ar","hi"]) {
    const languageBlock = languageLines.find(line => line.startsWith(lang + ":{"));
    assert.ok(languageBlock, lang + " translations must exist");
    for (const key of keys) assert.match(languageBlock, new RegExp(key + ':"[^"]+"'));
  }
});


test("native provider capability status is localized and disables only unconfigured required providers", () => {
  assert.match(html, /async function refreshNativeProviderCapabilities\(\)/);
  assert.match(html, /notificationApiUrl\+"\/capabilities"/);
  assert.match(html, /function updateNativeProviderOptions\(\)/);
  assert.match(html, /option\.disabled=!configured/);
  assert.match(html, /moduleTronButton\.disabled=nativeProviderCapabilities\.tron\?\.configured!==true/);
  assert.match(html, /tron:\{configured:/);
  assert.match(html, /solana:\{configured:/);
  assert.match(html, /bitcoin:\{configured:true\}/);
  assert.match(html, /ton:\{configured:true\}/);
  const block = html.slice(html.indexOf("const nativeErrorText="), html.indexOf("let nativeProviderCapabilities"));
  for (const lang of ["en","ru","es","de","fr","pt","tr","zh","ar","hi"]) {
    const row = block.split("\\n").find(line => line.startsWith(lang + ":{"));
    assert.ok(row, lang + " provider status text must exist");
    assert.match(row, /suffix:/);
  }
});
