import { app, Menu, BrowserWindow, ipcMain } from "electron";
import { getActivePaseoBrowserWebContentsForHostWindow } from "./browser-webviews/index.js";

const ZH_CN_MENU_LABELS: Readonly<Record<string, string>> = {
  File: "文件",
  "New Window": "新建窗口",
  Edit: "编辑",
  Undo: "撤销",
  Redo: "重做",
  Cut: "剪切",
  Copy: "复制",
  Paste: "粘贴",
  "Select All": "全选",
  View: "视图",
  "Zoom In": "放大",
  "Zoom Out": "缩小",
  "Actual Size": "实际大小",
  Reload: "重新加载",
  "Force Reload": "强制重新加载",
  "Toggle Developer Tools": "切换开发者工具",
  "Toggle Full Screen": "切换全屏",
  Window: "窗口",
  Minimize: "最小化",
  Zoom: "缩放",
  "Bring All to Front": "将所有窗口移到前面",
  Close: "关闭",
};

let menuLocale: "en" | "zh-CN" = "en";

function menuLabel(english: string): string {
  return menuLocale === "zh-CN" ? (ZH_CN_MENU_LABELS[english] ?? english) : english;
}

interface ShowContextMenuInput {
  kind?: "terminal";
  hasSelection?: boolean;
}

interface ApplicationMenuOptions {
  onNewWindow: () => void;
}

function withBrowserWindow(
  callback: (win: BrowserWindow) => void,
): (_item: Electron.MenuItem, baseWin: Electron.BaseWindow | undefined) => void {
  return (_item, baseWin) => {
    const win = baseWin instanceof BrowserWindow ? baseWin : BrowserWindow.getFocusedWindow();
    if (win) callback(win);
  };
}

interface ReloadableWebContents {
  isLoadingMainFrame(): boolean;
  stop(): void;
  reload(): void;
  reloadIgnoringCache(): void;
}

interface ReloadableWindow {
  webContents: ReloadableWebContents & { id: number };
}

interface ReloadActiveBrowserOrWindowInput {
  win: ReloadableWindow;
  getActiveBrowserContentsForHostWindow: (
    hostWebContentsId: number,
  ) => ReloadableWebContents | null;
  ignoreCache?: boolean;
}

export function reloadActiveBrowserOrWindow({
  win,
  getActiveBrowserContentsForHostWindow,
  ignoreCache = false,
}: ReloadActiveBrowserOrWindowInput): void {
  const browserContents = getActiveBrowserContentsForHostWindow(win.webContents.id);
  if (browserContents) {
    if (ignoreCache) {
      browserContents.reloadIgnoringCache();
      return;
    }
    if (browserContents.isLoadingMainFrame()) {
      browserContents.stop();
      return;
    }
    browserContents.reload();
    return;
  }

  if (ignoreCache) {
    win.webContents.reloadIgnoringCache();
    return;
  }
  win.webContents.reload();
}

