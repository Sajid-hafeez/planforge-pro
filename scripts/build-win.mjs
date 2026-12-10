import fs from "node:fs";
import path from "node:path";

/**
 * Deterministic Windows 11 Native Standalone App Packager for PlanForge Pro.
 * Bundles the pre-extracted Electron 33 x64 runtime with the compiled production `dist/` and `electron/`
 * into `release/win-unpacked/PlanForge Pro.exe` with zero network downloads required.
 */

const ROOT = process.cwd();
const ELECTRON_DIST = path.join(ROOT, "node_modules", "electron", "dist");
const OUT_WIN_DIR = path.join(ROOT, "release", "win-unpacked");
const APP_RESOURCES_DIR = path.join(OUT_WIN_DIR, "resources", "app");

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const item of fs.readdirSync(src)) {
      copyRecursive(path.join(src, item), path.join(dest, item));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function main() {
  console.log("Packaging Windows 11 native standalone app into release/win-unpacked...");
  fs.mkdirSync(OUT_WIN_DIR, { recursive: true });

  // 1. Copy Electron x64 runtime binaries
  copyRecursive(ELECTRON_DIST, OUT_WIN_DIR);

  // Remove default_app.asar so Electron boots our resources/app directly
  const defaultAppAsar = path.join(OUT_WIN_DIR, "resources", "default_app.asar");
  if (fs.existsSync(defaultAppAsar)) {
    fs.unlinkSync(defaultAppAsar);
  }

  // 2. Copy compiled dist/ and electron/ into resources/app/
  fs.mkdirSync(APP_RESOURCES_DIR, { recursive: true });
  copyRecursive(path.join(ROOT, "dist"), path.join(APP_RESOURCES_DIR, "dist"));
  copyRecursive(path.join(ROOT, "electron"), path.join(APP_RESOURCES_DIR, "electron"));

  // Write production package.json into resources/app/package.json
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  fs.writeFileSync(
    path.join(APP_RESOURCES_DIR, "package.json"),
    JSON.stringify(
      {
        name: pkg.name,
        productName: "PlanForge Pro",
        version: pkg.version,
        main: "electron/main.cjs",
      },
      null,
      2
    ),
    "utf8"
  );

  // 3. Rename/copy electron.exe to "PlanForge Pro.exe"
  const srcExe = path.join(OUT_WIN_DIR, "electron.exe");
  const targetExe = path.join(OUT_WIN_DIR, "PlanForge Pro.exe");
  if (fs.existsSync(srcExe)) {
    fs.copyFileSync(srcExe, targetExe);
  }

  console.log(`Built Windows 11 native executable: ${targetExe}`);
}

main();
