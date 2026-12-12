import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.argv[2] || 'http://127.0.0.1:5184/'
const context = await chromium.launchPersistentContext('', { channel: 'chrome', headless: true })
try {
  const page = context.pages()[0]
  const chrome = await context.newCDPSession(page)
  await chrome.send('Page.enable')
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const { data, errors } = await chrome.send('Page.getAppManifest')
  assert.deepEqual(errors, [])
  const manifest = JSON.parse(data)
  assert.equal(manifest.display, 'standalone')
  assert.deepEqual((await chrome.send('Page.getInstallabilityErrors')).installabilityErrors, [])

  await context.setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  const launchIcons = [...manifest.icons, { src: '/icons/apple-touch-icon.png', sizes: '180x180' }]
  for (const { src, sizes } of launchIcons) {
    const dimensions = await page.evaluate(async path => {
      const icon = new Image()
      icon.src = path
      await icon.decode()
      return icon.naturalWidth + 'x' + icon.naturalHeight
    }, src)
    assert.equal(dimensions, sizes, src)
  }
  await page.locator('.sound-toggle').click()
  await page.locator('.start').click()
  await page.locator('.entry input').fill('48+48+48=144')
  await page.locator('.number-pad .primary').click()
  await page.locator('.advance').click()
  await page.locator('.working-line').waitFor()
  await page.reload({ waitUntil: 'domcontentloaded' })
  assert.match(await page.locator('.working-line').innerText(), /39\s*\+\s*39/)
  console.log('Chrome installability, offline icons and practice resume passed on', url)
} finally {
  await context.close()
}
