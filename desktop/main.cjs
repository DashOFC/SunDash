const { app, BrowserWindow, ipcMain, dialog, shell, Notification, Menu } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs");
const path = require("node:path");
const GameManager = require("./game-manager.cjs");

const APP_URL = "https://sundash.vercel.app/";
let mainWindow = null;
let updateCheckRunning = false;

autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;
autoUpdater.allowDowngrade = false;

function sendUpdateStatus(state, message, version) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send("sundash:update-status", { state, message, version: version || null, installedVersion: app.getVersion() });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 900,
    minHeight: 650,
    title: "SunDash",
    backgroundColor: "#080d1b",
    autoHideMenuBar: true,
    webPreferences: {
      preload: require("node:path").join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(APP_URL)) {
      event.preventDefault();
      if (url.startsWith("https://") || url.startsWith("http://")) shell.openExternal(url);
    }
  });

  mainWindow.loadURL(APP_URL);
  mainWindow.on("closed", () => { mainWindow = null; });
}

async function checkForUpdates() {
  if (!app.isPackaged) {
    return { status: "dev", message: "A verificação de atualizações fica disponível na versão instalada." };
  }
  if (updateCheckRunning) {
    return { status: "checking", message: "A verificação já está em andamento." };
  }

  updateCheckRunning = true;
  sendUpdateStatus("checking", "Verificando se existe uma versão mais recente do SunDash…");
  try {
    const result = await autoUpdater.checkForUpdates();
    const version = result && result.updateInfo ? result.updateInfo.version : null;
    if (version && version !== app.getVersion()) {
      sendUpdateStatus("available", "Atualização " + version + " encontrada. Baixando em segundo plano…", version);
      return { status: "available", version, message: "Atualização " + version + " encontrada. O download está acontecendo em segundo plano." };
    }
    sendUpdateStatus("not-available", "Você já está usando a versão mais recente do SunDash.");
    return { status: "not-available", message: "Você já está usando a versão mais recente do SunDash." };
  } catch (error) {
    const message = error && error.message ? error.message : "Não foi possível consultar as atualizações.";
    sendUpdateStatus("error", "Falha ao verificar atualizações: " + message);
    return { status: "error", message };
  } finally {
    updateCheckRunning = false;
  }
}

autoUpdater.on("checking-for-update", () => {
  sendUpdateStatus("checking", "Verificando atualizações do SunDash…");
});

autoUpdater.on("update-available", (info) => {
  sendUpdateStatus("available", "Atualização " + info.version + " encontrada. Baixando em segundo plano…", info.version);
});

autoUpdater.on("update-not-available", () => {
  sendUpdateStatus("not-available", "Você já está usando a versão mais recente do SunDash.");
});

autoUpdater.on("download-progress", (progress) => {
  const percent = Math.max(0, Math.min(100, Math.round(progress.percent || 0)));
  sendUpdateStatus("downloading", "Baixando atualização do SunDash: " + percent + "%.");
});

autoUpdater.on("update-downloaded", (info) => {
  // A instalação acontece automaticamente ao encerrar o app (autoInstallOnAppQuit).
  // Evita diálogos repetidos a cada abertura do launcher.
  sendUpdateStatus("downloaded", "Atualização " + info.version + " pronta. Ela será instalada quando você fechar o SunDash.", info.version);
});

autoUpdater.on("error", (error) => {
  const message = error && error.message ? error.message : "Erro desconhecido no atualizador.";
  sendUpdateStatus("error", "Não foi possível atualizar o SunDash: " + message);
});

let gameManager = null;
ipcMain.handle("sundash:check-for-updates", () => checkForUpdates());
ipcMain.handle("sundash:get-game-install-info", () => gameManager.detectInstallations());
ipcMain.handle("sundash:get-preferred-game", () => gameManager.getPreferredGame());
ipcMain.handle("sundash:set-preferred-game", (_event, source) => gameManager.setPreferredGame(source));
ipcMain.handle("sundash:get-loader-status", () => gameManager.getLoaderStatus());
ipcMain.handle("sundash:get-bepinex-download-status", () => gameManager.getBepInExDownloadStatus());
ipcMain.handle("sundash:install-bepinex", () => gameManager.installBepInEx());
ipcMain.handle("sundash:open-among-us", (_event, selectedModsJson) => gameManager.openAmongUs(selectedModsJson));
ipcMain.handle("sundash:stop-among-us", () => gameManager.stopAmongUs());
ipcMain.handle("sundash:export-diagnostics", () => gameManager.exportDiagnostics(mainWindow));
ipcMain.handle("sundash:open-innersloth-accounts", () => shell.openExternal("https://accounts.innersloth.com/account-management"));

app.whenReady().then(() => {
  gameManager = new GameManager({ app, shell, dialog, onLoaderDownloadStatus: (status) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("sundash:bepinex-download-status", status); } });
  Menu.setApplicationMenu(null);
  createWindow();
  gameManager.preloadBepInEx().catch(() => {});
  setTimeout(() => {
    if (app.isPackaged) checkForUpdates();
  }, 5000);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
