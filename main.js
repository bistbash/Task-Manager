const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const { spawn } = require("child_process");
const waitOn = require("wait-on");
const getPort = require("get-port").default;

let mainWindow;
let nextProcess;

function getAppPath() {
  // in production, electron-builder puts your files inside resources/app
  return app.isPackaged ? path.join(process.resourcesPath, "app") : __dirname;
}

async function startNextServer() {
  const portsToTry = [3000, ...Array.from({ length: 100 }, (_, i) => 3001 + i)];
  const port = await getPort({ port: portsToTry });

  const appPath = getAppPath();
  const nextBin = path.join(
    appPath,
    "node_modules",
    "next",
    "dist",
    "bin",
    "next"
  );

  console.log("Starting Next.js on port", port);

  nextProcess = spawn("node", [nextBin, "start", "-p", port], {
    cwd: appPath,
    shell: false,
    stdio: "inherit",
    windowsHide: true,
  });

  nextProcess.on("error", (err) => {
    console.error("Failed to start Next.js process:", err);
  });

  await new Promise((resolve, reject) => {
    waitOn(
      { resources: [`http://localhost:${port}`], timeout: 15000 },
      (err) => {
        if (err) reject(err);
        else resolve();
      }
    );
  });

  console.log("Next.js server is ready");
  return port;
}

function createWindow(port) {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 700,
    frame: false,
    title: "Computerization",
    webPreferences: {
      preload: path.join(getAppPath(), "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadURL(`http://localhost:${port}`);
}

app.whenReady().then(async () => {
  try {
    let port;

    if (app.isPackaged) {
      // production: start next.js in production mode (requires `next build`)
      port = await startNextServer();
    } else {
      // development: rely on `next dev` started by `npm run dev` (package.json)
      // which runs on port 3000 by default.
      port = 3000;
      console.log("Running in development: using existing Next.js dev server on port 3000");
    }

    createWindow(port);
  } catch (err) {
    console.error("Failed to start Next.js server:", err);
    app.quit();
  }
});

app.on("window-all-closed", () => {
  if (nextProcess) nextProcess.kill();
  if (process.platform !== "darwin") app.quit();
});

ipcMain.on("window-minimize", () => mainWindow.minimize());
ipcMain.on("window-maximize", () => {
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
});
ipcMain.on("window-close", () => mainWindow.close());
