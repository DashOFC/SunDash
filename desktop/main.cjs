const { app, BrowserWindow, ipcMain, dialog, shell, Notification, Menu } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const APP_URL = "https://sundash.vercel.app/";
let mainWindow = null;
let updateCheckRunning = false;

autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;
autoUpdater.allowDowngrade = false;

function sendUpdateStatus(state, message, version) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send("sundash:update-status", { state, message, version: version || null });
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

function findAmongUsExecutable() {
  const steamRoots = new Set();
  const programFiles = process.env["ProgramFiles"] || "C:\\Program Files";
  const programFilesX86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const localAppData = process.env.LOCALAPPDATA || "";
  [
    path.join(programFilesX86, "Steam"),
    path.join(programFiles, "Steam"),
    localAppData ? path.join(localAppData, "Programs", "Steam") : ""
  ].filter(Boolean).forEach(root => steamRoots.add(root));

  for (const root of [...steamRoots]) {
    const libraryFile = path.join(root, "steamapps", "libraryfolders.vdf");
    try {
      const vdf = fs.readFileSync(libraryFile, "utf8");
      for (const match of vdf.matchAll(/"path"\s+"([^"]+)"/g)) {
        steamRoots.add(match[1].replace(/\\\\/g, "\\"));
      }
    } catch (_) {}
  }

  for (const root of steamRoots) {
    const executable = path.join(root, "steamapps", "common", "Among Us", "Among Us.exe");
    if (fs.existsSync(executable)) return executable;
  }
  return null;
}

function openAmongUsOnWindows() {
  const executable = findAmongUsExecutable();
  if (executable) {
    const child = spawn(executable, [], { detached: true, stdio: "ignore", cwd: path.dirname(executable) });
    child.unref();
    return { status: "opened", message: "Among Us foi iniciado pela biblioteca Steam." };
  }

  const steamRoots = [
    path.join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "Steam"),
    path.join(process.env["ProgramFiles"] || "C:\\Program Files", "Steam")
  ];
  const steamExe = steamRoots.map(root => path.join(root, "steam.exe")).find(file => fs.existsSync(file));
  if (steamExe) {
    const child = spawn(steamExe, ["-applaunch", "945360"], { detached: true, stdio: "ignore", cwd: path.dirname(steamExe) });
    child.unref();
    return { status: "steam-launch-requested", message: "O Steam recebeu o pedido para abrir Among Us. Se o jogo não estiver instalado, instale-o pela biblioteca Steam." };
  }
  return { status: "not-installed", message: "Não encontrei Among Us nem o Steam neste computador. Instale o jogo pela Steam e tente novamente." };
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
  const message = "A versão " + info.version + " está disponível e será baixada em segundo plano.";
  sendUpdateStatus("available", message, info.version);
  if (Notification.isSupported()) {
    new Notification({ title: "Atualização do SunDash disponível", body: message }).show();
  }
});

autoUpdater.on("update-not-available", () => {
  sendUpdateStatus("not-available", "Você já está usando a versão mais recente do SunDash.");
});

autoUpdater.on("download-progress", (progress) => {
  const percent = Math.max(0, Math.min(100, Math.round(progress.percent || 0)));
  sendUpdateStatus("downloading", "Baixando atualização do SunDash: " + percent + "%.");
});

autoUpdater.on("update-downloaded", async (info) => {
  sendUpdateStatus("downloaded", "Atualização " + info.version + " pronta. Reinicie o SunDash para instalar.", info.version);
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const choice = await dialog.showMessageBox(mainWindow, {
    type: "info",
    title: "Atualização pronta",
    message: "A atualização " + info.version + " do SunDash foi baixada.",
    detail: "Deseja reiniciar agora para concluir a instalação?",
    buttons: ["Reiniciar agora", "Mais tarde"],
    defaultId: 0,
    cancelId: 1
  });
  if (choice.response === 0) autoUpdater.quitAndInstall();
});

autoUpdater.on("error", (error) => {
  const message = error && error.message ? error.message : "Erro desconhecido no atualizador.";
  sendUpdateStatus("error", "Não foi possível atualizar o SunDash: " + message);
});

ipcMain.handle("sundash:check-for-updates", () => checkForUpdates());
ipcMain.handle("sundash:open-among-us", () => openAmongUsOnWindows());

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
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
