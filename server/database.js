import { readFileSync } from 'node:fs'
import postgres from 'postgres'

export function connect(url) {
  const address = new URL(url)
  const options = { prepare: false, max: 2, idle_timeout: 15, connect_timeout: 7, fetch_types: false }
  if (address.hostname.endsWith('.supabase.com') || address.hostname.endsWith('.supabase.co')) {
    address.search = ''
    options.ssl = { ca: readFileSync(new URL('./supabase-ca.crt', import.meta.url)) }
  }
  return postgres(address.href, options)
}
