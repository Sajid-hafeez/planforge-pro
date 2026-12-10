const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 980,
    minWidth: 1080,
    minHeight: 700,
    frame: false,
    backgroundColor: "#2e2e2e",
    title: "PlanForge Pro",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || "http://localhost:5173";
  const indexHtml = path.join(__dirname, "..", "dist", "index.html");
  const isStandaloneBundle = __dirname.includes(path.join("resources", "app")) || __dirname.startsWith("/opt/");

  if (!app.isPackaged && !isStandaloneBundle && process.env.ELECTRON_START_PROD !== "1") {
    mainWindow.loadURL(devUrl).catch(() => {
      if (fs.existsSync(indexHtml)) {
        mainWindow.loadFile(indexHtml);
      }
    });
  } else {
    mainWindow.loadFile(indexHtml);
  }
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

// Cross-platform IPC handlers for Linux & Windows native file dialogs and system info
ipcMain.handle("planforge:get-platform-info", () => {
  return {
    platform: process.platform,
    arch: process.arch,
    release: os.release(),
    hostname: os.hostname(),
    username: os.userInfo().username || "Engineer",
    isLinux: process.platform === "linux",
    isWindows: process.platform === "win32",
    electronVersion: process.versions.electron,
    nodeVersion: process.versions.node,
  };
});

ipcMain.handle("planforge:open-pdf-dialog", async () => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Open PDF Document",
    filters: [
      { name: "PDF Documents", extensions: ["pdf"] },
      { name: "All Files", extensions: ["*"] },
    ],
    properties: ["openFile", "multiSelections"],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths.map((filePath) => ({
    name: path.basename(filePath),
    path: filePath,
    bytesBase64: fs.readFileSync(filePath).toString("base64"),
  }));
});

ipcMain.handle("planforge:save-file-dialog", async (_event, payload) => {
  if (!mainWindow) return false;
  const { defaultName, bytesBase64, filters } = payload;
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "Save File",
    defaultPath: defaultName || "Document.pdf",
    filters: filters || [{ name: "PDF Document", extensions: ["pdf"] }],
  });
  if (result.canceled || !result.filePath) return false;
  fs.writeFileSync(result.filePath, Buffer.from(bytesBase64, "base64"));
  return result.filePath;
});

ipcMain.handle("planforge:window-minimize", () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.handle("planforge:window-maximize", () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});

ipcMain.handle("planforge:window-close", () => {
  if (mainWindow) mainWindow.close();
});
