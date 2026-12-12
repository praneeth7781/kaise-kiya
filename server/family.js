import { randomBytes } from 'node:crypto'
import { cloudBooks } from '../src/familyData.js'
import { validPassword } from '../src/password.js'
import { connect } from './database.js'
import { readJson, reply } from './http.js'
import { digest, parent } from './parent.js'

const maxBytes = 512 * 1024
const lifetime = 30 * 86400

async function writeBooks(sql, id, books) {
  await sql`insert into kaise_kiya.learners as l (family_id, avatar, progress, checkpoint, history)
    select ${id}, slot - 1, book->'progress', nullif(book->'saved','null'::jsonb), book->'history'
    from jsonb_array_elements(${sql.json(books)}::jsonb) with ordinality as data(book,slot)
    on conflict (family_id,avatar) do update set progress=excluded.progress,
      checkpoint=excluded.checkpoint, history=excluded.history
    where (l.progress,l.checkpoint,l.history) is distinct from (excluded.progress,excluded.checkpoint,excluded.history)`
}

async function readBooks(sql, id) {
  const [record] = await sql`select f.id, f.username, f.revision, f.settings, jsonb_agg(jsonb_build_object(
    'progress',l.progress, 'history',l.history, 'saved',l.checkpoint) order by l.avatar) as books
    from kaise_kiya.families f join kaise_kiya.learners l on l.family_id=f.id
    where f.id=${id} group by f.id`
  return { id, username: record.username, revision: record.revision, data: { ...record.settings, books: record.books } }
}

async function transact(sql, input, snapshot, token, newToken, address) {
  const { action, id, revision } = input
  const { books, ...settings } = snapshot || {}
  if (!['create', 'join'].includes(action)) {
    const [device] = await sql`select family_id from kaise_kiya.devices
      where token_hash=${digest(token)} and expires_at > now() and family_id=${id}`
    if (!device) return { status: 401 }
  }
  if (action === 'leave') {
    await sql`delete from kaise_kiya.devices where token_hash=${digest(token)}`
    return {}
  }
  if (newToken || action === 'delete') {
    const family = await parent(sql, input, settings, address)
    if (family.status || action === 'delete') return family
    if (books) await writeBooks(sql, family.id, books)
    await sql`delete from kaise_kiya.devices where expires_at < now() or token_hash=${digest(token)}`
    await sql`insert into kaise_kiya.devices(family_id,token_hash,expires_at)
      values (${family.id},${digest(newToken)},now() + interval '30 days')`
    if (action === 'password') return {}
    return readBooks(sql, family.id)
  }
  if (action === 'read') return readBooks(sql, id)
  const [updated] = await sql`update kaise_kiya.families set settings=settings || ${sql.json(settings)}::jsonb,
      revision=revision+1, updated_at=now() where id=${id} and revision=${revision} returning revision`
  if (!updated) return { status: 409, ...await readBooks(sql, id) }
  await writeBooks(sql, id, books)
  return { id, revision: updated.revision }
}

export function createFamilyMiddleware(url) {
  let db
  return async function family(req, res, next) {
    if (req.url?.split('?')[0] !== '/api/family') return next()
    const send = (status, data = {}) => reply(res, status, data)
    if (req.method === 'GET') return send(200, { configured: !!url })
    if (req.method !== 'POST') return send(405)
    if (!url) return send(503, { disabled: true })
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415)
    const origin = URL.parse(req.headers.origin)
    if (!origin || origin.host !== req.headers.host || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return send(403)
    if (Number(req.headers['content-length']) > maxBytes) return send(413)
    let input, snapshot
    try {
      input = await readJson(req, maxBytes)
      const { action, username, password, newPassword, id, revision } = input
      if (!['create', 'join', 'leave', 'read', 'save', 'delete', 'password'].includes(action)) return send(400)
      if (['create', 'join', 'delete', 'password'].includes(action)) {
        if (typeof username !== 'string' || !/^[a-z0-9_]{3,30}$/.test(username) || !validPassword(password)) return send(400)
        if (action === 'password' && !validPassword(newPassword)) return send(400)
      }
      if (!['create', 'join'].includes(action) && (typeof id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))) return send(400)
      if (action === 'save' && (!Number.isSafeInteger(revision) || revision < 1)) return send(400)
      if (action === 'save' || action === 'create') snapshot = cloudBooks(input.data)
    } catch (error) { return send(error.status === 413 ? 413 : 400) }

    const token = req.headers.cookie?.match(/(?:^|; *)kk_device=([0-9a-f]{64})(?:;|$)/)?.[1] || ''
    const newToken = ['create', 'join', 'password'].includes(input.action) ? randomBytes(32).toString('hex') : ''
    try {
      db ||= connect(url)
      const address = (process.env.VERCEL && req.headers['x-vercel-forwarded-for']) || req.socket.remoteAddress
      const result = await db.begin(sql => transact(sql, input, snapshot, token, newToken, address))
      if (!result.status && (newToken || ['leave', 'delete'].includes(input.action))) {
        const secure = origin.protocol === 'https:' || process.env.VERCEL ? '; Secure' : ''
        res.setHeader('Set-Cookie', 'kk_device=' + newToken + '; Path=/api/family; HttpOnly; SameSite=Strict; Max-Age=' + (newToken ? lifetime : 0) + secure)
      }
      return send(result.status || 200, result)
    } catch { return send(503) }
  }
}
