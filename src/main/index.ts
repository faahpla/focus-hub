import { app, dialog, globalShortcut, ipcMain, Menu, nativeImage, Tray } from 'electron'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { IPC } from '../shared/ipc'
import { registerIpc } from './ipc/register-ipc'
import { registerChannelsIpc } from './ipc/register-channels-ipc'
import { ChannelsService } from './services/channels/channels-service'
import { registerAppScheme, serveLocalMedia, serveRenderer } from './register-protocol'
import { BackupService } from './services/backup-service'
import { SyncService } from './services/sync-service'
import { UpdateService } from './services/update-service'
import { Repository } from './store/repository'
import { WindowManager } from './windows/window-manager'
import appIcon from '../../resources/icon.png?asset'

// Must run before the app "ready" event.
registerAppScheme()

/*
  Keep painting even when Windows thinks the window is hidden.

  Chromium's native occlusion detection stops rendering a window it believes is
  covered. The Snipping Tool draws a full-screen overlay before it captures, so
  Chromium marks the window occluded, stops painting, and the capture comes out
  empty — the app looks like it refuses to be screenshotted. Clicking the
  taskbar forced a repaint, which is why that worked around it.
*/
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

/**
 * Run against an isolated data folder when FOCUS_HUB_PROFILE is set.
 *
 * Development and automated checks must never write to the same
 * focus-hub-data.json the installed app uses — one bad test run should not be
 * able to touch real notes. Must happen before the Repository is constructed,
 * since electron-store resolves userData at construction time.
 */
const profile = process.env['FOCUS_HUB_PROFILE']
/*
  The folder keeps the app's first name. Everything the user has lives in it —
  the data, the backups, the sign-ins — so it is pinned here instead of
  following whatever the app happens to be called.
*/
app.setPath(
  'userData',
  join(app.getPath('appData'), profile && !app.isPackaged ? `focus-hub-${profile}` : 'focus-hub')
)

const repo = new Repository()
const windows = new WindowManager()
const updates = new UpdateService((status) => windows.broadcast(IPC.EVT_UPDATE_STATUS, status))
let tray: Tray | null = null
let isQuitting = false

function trayIcon(): Electron.NativeImage {
  const img = nativeImage.createFromPath(appIcon)
  // Windows tray expects a small icon; downscale the 256px source.
  return img.isEmpty() ? img : img.resize({ width: 16, height: 16 })
}

function buildTray(): void {
  tray = new Tray(trayIcon())
  tray.setToolTip('Shikai')
  const menu = Menu.buildFromTemplate([
    { label: 'Abrir Shikai', click: () => windows.showMain() },
    { type: 'separator' },
    { label: 'Anotar', click: () => windows.openQuickCapture() },
    { type: 'separator' },
    {
      label: 'Sair',
      click: () => {
        isQuitting = true
        app.quit()
      }
    }
  ])
  tray.setContextMenu(menu)
  tray.on('click', () => windows.showMain())
}

function registerShortcuts(): void {
  const shortcut = repo.getAll().settings.quickCaptureShortcut || 'CommandOrControl+Shift+Space'
  globalShortcut.register(shortcut, () => windows.openQuickCapture())
}

/**
 * Proof that the running instance heard us.
 *
 * A second launch normally just tells the first one to show its window and
 * exits. But when the running copy was started as administrator and this one
 * wasn't, Windows refuses to deliver that message between them: nothing
 * surfaces, this process quits, and the app simply appears not to open —
 * unless you also start it as administrator. The running instance touches this
 * file when it gets the message, so a launch that goes unheard can say so
 * instead of vanishing.
 */
/**
 * A line per launch, so a failure that cannot be reproduced still leaves
 * evidence. "It doesn't open" is impossible to debug from a description; this
 * turns it into a fact: did it get the single-instance lock, did the running
 * copy answer.
 */
const LAUNCH_LOG = join(app.getPath('userData'), 'aberturas.log')

function logLaunch(line: string): void {
  try {
    const stamp = new Date().toLocaleString('pt-BR')
    let previous = ''
    try {
      previous = readFileSync(LAUNCH_LOG, 'utf8')
    } catch {
      /* first launch */
    }
    // Keep it short — this is a breadcrumb trail, not an archive.
    const kept = previous.split('\n').filter(Boolean).slice(-200)
    kept.push(`${stamp}  ${line}`)
    writeFileSync(LAUNCH_LOG, kept.join('\n') + '\n')
  } catch {
    /* logging must never be the reason the app fails to start */
  }
}

const HANDOFF = join(app.getPath('userData'), 'second-instance.ping')

function pingedAt(): number {
  try {
    return statSync(HANDOFF).mtimeMs
  } catch {
    return 0
  }
}

