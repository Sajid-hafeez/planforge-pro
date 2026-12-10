# PlanForge Pro

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Windows%2011%20%7C%20Linux-0083DB.svg)](#build-standalone-distributables)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6.svg)](tsconfig.json)

**PlanForge Pro** is an open-source, cross-platform (**Windows 11 & Linux**) desktop application for **architecture, engineering, and construction (AEC)** PDF markup, CAD dimensioning, quantity takeoffs, and drawing comparison.

Built from the ground up with **Electron, React, TypeScript, PDF.js, pdf-lib, HTML5 Canvas, and inline Vector SVG** — with zero proprietary binaries or third-party icon assets.

---

## Key Features

### High-Performance PDF Viewing
- Smooth hardware-accelerated pan and focal-point mouse-wheel zoom (up to 600%)
- Middle-mouse and `Space` + drag Hand/Pan navigation
- I-beam PDF text selection with quick Highlight / Underline / StrikeOut / Copy actions
- Rubber-band marquee zoom (`Z`) and multi-markup box selection (`V`)
- Live cursor-tracking horizontal and vertical rulers with Dark & Light CAD themes
- Split-view multi-page inspection and color-processing modes (Normal, Monochrome, Blueprint, Night)

### CAD Markups & Dimensioning
- **Click-once-to-start, click-again-to-end** (and click-and-drag) length measurements with perpendicular witness lines, outward arrowheads, and rotated dimension text with knock-out halos
- Rectangular drag shapes (`R`, `E`) with 8-handle interactive resizing
- Full markup clipboard (`Ctrl+C`, `Ctrl+X`, `Ctrl+V`, `Ctrl+D`) preserving original geometry and styling
- Revision clouds (`C`), cloud callouts (`K`), leader callouts (`Q`), text boxes (`T`), sticky notes (`N`), freehand pen (`P`), highlighters (`H`), redactions, and customizable AEC approval stamps (`S`)
- Reusable **Tool Library** templates and portable JSON markup import/export

### Custom Scale Calibration & Quantity Takeoffs
- Preset and **Custom Page Scale** (`Paper Distance = Drawing Distance`) supporting fractions (`1/4`, `3/16`, `1-1/2`), decimals (`0.25`), and architectural feet-inches (`1'-6"`)
- Full Imperial (`ft-in`, `ft`, `in`, `yd`) and Metric (`mm`, `cm`, `m`) unit selectors
- 2-point on-sheet interactive **Calibrate** tool (`M`)
- **Detail Scale Viewports** that automatically override page scale inside enlarged detail zones
- Live **Length, Polylength, Perimeter, Area (with subtractive cutouts), Volume, Wall Area, Count, Angle, Radius, Diameter, and Flood Fill** calculations
- **Markups List** with grouping, subtotals, filtering, and **Custom Formula Columns** (e.g., `(Area + Length) * UnitCost * WasteFactor`) + CSV export

### Document Workflows & Batch Automation
- **PDF Flattening**: Bake vector markups and takeoff captions directly into ISO 32000-2 PDF streams
- **PDF Binder**: Merge multiple PDF plan sets into a single package
- **Document Compare & Overlay**: Color-coded revision overlay and automatic difference clouding
- **Batch Automation Script Editor**: Run `.pfscript` automation commands (`Stamp`, `Flatten`, `Unflatten`, `MarkupSet`, `MarkupDelete`, `ColorProcess`, `PageRotation`, `InsertBlankPages`, `ColumnsExport`, `HeaderAndFooter`)

---

## Quick Start

### Prerequisites
- **Node.js** 20+ and **npm** 10+

### 1. Clone the Repository
```bash
git clone https://github.com/<your-username>/planforge-pro.git
cd planforge-pro
```
*(Or click **Code → Download ZIP** on GitHub, extract it, and open a terminal inside the extracted folder.)*

### 2. Install Dependencies
```bash
npm install
```

### 3. Run in Browser (Vite Dev Server)
```bash
npm run dev
```
Open `http://localhost:5173` in your browser.

### 4. Run as Native Desktop App (Windows & Linux)
```bash
# Development mode with live reload
npm run electron:dev

# Or build and launch production bundle
npm run electron:start
```

### 5. Run Automated Unit Tests
```bash
npm test
```

---

## Build Standalone Distributables

```bash
# Windows 11 standalone executable -> release/win-unpacked/PlanForge Pro.exe
npm run dist:win

# Linux Debian package -> release/planforge-pro_1.0.0_amd64.deb
npm run dist:deb
```

On Debian / Ubuntu Linux, install the generated `.deb` package with:
```bash
sudo dpkg -i release/planforge-pro_1.0.0_amd64.deb
planforge-pro
```

---

## Project Structure

```text
planforge-pro/
├── electron/               # Electron main & preload IPC scripts
├── public/
│   ├── fonts/              # Roboto font family (Apache License 2.0)
│   └── samples/            # Procedurally generated MIT-licensed sample blueprints
├── scripts/
│   ├── build-win.mjs       # Windows 11 standalone packager
│   ├── build-deb.mjs       # Deterministic Linux .deb packager
│   └── generate-clean-samples.mjs # Sample architectural PDF generator
├── src/
│   ├── __tests__/          # Vitest geometry, scale, formula, PDF & script tests
│   ├── components/         # Viewport, Properties Bar, Markups List, Modals, CadIcon SVG engine
│   ├── data/               # Starter presets & open-standards module spec
│   ├── types/              # TypeScript domain model
│   └── utils/              # Takeoff math, PDF flattening/binding, batch script engine
├── LICENSE                 # MIT License
└── THIRD_PARTY_NOTICES.md  # Open-source dependency & font attributions
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `V` / `Shift+V` | Select Pointer / Hand Pan Tool |
| `Shift+T` / `Z` | Select PDF Text / Marquee Zoom |
| `Space` + Drag / Middle-Click | Pan viewport at any time |
| `Mouse Wheel` | Focal-point Zoom In / Out |
| `R` / `E` / `L` / `A` | Rectangle / Ellipse / Line / Arrow |
| `C` / `K` / `Q` / `T` | Revision Cloud / Cloud Callout / Callout / Text Box |
| `M` / `J` | Calibrate Scale / Flood Fill |
| `Ctrl+C` / `Ctrl+X` / `Ctrl+V` / `Ctrl+D` | Copy / Cut / Paste / Duplicate Selected Markups |
| `Alt+U` / `Alt+X` / `Alt+L` | Toggle Measurements / Tool Library / Markups List |

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

PlanForge Pro is released under the [MIT License](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for open-source library and font attributions.
