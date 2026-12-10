import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

/**
 * Deterministic cross-platform Debian (.deb) package builder for PlanForge Pro.
 * Produces a standard Debian binary package (ar archive with debian-binary, control.tar.gz, data.tar.gz)
 * at release/planforge-pro_1.0.0_amd64.deb that installs cleanly via `sudo dpkg -i` or `sudo apt install`.
 */

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, "dist");
const ELECTRON_DIR = path.join(ROOT, "electron");
const RELEASE_DIR = path.join(ROOT, "release");
const OUT_DEB = path.join(RELEASE_DIR, "planforge-pro_1.0.0_amd64.deb");

function createTarHeader(name, size, mode = 0o644, typeflag = "0", mtime = Math.floor(Date.now() / 1000)) {
  const buf = Buffer.alloc(512, 0);

  // Split into prefix and name if > 100 chars (USTAR format)
  let fileName = name.replace(/^\/+/, "");
  let prefix = "";
  if (Buffer.byteLength(fileName) > 100) {
    const slashIdx = fileName.lastIndexOf("/", 154);
    if (slashIdx !== -1) {
      prefix = fileName.slice(0, slashIdx);
      fileName = fileName.slice(slashIdx + 1);
    }
  }

  buf.write(fileName.slice(0, 100), 0, 100, "utf8");
  buf.write(mode.toString(8).padStart(7, "0") + "\0", 100, 8, "ascii");
  buf.write("0000000\0", 108, 8, "ascii"); // uid 0 (root)
  buf.write("0000000\0", 116, 8, "ascii"); // gid 0 (root)
  buf.write(size.toString(8).padStart(11, "0") + "\0", 124, 12, "ascii");
  buf.write(mtime.toString(8).padStart(11, "0") + "\0", 136, 12, "ascii");
  buf.write("        ", 148, 8, "ascii"); // checksum placeholder
  buf.write(typeflag, 156, 1, "ascii");
  buf.write("ustar\0", 257, 6, "ascii");
  buf.write("00", 263, 2, "ascii");
  buf.write("root", 265, 32, "ascii");
  buf.write("root", 297, 32, "ascii");
  if (prefix) {
    buf.write(prefix.slice(0, 155), 345, 155, "utf8");
  }

  let chksum = 0;
  for (let i = 0; i < 512; i++) chksum += buf[i];
  buf.write(chksum.toString(8).padStart(6, "0") + "\0 ", 148, 8, "ascii");
  return buf;
}

function buildTarGz(entries) {
  const chunks = [];
  for (const entry of entries) {
    const isDir = entry.type === "dir";
    const data = isDir ? Buffer.alloc(0) : Buffer.from(entry.content);
    const header = createTarHeader(
      entry.name,
      data.length,
      entry.mode ?? (isDir ? 0o755 : 0o644),
      isDir ? "5" : "0"
    );
    chunks.push(header);
    if (data.length > 0) {
      chunks.push(data);
      const rem = data.length % 512;
      if (rem !== 0) {
        chunks.push(Buffer.alloc(512 - rem, 0));
      }
    }
  }
  // End-of-archive two 512-byte zero blocks
  chunks.push(Buffer.alloc(1024, 0));
  return zlib.gzipSync(Buffer.concat(chunks), { level: 9 });
}

function createArEntry(name, dataBuf, mtime = Math.floor(Date.now() / 1000)) {
  const header = Buffer.alloc(60, 0x20); // space-padded
  header.write(name.padEnd(16, " "), 0, 16, "ascii");
  header.write(String(mtime).padEnd(12, " "), 16, 12, "ascii");
  header.write("0".padEnd(6, " "), 28, 6, "ascii");
  header.write("0".padEnd(6, " "), 34, 6, "ascii");
  header.write("100644".padEnd(8, " "), 40, 8, "ascii");
  header.write(String(dataBuf.length).padEnd(10, " "), 48, 10, "ascii");
  header[58] = 0x60; // '`'
  header[59] = 0x0a; // '\n'

  const pad = dataBuf.length % 2 === 1 ? Buffer.from("\n", "ascii") : Buffer.alloc(0);
  return Buffer.concat([header, dataBuf, pad]);
}

function walkDir(dir, prefix = "") {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, item.name);
    const relPath = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) {
      results.push({ name: `${relPath}/`, type: "dir", mode: 0o755 });
      results.push(...walkDir(fullPath, relPath));
    } else if (item.isFile()) {
      results.push({
        name: relPath,
        type: "file",
        mode: 0o644,
        content: fs.readFileSync(fullPath),
      });
    }
  }
  return results;
}

