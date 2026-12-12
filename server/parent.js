import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
export const digest = value => createHash('sha256').update(value).digest('hex')
const salt = () => randomBytes(16).toString('hex')
const options = { N: 32768, r: 8, p: 3, maxmem: 48 * 1024 * 1024 }

export function validPassword(text) {
  return typeof text === 'string' && text.length <= 256 && [...text].length >= 15 && !!text.trim()
}

async function hash(password, nonce = salt()) {
  const bytes = await derive(password.normalize('NFC'), nonce, 32, options)
  return nonce + ':' + bytes.toString('hex')
}

async function matches(password, saved) {
  const actual = await hash(password, saved?.split(':')[0])
  return !!saved && timingSafeEqual(Buffer.from(actual), Buffer.from(saved))
}

async function allowed(sql, bucket, maximum) {
  const [limit] = await sql`insert into kaise_kiya.login_limits as l values(${digest(bucket)},1,now()+interval '5 minutes')
    on conflict (bucket) do update set attempts=l.attempts+1 returning attempts`
  return limit.attempts <= maximum
}

export async function parent(sql, { action, username, password, newPassword, id }, settings, address) {
  await sql`delete from kaise_kiya.login_limits where expires_at <= now()`
  if (!await allowed(sql, 'ip:' + address, 40)) return { status: 429 }
  if (action === 'create') {
    const [created] = await sql`insert into kaise_kiya.families(username,password_hash,settings)
      values(${username},${await hash(password)},${sql.json(settings)})
      on conflict do nothing returning id,username`
    return created || { status: 409 }
  }

  if (!await allowed(sql, 'parent:' + username, 12)) return { status: 429 }
  const [account] = await sql`select id,username,password_hash from kaise_kiya.families where username=${username} for update`
  if (!await matches(password, account?.password_hash) || (id && account.id !== id)) return { status: 403 }
  await sql`delete from kaise_kiya.login_limits where bucket=${digest('parent:' + username)}`
  if (action === 'delete') {
    await sql`delete from kaise_kiya.families where id=${id}`
    return {}
  }
  if (action === 'password') {
    await sql`update kaise_kiya.families set password_hash=${await hash(newPassword)} where id=${id}`
    await sql`delete from kaise_kiya.devices where family_id=${id}`
  }
  return { id: account.id, username: account.username }
}
