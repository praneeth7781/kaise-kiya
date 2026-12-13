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
  const picker = page.locator('.language-toggle')
  await picker.selectOption('te')
  assert.match(await page.locator('h1').innerText(), /మామిడిపండ్ల/)
  assert.ok(await page.evaluate(async () => (await document.fonts.load('600 20px "Noto Sans Telugu Variable"', 'తెలుగు')).length))
  await page.locator('.sound-toggle').click()
  await page.locator('.start').click()
  await page.locator('.entry input').fill('౪౮+౪౮+౪౮=౧౪౪')
  await page.locator('.number-pad .primary').click()
  await page.locator('.advance').click()
  await page.locator('.working-line').waitFor()
  await page.reload({ waitUntil: 'domcontentloaded' })
  assert.match(await page.locator('.working-line').innerText(), /39\s*\+\s*39/)
  assert.equal(await picker.inputValue(), 'te')
  assert.match(await page.locator('.reply').innerText(), /[అ-హ]/)
  await picker.selectOption('hi')
  assert.match(await page.locator('.reply').innerText(), /[अ-ह]/)
  await page.setViewportSize({width: 375, height: 690})
  await page.locator('.lesson-back').click()
  await picker.selectOption('en')
  const click = name => page.getByRole('button', {name, exact: true}).click()
  await click('My notebook')
  await click('Past lessons')
  assert.equal(await page.locator('.learner-profile').count(), 0)
  await page.locator('.profile-back').click()
  await click('Change story')
  await click('Bus ride')
  assert.match(await page.locator('.open-notebook h1').innerText(), /bus/i)
  await page.locator('.resume').click()
  assert.match(await page.locator('.working-line').innerText(), /39\s*\+\s*39/)
  console.log('Chrome installability, offline icons and practice resume passed on', url)
} finally {
  await context.close()
}
