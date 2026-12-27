"use strict";

const vscode = require("vscode");
const {
  CANONICAL_GROUPS,
  isCanonicalGroup,
  isValidLayerName,
  checkSymmetryPairs,
  lintManifest,
  parseManifestJson,
  parseLayerNamesInput,
  getSampleManifest,
} = require("./lib/live2d-psd-lint");

async function showResultWithCopy(summary) {
  const action = await vscode.window.showInformationMessage(summary, "Copy Result");
  if (action === "Copy Result") {
    await vscode.env.clipboard.writeText(summary);
  }
}

function activate(context) {
  const lintCmd = vscode.commands.registerCommand("live2dPsdLint.lintActiveManifest", async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showWarningMessage("Open a Live2D PSD layer manifest JSON file in the active editor first.");
      return;
    }
    try {
      const layers = parseManifestJson(editor.document.getText());
      const report = lintManifest(layers);
      const errPreview = report.errors.length > 0 ? ` | First error: ${report.errors[0]}` : "";
      const warnPreview = report.warnings.length > 0 ? ` | First warning: ${report.warnings[0]}` : "";
      const summary =
        `Live2D PSD Lint: ${report.valid ? "PASS" : "FAIL"} | Score: ${report.score}/100 (${report.tier}) | ` +
        `Errors: ${report.errors.length} | Warnings: ${report.warnings.length}${errPreview}${warnPreview}`;
      await showResultWithCopy(summary);
    } catch (err) {
      vscode.window.showErrorMessage(String(err.message || err));
    }
  });

  const symCmd = vscode.commands.registerCommand("live2dPsdLint.checkSymmetry", async () => {
    const raw = await vscode.window.showInputBox({
      prompt: "Enter layer names separated by commas or semicolons (e.g. Eye_L, Eye_R, Brow_L)",
      placeHolder: "Eye_L, Eye_R, Brow_L, Brow_R",
    });
    if (!raw) return;
    try {
      const layers = parseLayerNamesInput(raw);
      const result = checkSymmetryPairs(layers);
      const matched = result.matchedPairs.length > 0 ? result.matchedPairs.join(", ") : "none";
      const missing = result.unpaired.length > 0 ? result.unpaired.join(", ") : "none";
      const summary =
        `Symmetry: ${result.symmetric ? "BALANCED" : "UNPAIRED"} | ` +
        `Matched stems (${result.totalPairsFound}): [${matched}] | Unpaired: [${missing}]`;
      await showResultWithCopy(summary);
    } catch (err) {
      vscode.window.showErrorMessage(String(err.message || err));
    }
  });

  const validateCmd = vscode.commands.registerCommand("live2dPsdLint.validateLayerName", async () => {
    const raw = await vscode.window.showInputBox({
      prompt: `Enter layerName, group (canonical groups: ${CANONICAL_GROUPS.join(", ")})`,
      placeHolder: "Eye_White_L, eyes",
    });
    if (!raw) return;
    const parts = raw.split(",").map((s) => s.trim());
    const name = parts[0] || "";
    const group = parts[1] || "";
    const nameOk = isValidLayerName(name);
    const groupOk = group ? isCanonicalGroup(group) : false;
    const summary =
      `Layer "${name}": name=${nameOk ? "VALID" : "INVALID"} | ` +
      `group="${group || "(empty)"}" (${groupOk ? "CANONICAL" : "NON-CANONICAL"})`;
    await showResultWithCopy(summary);
  });

  const sampleCmd = vscode.commands.registerCommand("live2dPsdLint.insertSampleManifest", async () => {
    const content = JSON.stringify(getSampleManifest(), null, 2) + "\n";
    const doc = await vscode.workspace.openTextDocument({
      language: "json",
      content,
    });
    await vscode.window.showTextDocument(doc);
  });

  context.subscriptions.push(lintCmd, symCmd, validateCmd, sampleCmd);
}

function deactivate() {}

module.exports = { activate, deactivate };
