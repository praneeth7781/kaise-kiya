import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } })
const { Chiku } = await vite.ssrLoadModule('/src/Neighbourhood.jsx')
await vite.close()

const browser = await chromium.launch({ channel: 'chrome' })
try {
  await mkdir('public/icons', { recursive: true })
  const page = await browser.newPage()
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100%}</style>${renderToStaticMarkup(createElement(Chiku))}`)
  const icon = page.locator('svg')
  await icon.evaluate(svg => {
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    svg.setAttribute('viewBox', '15 -5 92 92')
    svg.insertAdjacentHTML('afterbegin', '<rect x="-20" y="-20" width="160" height="160" fill="#ffdf80" stroke="none"/>')
  })
  await writeFile('public/favicon.svg', await icon.evaluate(svg => svg.outerHTML) + '\n')
  for (const [name, size] of [['apple-touch-icon', 180], ['chiku-192', 192], ['chiku-512', 512], ['chiku-maskable', 512]]) {
    if (name === 'chiku-maskable') await icon.evaluate(svg => svg.setAttribute('viewBox', '-13 -18 148 148'))
    await page.setViewportSize({ width: size, height: size })
    await page.screenshot({ path: 'public/icons/' + name + '.png' })
  }
} finally {
  await browser.close()
}
