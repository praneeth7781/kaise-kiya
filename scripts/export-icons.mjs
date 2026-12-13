import { mkdir, rm, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } })
const { Chiku } = await vite.ssrLoadModule('/src/Neighbourhood.jsx')
await vite.close()

const markup = renderToStaticMarkup(createElement(Chiku))
const icon = viewBox => markup
  .replace(/viewBox="[^"]*"/, `viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg"`)
  .replace(/^(<svg[^>]*>)/, '$1<rect x="-60" y="-60" width="240" height="240" fill="#5e6ad2" stroke="none"/>')

const browser = await chromium.launch({ channel: 'chrome' })
try {
  await mkdir('public/icons', { recursive: true })
  await writeFile('public/favicon.svg', icon('2 6 96 96') + '\n')
  for (const [name, size] of [['apple-touch-icon', 180], ['chiku-192', 192], ['chiku-512', 512], ['chiku-maskable', 512]]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    const svg = icon(name === 'chiku-maskable' ? '-16 -12 132 132' : '2 6 96 96')
    await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
    await page.screenshot({ path: 'public/icons/' + name + '.png' })
    await page.close()
  }
  // The iPhone app icon must have no alpha channel, so capture a JPEG and convert it with macOS sips.
  if (process.platform === 'darwin') {
    const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } })
    await page.setContent(`<style>html,body{margin:0}svg{display:block;width:1024px;height:1024px}</style>${icon('2 6 96 96')}`)
    await page.screenshot({ path: 'ios/chiku-icon.jpg', type: 'jpeg', quality: 100 })
    execFileSync('sips', ['-s', 'format', 'png', 'ios/chiku-icon.jpg', '--out', 'ios/KaiseKiya/Assets.xcassets/AppIcon.appiconset/Chiku.png'], { stdio: 'ignore' })
    await rm('ios/chiku-icon.jpg')
  }
} finally {
  await browser.close()
}