function buildApplicationMenuTemplate(
  options: ApplicationMenuOptions,
  capturing: boolean,
): Electron.MenuItemConstructorOptions[] {
  const isMac = process.platform === "darwin";
  const zoomEnabled = !capturing;

  return [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" as const },
              { type: "separator" as const },
              { role: "services" as const },
              { type: "separator" as const },
              { role: "hide" as const },
              { role: "hideOthers" as const },
              { role: "unhide" as const },
              { type: "separator" as const },
              { role: "quit" as const },
            ],
          },
        ]
      : []),
    {
      label: menuLabel("File"),
      submenu: [
        {
          label: menuLabel("New Window"),
          accelerator: "CmdOrCtrl+Shift+N",
          click: () => {
            options.onNewWindow();
          },
        },
      ],
    },
    {
      label: menuLabel("Edit"),
      submenu: [
        { role: "undo", label: menuLocale === "zh-CN" ? menuLabel("Undo") : undefined },
        { role: "redo", label: menuLocale === "zh-CN" ? menuLabel("Redo") : undefined },
        { type: "separator" },
        { role: "cut", label: menuLocale === "zh-CN" ? menuLabel("Cut") : undefined },
        { role: "copy", label: menuLocale === "zh-CN" ? menuLabel("Copy") : undefined },
        { role: "paste", label: menuLocale === "zh-CN" ? menuLabel("Paste") : undefined },
        { role: "selectAll", label: menuLocale === "zh-CN" ? menuLabel("Select All") : undefined },
      ],
    },
    {
      label: menuLabel("View"),
      submenu: [
        {
          label: menuLabel("Zoom In"),
          accelerator: "CmdOrCtrl+=",
          enabled: zoomEnabled,
          click: withBrowserWindow((win) => {
            win.webContents.setZoomLevel(win.webContents.getZoomLevel() + 0.5);
          }),
        },
        {
          label: menuLabel("Zoom Out"),
          accelerator: "CmdOrCtrl+-",
          enabled: zoomEnabled,
          click: withBrowserWindow((win) => {
            win.webContents.setZoomLevel(win.webContents.getZoomLevel() - 0.5);
          }),
        },
        {
          label: menuLabel("Actual Size"),
          accelerator: "CmdOrCtrl+0",
          enabled: zoomEnabled,
          click: withBrowserWindow((win) => {
            win.webContents.setZoomLevel(0);
          }),
        },
        { type: "separator" },
        {
          label: menuLabel("Reload"),
          accelerator: "CmdOrCtrl+R",
          click: withBrowserWindow((win) => {
            reloadActiveBrowserOrWindow({
              win,
              getActiveBrowserContentsForHostWindow: getActivePaseoBrowserWebContentsForHostWindow,
            });
          }),
        },
        {
          label: menuLabel("Force Reload"),
          accelerator: "CmdOrCtrl+Shift+R",
          click: withBrowserWindow((win) => {
            reloadActiveBrowserOrWindow({
              win,
              getActiveBrowserContentsForHostWindow: getActivePaseoBrowserWebContentsForHostWindow,
              ignoreCache: true,
            });
          }),
        },
        {
          role: "toggleDevTools",
          label: menuLocale === "zh-CN" ? menuLabel("Toggle Developer Tools") : undefined,
        },
        { type: "separator" },
        {
          role: "togglefullscreen",
          label: menuLocale === "zh-CN" ? menuLabel("Toggle Full Screen") : undefined,
        },
      ],
    },
    {
      label: menuLabel("Window"),
      submenu: [
        { role: "minimize", label: menuLocale === "zh-CN" ? menuLabel("Minimize") : undefined },
        { role: "zoom", label: menuLocale === "zh-CN" ? menuLabel("Zoom") : undefined },
        ...(isMac
          ? [
              { type: "separator" as const },
              {
                role: "front" as const,
                label: menuLocale === "zh-CN" ? menuLabel("Bring All to Front") : undefined,
              },
            ]
          : [
              {
                role: "close" as const,
                label: menuLocale === "zh-CN" ? menuLabel("Close") : undefined,
              },
            ]),
      ],
    },
  ];
}

let applicationMenuOptions: ApplicationMenuOptions | null = null;
let capturingShortcut = false;

function rebuildApplicationMenu(): void {
  if (!applicationMenuOptions) return;
  const menu = Menu.buildFromTemplate(
    buildApplicationMenuTemplate(applicationMenuOptions, capturingShortcut),
  );
  Menu.setApplicationMenu(menu);
}

export function setupApplicationMenu(options: ApplicationMenuOptions): void {
  applicationMenuOptions = options;
  menuLocale = /^zh(?:$|-(?:CN|Hans)(?:$|-))/i.test(app.getLocale()) ? "zh-CN" : "en";
  rebuildApplicationMenu();

  ipcMain.handle("paseo:menu:set-locale", (event, locale: unknown) => {
    if (
      !BrowserWindow.fromWebContents(event.sender) ||
      event.senderFrame !== event.sender.mainFrame ||
      (locale !== "en" && locale !== "zh-CN") ||
      locale === menuLocale
    ) {
      return;
    }
    menuLocale = locale;
    rebuildApplicationMenu();
  });

  ipcMain.handle("paseo:menu:showContextMenu", (event, input?: ShowContextMenuInput) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) {
      return;
    }

    if (input?.kind !== "terminal") {
      return;
    }

    const contextMenu = Menu.buildFromTemplate([
      {
        label: menuLabel("Copy"),
        role: "copy",
        enabled: input.hasSelection === true,
      },
      {
        label: menuLabel("Paste"),
        role: "paste",
      },
      {
        type: "separator",
      },
      {
        label: menuLabel("Select All"),
        role: "selectAll",
      },
    ]);

    contextMenu.popup({ window: win });
  });

  // Disable the zoom accelerators while capturing a shortcut so combos like
  // Cmd+- / Cmd+= reach the renderer instead of zooming the window.
  ipcMain.handle("paseo:menu:set-capturing-shortcut", (_event, capturing?: boolean) => {
    capturingShortcut = capturing === true;
    rebuildApplicationMenu();
  });

  // If the renderer reloads mid-capture (e.g. Cmd+R) the renderer-side effect
  // never gets to send `false`, so reset the flag from the main process when a
  // main window finishes loading. Workspace browser webviews are not
  // BrowserWindows, so they don't trigger this.
  app.on("browser-window-created", (_event, win) => {
    win.webContents.on("did-finish-load", () => {
      if (!capturingShortcut) return;
      capturingShortcut = false;
      rebuildApplicationMenu();
    });
  });
}
