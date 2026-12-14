import { supabase } from '@/lib/supabase'

// Returns a valid Google access token for the given CRM user, refreshing it
// (and saving the refreshed token) when it is about to expire.
// Returns null when Gmail/Calendar is not connected for that user.
export async function getGoogleToken(userId: string): Promise<string | null> {
  const { data: tokenRow, error } = await supabase
    .from('crm_settings')
    .select('value')
    .eq('user_id', userId)
    .eq('key', 'google_tokens')
    .single()
  if (error) console.error('google_tokens read failed:', error.message)
  if (!tokenRow) return null

  let tokens: any
  try {
    tokens = JSON.parse(tokenRow.value)
  } catch {
    return null
  }

  // Refresh when the token expires within the next 60 seconds
  if (tokens.expiry_date && Date.now() > tokens.expiry_date - 60000) {
    if (!tokens.refresh_token) return null
    try {
      const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: process.env.GOOGLE_CLIENT_ID || '',
          client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
          refresh_token: tokens.refresh_token,
          grant_type: 'refresh_token',
        }),
      })
      const refreshed = await r.json()
      if (refreshed.access_token) {
        tokens.access_token = refreshed.access_token
        tokens.expiry_date = Date.now() + refreshed.expires_in * 1000
        const { error: saveError } = await supabase.from('crm_settings').upsert(
          {
            user_id: userId,
            key: 'google_tokens',
            value: JSON.stringify(tokens),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,key' }
        )
        if (saveError) console.error('google_tokens save failed:', saveError.message)
      } else {
        console.error('google token refresh failed:', refreshed.error)
        return null
      }
    } catch {
      return null
    }
  }

  return tokens.access_token || null
}
