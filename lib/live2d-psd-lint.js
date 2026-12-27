"use strict";

/**
 * Zero-dependency Live2D Cubism PSD layer manifest linter.
 * Validates canonical 7-part groups, Cubism-safe naming, _L/_R symmetry pairing,
 * nesting depth, opacity/dimension hygiene, and deterministic rig readiness score (0-100).
 *
 * Online reference: https://makevtuber.com/live2d-layer-splitter
 */

const CANONICAL_GROUPS = Object.freeze([
  "head",
  "face",
  "eyes",
  "mouth",
  "hair",
  "body",
  "accessories",
]);

const CANONICAL_GROUP_SET = new Set(CANONICAL_GROUPS);
const MAX_NESTING_DEPTH = 4;
const SAFE_NAME_RE = /^[A-Za-z0-9_.\- ]+$/;

function isCanonicalGroup(group) {
  if (typeof group !== "string") return false;
  return CANONICAL_GROUP_SET.has(group.trim().toLowerCase());
}

function isValidLayerName(name) {
  if (typeof name !== "string") return false;
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length !== name.length) {
    return false;
  }
  return SAFE_NAME_RE.test(name);
}

function isVisibleLayer(layer) {
  return (
    Number.isFinite(layer.width) &&
    Number.isFinite(layer.height) &&
    Number.isFinite(layer.opacity) &&
    layer.width > 0 &&
    layer.height > 0 &&
    layer.opacity > 0 &&
    layer.opacity <= 1
  );
}

function containsAny(haystack, needles) {
  return needles.some((needle) => haystack.includes(needle));
}

function initGroupCounts() {
  const counts = {};
  for (const group of CANONICAL_GROUPS) {
    counts[group] = 0;
  }
  return counts;
}

function findUnpairedSymmetry(layers) {
  const leftStems = new Set();
  const rightStems = new Set();

  for (const layer of layers) {
    const trimmed = String(layer && layer.name !== undefined ? layer.name : "").trim();
    if (trimmed.endsWith("_L") && trimmed.length > 2) {
      leftStems.add(trimmed.slice(0, -2));
    } else if (trimmed.endsWith("_R") && trimmed.length > 2) {
      rightStems.add(trimmed.slice(0, -2));
    }
  }

  const unpaired = [];
  for (const stem of leftStems) {
    if (!rightStems.has(stem)) {
      unpaired.push(`${stem}_L`);
    }
  }
  for (const stem of rightStems) {
    if (!leftStems.has(stem)) {
      unpaired.push(`${stem}_R`);
    }
  }
  unpaired.sort();
  return unpaired;
}

function checkSymmetryPairs(layers) {
  const leftStems = new Set();
  const rightStems = new Set();

  for (const layer of layers) {
    const trimmed = String(layer && layer.name !== undefined ? layer.name : "").trim();
    if (trimmed.endsWith("_L") && trimmed.length > 2) {
      leftStems.add(trimmed.slice(0, -2));
    } else if (trimmed.endsWith("_R") && trimmed.length > 2) {
      rightStems.add(trimmed.slice(0, -2));
    }
  }

  const matchedPairs = [];
  for (const stem of leftStems) {
    if (rightStems.has(stem)) {
      matchedPairs.push(stem);
    }
  }
  matchedPairs.sort();
  const unpaired = findUnpairedSymmetry(layers);

  return {
    symmetric: unpaired.length === 0,
    matchedPairs,
    unpaired,
    totalPairsFound: matchedPairs.length,
  };
}

function normalizeLayer(raw, idx) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`Layer entry #${idx} must be a JSON object.`);
  }
  return {
    name: raw.name === undefined || raw.name === null ? "" : String(raw.name),
    group: raw.group === undefined || raw.group === null ? "" : String(raw.group),
    depth: raw.depth === undefined ? 0 : Number(raw.depth),
    width: raw.width === undefined ? 0 : Number(raw.width),
    height: raw.height === undefined ? 0 : Number(raw.height),
    opacity: raw.opacity === undefined ? 1.0 : Number(raw.opacity),
  };
}

