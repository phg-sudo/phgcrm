import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { requireSecret } from './mcp-access'

// Server-only: uses the service-role key, which bypasses RLS. Never import from a 'use client' file.
// Created lazily so `next build` works without env vars; no anon-key fallback (RLS would hide the misconfig).
let client: SupabaseClient | undefined

function getClient(): SupabaseClient {
  if (typeof window !== 'undefined') throw new Error('supabase service client must not run in the browser')
  return (client ??= createClient(
    requireSecret(process.env.NEXT_PUBLIC_SUPABASE_URL, 'NEXT_PUBLIC_SUPABASE_URL'),
    requireSecret(process.env.SUPABASE_SERVICE_ROLE_KEY, 'SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { persistSession: false, autoRefreshToken: false } }
  ))
}

export const supabase = new Proxy({} as SupabaseClient, {
  get: (_t, prop) => Reflect.get(getClient(), prop),
})