// Snapshot *before* asking for the lock: requesting it is what makes the other
// instance answer, and it can answer within milliseconds. Reading afterwards
// races against that reply and reports a healthy hand-off as a failed one.
const pingBefore = pingedAt()
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.whenReady().then(async () => {
    // Give the running instance a moment to answer.
    await new Promise((r) => setTimeout(r, 1500))
    const answered = pingedAt() !== pingBefore
    logLaunch(`2a instancia | a copia aberta respondeu=${answered}`)
    if (!answered) {
      dialog.showMessageBoxSync({
        type: 'warning',
        title: 'Shikai já está aberto',
        message: 'O Shikai já está em execução, mas não respondeu.',
        detail:
          'Clique no ícone do Shikai na bandeja, ao lado do relógio, para trazê-lo de volta — ou feche por lá (botão direito › Sair) e abra de novo.\n\nIsso acontece quando uma das duas cópias foi aberta como administrador: o Windows não deixa as duas conversarem.',
        buttons: ['Entendi']
      })
    }
    app.quit()
  })
} else {
  app.on('second-instance', () => {
    windows.showMain()
    try {
      writeFileSync(HANDOFF, String(Date.now()))
    } catch {
      /* the ping is a courtesy; never let it break showing the window */
    }
  })

  app.whenReady().then(() => {
    app.setAppUserModelId('com.faah.focushub')
    logLaunch(`abriu | empacotado=${app.isPackaged}`)

    // Serve the built renderer over app://local/* whenever we're not using the
    // Vite dev server (covers the packaged app and the built output directly).
    logLaunch('  etapa: servindo o conteudo')
    if (!process.env['ELECTRON_RENDERER_URL']) serveRenderer(join(__dirname, '../renderer'))

    // Images the user picked (goal covers) — see register-protocol for why.
    serveLocalMedia()

    // Rolling snapshots: one at startup, then every 10 minutes while the app
    // is open (no-ops when nothing changed), plus one on the way out.
    logLaunch('  etapa: backups')
    const backups = new BackupService(app.getPath('userData'))
    backups.snapshot(repo.getAll(), 'ao abrir o app')
    setInterval(() => backups.snapshot(repo.getAll(), 'automático'), 10 * 60 * 1000)
    app.on('before-quit', () => backups.snapshot(repo.getAll(), 'ao fechar o app'))

    // Shared boards: changes from the cloud reach the windows the same way a
    // local write does, so the screen never needs to know where one came from.
    logLaunch('  etapa: sincronizacao')
    const sync = new SyncService(
      repo,
      (data) => windows.broadcast(IPC.EVT_DATA_CHANGED, data),
      (status) => windows.broadcast(IPC.EVT_SYNC_STATUS, status)
    )
    registerIpc({ repo, windows, backups, sync })
    void sync.start()

    // Channels: the user's own accounts and their numbers, on this PC only.
    logLaunch('  etapa: canais')
    const channels = new ChannelsService((state) => windows.broadcast(IPC.EVT_CHANNELS, state))
    registerChannelsIpc(channels)
    channels.start()
    ipcMain.handle(IPC.APP_GET_INFO, () => ({
      isPackaged: app.isPackaged,
      version: app.getVersion()
    }))

    ipcMain.handle(IPC.UPDATE_GET_STATUS, () => updates.getStatus())
    ipcMain.handle(IPC.UPDATE_CHECK, () => updates.check())
    ipcMain.on(IPC.UPDATE_INSTALL, () =>
      updates.install(() => {
        isQuitting = true
      })
    )

    logLaunch('  etapa: criando a janela')
    const win = windows.createMain()

    /*
      Last-resort show.

      The window only reveals itself on 'ready-to-show', which never fires if
      the page fails to load. That leaves a running process with no window at
      all — the app looks like it simply refuses to open, and the only way out
      is the task manager. Show it anyway after a few seconds: an empty window
      is recoverable, an invisible one is not.
    */
    let shown = false
    win.once('ready-to-show', () => {
      shown = true
      logLaunch('  etapa: janela visivel')
    })
    setTimeout(() => {
      if (shown || win.isDestroyed()) return
      logLaunch('  ALERTA: o conteudo nao carregou, mostrando a janela assim mesmo')
      win.show()
    }, 8000)

    win.webContents.on('did-fail-load', (_e, code, desc, url) =>
      logLaunch(`  FALHA ao carregar: ${code} ${desc} ${url}`)
    )
    win.webContents.on('render-process-gone', (_e, details) =>
      logLaunch(`  FALHA: o conteudo travou (${details.reason})`)
    )
    win.on('close', (e) => {
      if (!isQuitting && repo.getAll().settings.minimizeToTray) {
        e.preventDefault()
        win.hide()
      }
    })

    logLaunch('  etapa: bandeja e atalhos')
    buildTray()
    registerShortcuts()
    logLaunch('  etapa: inicializacao concluida')

    // Auto-update from GitHub Releases (installed app only). Give the window a
    // moment so the renderer is listening when the first status arrives.
    // The app lives in the tray for days, so one check at launch would miss
    // every release published while it stays open: look again every few hours.
    if (app.isPackaged) {
      setTimeout(() => void updates.check(), 4000)
      setInterval(() => void updates.check(), 3 * 60 * 60 * 1000)
    }

    app.on('activate', () => windows.showMain())
  })

  app.on('window-all-closed', () => {
    // Stay alive in the tray on Windows unless the user explicitly quits.
    if (process.platform !== 'darwin' && isQuitting) app.quit()
  })

  app.on('before-quit', () => {
    isQuitting = true
  })

  app.on('will-quit', () => globalShortcut.unregisterAll())
  app.on('quit', (_e, code) => logLaunch(`fechou | codigo=${code}`))
  process.on('uncaughtException', (err) => {
    logLaunch(`ERRO NAO TRATADO: ${err?.message ?? err}`)
  })
}
