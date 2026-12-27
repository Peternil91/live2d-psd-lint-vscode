"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  CANONICAL_GROUPS,
  isCanonicalGroup,
  isValidLayerName,
  findUnpairedSymmetry,
  checkSymmetryPairs,
  lintManifest,
  rigReadinessScore,
  parseManifestJson,
  parseLayerNamesInput,
  getSampleManifest,
} = require("../lib/live2d-psd-lint");

test("complete sample manifest scores 100 and is valid", () => {
  const layers = getSampleManifest();
  const report = lintManifest(layers);
  assert.equal(report.valid, true);
  assert.equal(report.score, 100);
  assert.equal(report.tier, "ready");
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.groupCounts.eyes, 4);
  assert.equal(report.groupCounts.hair, 2);
  assert.equal(report.groupCounts.head, 0);
  assert.equal(CANONICAL_GROUPS.length, 7);
});

test("empty manifest is invalid with score 0", () => {
  const report = lintManifest([]);
  assert.equal(report.valid, false);
  assert.equal(report.score, 0);
  assert.equal(report.tier, "incomplete");
  assert.equal(report.errors.length, 1);
});

test("detects unknown and empty canonical groups", () => {
  assert.equal(isCanonicalGroup("Eyes"), true);
  assert.equal(isCanonicalGroup("background"), false);
  const layers = getSampleManifest();
  layers.push({ name: "BG_Sky", group: "background", depth: 1, width: 1920, height: 1080, opacity: 1.0 });
  layers.push({ name: "Loose_Layer", group: "  ", depth: 1, width: 200, height: 200, opacity: 1.0 });
  const report = lintManifest(layers);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some((e) => e.includes("unknown part group")));
  assert.ok(report.errors.some((e) => e.includes("empty part group")));
  assert.equal(report.groupCounts.background, 1);
});

test("detects unpaired _L / _R symmetry layers deterministically", () => {
  const layers = getSampleManifest().filter((l) => l.name !== "Brow_R");
  layers.push({ name: "Ear_R", group: "head", depth: 2, width: 120, height: 160, opacity: 1.0 });
  assert.deepEqual(findUnpairedSymmetry(layers), ["Brow_L", "Ear_R"]);
  const sym = checkSymmetryPairs(layers);
  assert.equal(sym.symmetric, false);
  assert.deepEqual(sym.matchedPairs, ["Eye_White", "Iris"]);
  const report = lintManifest(layers);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some((e) => e.includes('"Brow_L"') && e.includes('"Brow_R"')));
  assert.ok(report.errors.some((e) => e.includes('"Ear_R"') && e.includes('"Ear_L"')));
});

test("detects duplicates, invalid names, excessive depth, zero opacity, and zero dimensions", () => {
  assert.equal(isValidLayerName("Eye_White_L"), true);
  assert.equal(isValidLayerName("Face/Base"), false);
  assert.equal(isValidLayerName(" Leading"), false);
  assert.equal(isValidLayerName("   "), false);

  const layers = getSampleManifest();
  layers.push({ name: "Face_Base", group: "face", depth: 1, width: 1024, height: 1024, opacity: 1.0 });
  layers.push({ name: "Bad/Name", group: "accessories", depth: 5, width: 0, height: 100, opacity: 0.0 });
  const report = lintManifest(layers);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some((e) => e.includes("Duplicate layer name")));
  assert.ok(report.errors.some((e) => e.includes("invalid characters")));
  assert.ok(report.warnings.some((w) => w.includes("Excessive nesting depth")));
  assert.ok(report.warnings.some((w) => w.includes("Zero-opacity")));
  assert.ok(report.warnings.some((w) => w.includes("Zero-dimension")));
  assert.ok(report.score < 80);
});

test("partial rig coverage reduces score deterministically", () => {
  const minimal = [
    { name: "Face_Base", group: "face", depth: 1, width: 1024, height: 1024, opacity: 1.0 },
    { name: "Mouth", group: "mouth", depth: 1, width: 180, height: 80, opacity: 1.0 },
    { name: "Hair_Front", group: "hair", depth: 1, width: 1024, height: 900, opacity: 1.0 },
  ];
  const report = lintManifest(minimal);
  assert.equal(report.valid, true);
  assert.equal(report.score, 40);
  assert.equal(rigReadinessScore(minimal), 40);
});

test("parseManifestJson and parseLayerNamesInput validate inputs", () => {
  const rawArr = JSON.stringify(getSampleManifest());
  assert.equal(parseManifestJson(rawArr).length, 12);
  const rawObj = JSON.stringify({ layers: getSampleManifest() });
  assert.equal(parseManifestJson(rawObj).length, 12);
  assert.throws(() => parseManifestJson("{bad json"));
  assert.throws(() => parseManifestJson('{"foo": 1}'));

  const parsed = parseLayerNamesInput("Eye_L, Eye_R; Brow_L");
  assert.equal(parsed.length, 3);
  assert.deepEqual(findUnpairedSymmetry(parsed), ["Brow_L"]);
  assert.throws(() => parseLayerNamesInput("   "));
});

test("package.json declares valid extension metadata and commands", () => {
  const pkgPath = path.resolve(__dirname, "..", "package.json");
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  assert.equal(pkg.name, "live2d-psd-lint");
  assert.equal(pkg.publisher, "visualcraft-lab");
  assert.equal(pkg.version, "0.1.0");
  assert.equal(pkg.contributes.commands.length, 4);
});