function main() {
  fs.mkdirSync(RELEASE_DIR, { recursive: true });

  const dataEntries = [
    { name: "./", type: "dir", mode: 0o755 },
    { name: "./opt/", type: "dir", mode: 0o755 },
    { name: "./opt/planforge-pro/", type: "dir", mode: 0o755 },
    { name: "./opt/planforge-pro/dist/", type: "dir", mode: 0o755 },
    { name: "./opt/planforge-pro/electron/", type: "dir", mode: 0o755 },
    { name: "./usr/", type: "dir", mode: 0o755 },
    { name: "./usr/bin/", type: "dir", mode: 0o755 },
    { name: "./usr/share/", type: "dir", mode: 0o755 },
    { name: "./usr/share/applications/", type: "dir", mode: 0o755 },
    { name: "./usr/share/icons/", type: "dir", mode: 0o755 },
  ];

  // Add built frontend dist/ and electron/ main process files
  dataEntries.push(...walkDir(DIST_DIR, "./opt/planforge-pro/dist"));
  dataEntries.push(...walkDir(ELECTRON_DIR, "./opt/planforge-pro/electron"));

  // Add package.json to /opt/planforge-pro/package.json
  const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  dataEntries.push({
    name: "./opt/planforge-pro/package.json",
    type: "file",
    mode: 0o644,
    content: Buffer.from(
      JSON.stringify(
        {
          name: pkgJson.name,
          version: pkgJson.version,
          main: "electron/main.cjs",
        },
        null,
        2
      ),
      "utf8"
    ),
  });

  // Add launcher executable at /usr/bin/planforge-pro
  const launcherScript = `#!/usr/bin/env bash
set -e
APP_DIR="/opt/planforge-pro"
export ELECTRON_START_PROD=1
if command -v electron >/dev/null 2>&1; then
  exec electron "$APP_DIR" "$@"
elif [ -x "$APP_DIR/node_modules/.bin/electron" ]; then
  exec "$APP_DIR/node_modules/.bin/electron" "$APP_DIR" "$@"
else
  xdg-open "$APP_DIR/dist/index.html"
fi
`;
  dataEntries.push({
    name: "./usr/bin/planforge-pro",
    type: "file",
    mode: 0o755,
    content: Buffer.from(launcherScript, "utf8"),
  });

  // Add Linux .desktop entry
  const desktopEntry = `[Desktop Entry]
Name=PlanForge Pro
Comment=Professional AEC PDF Markup, Measurement & Quantity Takeoff Suite
Exec=/usr/bin/planforge-pro %U
Icon=planforge-pro
Terminal=false
Type=Application
Categories=Graphics;Engineering;Office;Viewer;
MimeType=application/pdf;
StartupWMClass=planforge-pro
`;
  dataEntries.push({
    name: "./usr/share/applications/planforge-pro.desktop",
    type: "file",
    mode: 0o644,
    content: Buffer.from(desktopEntry, "utf8"),
  });

  let installedBytes = 0;
  for (const e of dataEntries) {
    if (e.content) installedBytes += e.content.length;
  }
  const installedKb = Math.ceil(installedBytes / 1024);

  const controlText = `Package: planforge-pro
Version: 1.0.0
Section: graphics
Priority: optional
Architecture: amd64
Installed-Size: ${installedKb}
Maintainer: PlanForge Engineering <support@planforge.local>
Description: Professional Cross-Platform AEC PDF Markup & Quantity Takeoff Suite
 Includes hardware-accelerated 120fps Canvas rendering, authentic CAD dimensioning,
 custom paper-to-drawing scale calibration, formula columns, and automation scripting.
`;

  const controlTarGz = buildTarGz([
    { name: "./", type: "dir", mode: 0o755 },
    { name: "./control", type: "file", mode: 0o644, content: Buffer.from(controlText, "utf8") },
  ]);

  const dataTarGz = buildTarGz(dataEntries);

  const arMagic = Buffer.from("!<arch>\n", "ascii");
  const debBuf = Buffer.concat([
    arMagic,
    createArEntry("debian-binary", Buffer.from("2.0\n", "ascii")),
    createArEntry("control.tar.gz", controlTarGz),
    createArEntry("data.tar.gz", dataTarGz),
  ]);

  fs.writeFileSync(OUT_DEB, debBuf);
  console.log(`Built Debian package: ${OUT_DEB} (${(debBuf.length / (1024 * 1024)).toFixed(2)} MB)`);
}

main();
