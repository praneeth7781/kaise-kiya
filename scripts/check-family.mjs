import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.argv[2] || 'http://127.0.0.1:5184/'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const cache = 'kaise-kiya.family.v1'
const guest = 'kaise-kiya.books.v1'
const get = (page, name) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), name)
const click = (page, name) => page.getByRole('button', { name, exact: true }).click()
const toggleProfile = page => page.locator('.my-book, .profile-back').click()
const family = page => page.locator('.family-link').click()
const close = page => page.locator('.icon-button').click()
const seen = (page, selector) => page.locator(selector).first().waitFor()
const sync = (page, min) => page.waitForFunction(([cache, min]) => {
  const state = JSON.parse(localStorage.getItem(cache))
  return state && !state.dirty && state.revision >= min
}, [cache, min])
const screenshot = (page, name) => process.env.CHECK_SCREENSHOTS &&
  page.screenshot({ path: process.env.CHECK_SCREENSHOTS + '/kk-' + name + '.png' })
const errors = []
async function phone() {
  const page = await browser.newPage({ viewport:{ width:375, height:750 } })
  page.setDefaultTimeout(12000)
  page.on('pageerror', err => errors.push(err.message))
  page.on('response', res => {
    if (res.url().includes('/api/family')) console.log(res.request().postDataJSON()?.action || 'config', res.status())
  })
  await page.goto(url, { waitUntil:'networkidle' })
  return page
}
const username = 'demo_' + randomBytes(9).toString('hex')
let password = randomBytes(6).toString('base64url')
async function fill(page) {
  await page.locator('[name=username]').fill(username)
  await page.locator('[name=password]').fill(password)
}
let id, first
try {
  first = await phone()
  await toggleProfile(first)
  await screenshot(first,'hi')
  await family(first)
  await click(first,'परिवार का खाता बनाएँ')
  await seen(first,'[name=password]')
  await screenshot(first,'signup-hi')
  await close(first)
  await first.locator('.sound-toggle').click()
  await toggleProfile(first)
  await first.locator('.language-toggle').selectOption('en')
  await first.locator('.keyboard-start').click()
  await first.locator('.entry input').fill('48+48+48=144')
  await first.locator('.number-pad .primary').click()
  await first.locator('.advance').click()
  await seen(first,'.working-line')
  await toggleProfile(first)
  await click(first,'Switch learner')
  await click(first,'Edit names')
  await first.getByLabel('Child 1').fill('  Mira  ')
  await first.getByLabel('Child 2').fill('आरव')
  await click(first,'Save names')
  assert.deepEqual(await first.locator('.profiles button').allTextContents(), ['Mira', 'आरव', 'Child 3'])
  await click(first,'Choose your avatar')
  await click(first,'Rocket')
  await family(first)
  await click(first,'Create family account')
  await screenshot(first,'signup')
  await fill(first)
  await first.locator('[name=password]').fill(password.slice(0, 7))
  await click(first,'Create family account')
  assert.match(await first.getByRole('alert').innerText(), /at least 8 characters/)
  await first.locator('[name=password]').fill(password)
  await click(first,'Create family account')
  await sync(first,1)
  id = (await get(first,cache)).id
  assert.ok(!JSON.stringify(await get(first,cache)).includes(password))
  const second = await phone()
  await second.locator('.language-toggle').selectOption('en')
  const before = await get(second,guest)
  await toggleProfile(second)
  await family(second)
  await fill(second)
  await click(second,'Sign in')
  await sync(second,1)
  await seen(second,'.working-line')
  assert.equal(await second.locator('.my-book').getAttribute('aria-label'),'Mira · Profile')
  assert.match(await second.locator('.working-line').innerText(),/39\s*\+\s*39/)
  console.log('Restored a guided lesson on a separate device')
  await second.context().setOffline(true)
  await toggleProfile(second)
  await seen(second,'.learner .avatar-rocket')
  await second.locator('.auto input').click()
  await toggleProfile(second)
  await second.reload({waitUntil:'domcontentloaded'})
  await seen(second,'.working-line')
  assert.equal((await get(second,cache)).dirty,true)
  await second.context().setOffline(false)
  await sync(second,2)
  console.log('Offline edit persisted across reload and synced after reconnect')
  await toggleProfile(first)
  await click(first,'Switch learner')
  await first.locator('.profiles button').nth(1).click()
  await seen(first,'.page > button.error')
  await first.locator('.page > button.error').click()
  await screenshot(first,'conflict')
  await click(first,'Use cloud profiles')
  await sync(first,2)
  assert.equal((await get(first,cache)).data.active,0)
  await toggleProfile(second)
  await family(second)
  await click(second,'Sign out')
  await click(second,'Sign out on this device')
  await second.waitForFunction(k => !localStorage.getItem(k),cache)
  assert.deepEqual(await get(second,guest),before)
  await toggleProfile(first)
  await family(first)
  await click(first,'Change password')
  const replacement = randomBytes(6).toString('base64url')
  await first.locator('[name=password]').fill(password)
  await first.locator('[name=newPassword]').fill(replacement)
  await click(first,'Change password')
  await first.getByText('Password changed. Other devices are signed out.').waitFor()
  password = replacement
  await click(first,'Delete family account')
  await first.locator('[name=password]').fill(password)
  await click(first,'Permanently delete')
  await first.waitForFunction(k => !localStorage.getItem(k),cache)
  id = null
  assert.deepEqual(errors,[])
  console.log('Conflict choice, guest separation, sign-out and account deletion passed')
} finally {
  if (first) {
    id ||= (await get(first,cache))?.id
    if (id) await first.request.post(new URL('/api/family',url).href, {
      headers: { origin:new URL(url).origin }, data: { action:'delete',id,username,password }
    })
  }
  await browser.close()
}
