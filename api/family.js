import { createFamilyMiddleware } from '../server/family.js'

const family = createFamilyMiddleware(process.env.FAMILY_DATABASE_URL)

export default function handler(req, res) {
  return family(req, res, () => res.writeHead(404).end())
}
