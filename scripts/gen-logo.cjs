// Draws build/logo.png from build/logo.svg. Jimp can't read SVG, so Electron
// paints it. Run with: npx electron scripts/gen-logo.cjs && npm run icons
const { app, BrowserWindow } = require('electron')
const { readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const SIZE = 1024
app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.whenReady().then(async () => {
  const build = join(__dirname, '..', 'build')
  const svg = readFileSync(join(build, 'logo.svg')).toString('base64')
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } })
  await win.loadURL('data:text/html,<canvas></canvas>')
  const png = await win.webContents.executeJavaScript(`new Promise((done, fail) => {
    const img = new Image()
    img.onload = () => {
      const c = document.querySelector('canvas')
      c.width = c.height = ${SIZE}
      c.getContext('2d').drawImage(img, 0, 0, ${SIZE}, ${SIZE})
      done(c.toDataURL('image/png').split(',')[1])
    }
    img.onerror = () => fail(new Error('svg'))
    img.src = 'data:image/svg+xml;base64,${svg}'
  })`)
  writeFileSync(join(build, 'logo.png'), Buffer.from(png, 'base64'))
  app.quit()
})