function lintManifest(rawLayers) {
  if (!Array.isArray(rawLayers)) {
    throw new Error("Layer manifest must be an array of layer descriptor objects.");
  }

  const groupCounts = initGroupCounts();
  const errors = [];
  const warnings = [];

  if (rawLayers.length === 0) {
    errors.push("Layer manifest is empty");
    return {
      valid: false,
      score: 0,
      tier: "incomplete",
      errors,
      warnings,
      groupCounts,
    };
  }

  const layers = rawLayers.map(normalizeLayer);
  const seenNames = new Set();
  const duplicateNames = new Set();
  let hygieneWarningCount = 0;

  let hasFaceBase = false;
  let eyeLayerCount = 0;
  let mouthLayerCount = 0;
  let hairLayerCount = 0;
  let hasHairFront = false;
  let hasHairBack = false;
  let bodyLayerCount = 0;

  for (let idx = 0; idx < layers.length; idx++) {
    const layer = layers[idx];
    const trimmedName = layer.name.trim();
    const displayName = trimmedName.length === 0 ? `#${idx}` : trimmedName;

    // 1. Layer name hygiene & duplicates
    if (trimmedName.length === 0) {
      errors.push(`Layer #${idx} has an empty or whitespace-only name`);
    } else {
      if (!isValidLayerName(layer.name)) {
        errors.push(
          `Layer "${displayName}" contains invalid characters or surrounding whitespace`
        );
      }
      if (trimmedName === "_L" || trimmedName === "_R") {
        errors.push(
          `Symmetry layer "${trimmedName}" is missing a base name before suffix`
        );
      }
      if (seenNames.has(trimmedName)) {
        duplicateNames.add(trimmedName);
      } else {
        seenNames.add(trimmedName);
      }
    }

    // 2. Canonical 7-part group check
    const groupLc = layer.group.trim().toLowerCase();
    if (groupLc.length === 0) {
      errors.push(`Layer "${displayName}" has an empty part group`);
    } else {
      groupCounts[groupLc] = (groupCounts[groupLc] || 0) + 1;
      if (!CANONICAL_GROUP_SET.has(groupLc)) {
        errors.push(`Layer "${displayName}" uses unknown part group "${groupLc}"`);
      }
    }

    // 3. Nesting depth, opacity, and dimensions hygiene
    if (!Number.isInteger(layer.depth) || layer.depth < 0) {
      errors.push(`Layer "${displayName}" has invalid nesting depth (${layer.depth})`);
    } else if (layer.depth > MAX_NESTING_DEPTH) {
      warnings.push(
        `Excessive nesting depth (${layer.depth} > ${MAX_NESTING_DEPTH}) on layer "${displayName}"`
      );
      hygieneWarningCount += 1;
    }

    if (!Number.isFinite(layer.opacity) || layer.opacity < 0 || layer.opacity > 1) {
      errors.push(
        `Out-of-range opacity (${layer.opacity}) on layer "${displayName}" (expected 0.0..=1.0)`
      );
    } else if (layer.opacity === 0) {
      warnings.push(`Zero-opacity invisible layer: "${displayName}"`);
      hygieneWarningCount += 1;
    }

    if (!Number.isFinite(layer.width) || !Number.isFinite(layer.height) || layer.width < 0 || layer.height < 0) {
      errors.push(
        `Invalid dimensions (${layer.width}x${layer.height}) on layer "${displayName}"`
      );
    } else if (layer.width === 0 || layer.height === 0) {
      warnings.push(
        `Zero-dimension layer (${layer.width}x${layer.height}): "${displayName}"`
      );
      hygieneWarningCount += 1;
    }

    // 4. Essential rig layer coverage (visible layers only)
    if (isVisibleLayer(layer) && trimmedName.length > 0) {
      const nameLc = trimmedName.toLowerCase();

      if (
        (groupLc === "face" || groupLc === "head") &&
        containsAny(nameLc, ["face", "skin", "head_base"])
      ) {
        hasFaceBase = true;
      }

      if (
        groupLc === "eyes" ||
        containsAny(nameLc, ["eye", "iris", "sclera", "pupil", "eyelash"])
      ) {
        eyeLayerCount += 1;
      }

      if (groupLc === "mouth" || containsAny(nameLc, ["mouth", "lip"])) {
        mouthLayerCount += 1;
      }

      if (
        groupLc === "hair" ||
        containsAny(nameLc, ["hair", "bang", "ahoge", "ponytail"])
      ) {
        hairLayerCount += 1;
        if (containsAny(nameLc, ["front", "bang", "side", "fringe"])) {
          hasHairFront = true;
        }
        if (containsAny(nameLc, ["back", "rear"])) {
          hasHairBack = true;
        }
      }

      if (
        groupLc === "body" ||
        containsAny(nameLc, ["body", "torso", "neck", "chest", "outfit", "cloth"])
      ) {
        bodyLayerCount += 1;
      }
    }
  }

  for (const dup of Array.from(duplicateNames).sort()) {
    errors.push(`Duplicate layer name: "${dup}"`);
  }

  // 5. Symmetry pairing (_L / _R)
  for (const unpaired of findUnpairedSymmetry(layers)) {
    const counterpart = unpaired.endsWith("_L")
      ? `${unpaired.slice(0, -2)}_R`
      : `${unpaired.slice(0, -2)}_L`;
    errors.push(
      `Unpaired symmetry layer: "${unpaired}" is missing matching "${counterpart}"`
    );
  }

  // 6. Essential rig layer coverage & deterministic score (0..=100)
  let coverageScore = 0;

  if (hasFaceBase) {
    coverageScore += 20;
  } else {
    warnings.push("Missing essential rig layer: face base (face/head group)");
  }

  if (eyeLayerCount === 0) {
    warnings.push("Missing essential rig layers: eyes");
  } else if (eyeLayerCount === 1) {
    coverageScore += 10;
    warnings.push(
      "Incomplete eye rig: provide paired _L/_R or open/closed/iris eye layers"
    );
  } else {
    coverageScore += 20;
  }

  if (mouthLayerCount === 0) {
    warnings.push("Missing essential rig layers: mouth");
  } else if (mouthLayerCount === 1) {
    coverageScore += 10;
    warnings.push(
      "Incomplete mouth rig: separate open/closed or upper/lower mouth layers recommended"
    );
  } else {
    coverageScore += 20;
  }

  if (hairLayerCount === 0) {
    warnings.push("Missing essential rig layers: hair");
  } else if (hasHairFront && hasHairBack) {
    coverageScore += 20;
  } else {
    coverageScore += 10;
    warnings.push(
      "Incomplete hair rig: include both front and back hair layers for head-turn parallax"
    );
  }

  if (bodyLayerCount > 0) {
    coverageScore += 20;
  } else {
    warnings.push("Missing essential rig layer: body");
  }

  const rawScore = coverageScore - errors.length * 10 - hygieneWarningCount * 3;
  const score = Math.max(0, Math.min(100, rawScore));
  const valid = errors.length === 0;
  const tier = valid && score >= 85 ? "ready" : score >= 50 ? "needs_cleanup" : "incomplete";

  return {
    valid,
    score,
    tier,
    errors,
    warnings,
    groupCounts,
  };
}

