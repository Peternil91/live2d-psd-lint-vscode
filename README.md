# Live2D PSD Layer Lint for VS Code

Lightweight, zero-dependency VS Code extension for offline Live2D Cubism PSD layer manifest linting, `_L` / `_R` anatomical symmetry checks, and deterministic rig readiness scoring (`0-100`) directly from the Command Palette.

All checks execute locally in Node.js with zero external API keys and zero network calls.

## Commands

Open the Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`) and run:

- **Live2D PSD Lint: Lint Active Layer Manifest JSON** — validates the active JSON layer manifest against the 7 canonical Live2D part groups (`head`, `face`, `eyes`, `mouth`, `hair`, `body`, `accessories`), Cubism-safe naming, duplicate detection, folder depth (`<= 4`), opacity/dimension hygiene, `_L` / `_R` pairing, and computes a deterministic `0-100` rig readiness score.
- **Live2D PSD Lint: Check `_L` / `_R` Layer Symmetry** — parses a comma- or semicolon-separated list of layer names and flags any missing left/right counterpart.
- **Live2D PSD Lint: Validate Layer Name & Canonical Group** — verifies whether a single layer name uses safe Cubism characters and belongs to one of the 7 canonical part groups.
- **Live2D PSD Lint: Open Sample Layer Manifest JSON** — opens a ready-to-lint starter manifest in a new JSON tab.

Every lint command lets you copy the summary to your clipboard in one click.

## Reference & Online Live2D Studio

When preparing 2D VTuber character art, 4-state PNGTuber sprites, or running progressive Live2D PSD layer splitting into 20+ rig-ready named layers with occlusion inpainting:

- [MakeVTuber](https://makevtuber.com/)
- [Live2D Layer Splitter](https://makevtuber.com/live2d-layer-splitter)
- [Live2D PSD Guide](https://makevtuber.com/live2d-psd-guide)

## License

MIT