function rigReadinessScore(layers) {
  return lintManifest(layers).score;
}

function parseManifestJson(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(String(rawText || ""));
  } catch (err) {
    throw new Error(`Invalid JSON manifest: ${err.message}`);
  }
  if (Array.isArray(parsed)) {
    return parsed;
  }
  if (parsed && typeof parsed === "object" && Array.isArray(parsed.layers)) {
    return parsed.layers;
  }
  throw new Error("Expected a JSON array of layers or an object with a 'layers' array.");
}

function parseLayerNamesInput(rawText) {
  const names = String(rawText || "")
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (names.length === 0) {
    throw new Error("Enter at least one layer name (e.g. Eye_L, Eye_R, Brow_L, Brow_R).");
  }
  return names.map((name) => ({ name, group: "face", depth: 1, width: 100, height: 100, opacity: 1.0 }));
}

function getSampleManifest() {
  return [
    { name: "Face_Base", group: "face", depth: 1, width: 1024, height: 1024, opacity: 1.0 },
    { name: "Eye_White_L", group: "eyes", depth: 2, width: 240, height: 180, opacity: 1.0 },
    { name: "Eye_White_R", group: "eyes", depth: 2, width: 240, height: 180, opacity: 1.0 },
    { name: "Iris_L", group: "eyes", depth: 2, width: 120, height: 120, opacity: 1.0 },
    { name: "Iris_R", group: "eyes", depth: 2, width: 120, height: 120, opacity: 1.0 },
    { name: "Brow_L", group: "face", depth: 2, width: 160, height: 48, opacity: 1.0 },
    { name: "Brow_R", group: "face", depth: 2, width: 160, height: 48, opacity: 1.0 },
    { name: "Mouth_Open", group: "mouth", depth: 2, width: 180, height: 110, opacity: 1.0 },
    { name: "Mouth_Closed", group: "mouth", depth: 2, width: 180, height: 60, opacity: 1.0 },
    { name: "Hair_Front", group: "hair", depth: 1, width: 1024, height: 900, opacity: 1.0 },
    { name: "Hair_Back", group: "hair", depth: 1, width: 1024, height: 1280, opacity: 1.0 },
    { name: "Body_Torso", group: "body", depth: 1, width: 1200, height: 1400, opacity: 1.0 },
  ];
}

module.exports = {
  CANONICAL_GROUPS,
  MAX_NESTING_DEPTH,
  isCanonicalGroup,
  isValidLayerName,
  isVisibleLayer,
  findUnpairedSymmetry,
  checkSymmetryPairs,
  lintManifest,
  rigReadinessScore,
  parseManifestJson,
  parseLayerNamesInput,
  getSampleManifest,
};
