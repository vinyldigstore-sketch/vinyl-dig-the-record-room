import type { Session, SupabaseClient } from '@supabase/supabase-js';

/**
 * Validate a persisted session against Supabase Auth before restoring signed-in UI.
 * Invalid sessions are cleared locally only; this does not revoke other origins.
 */
export async function validateStoredSession(
  client: SupabaseClient,
  storedSession: Session,
): Promise<boolean> {
  const { data, error } = await client.auth.getUser(storedSession.access_token);
  const valid = !error && Boolean(data.user) && data.user.id === storedSession.user.id;
  if (!valid) {
    const { error: clearError } = await client.auth.signOut({ scope: 'local' });
    if (clearError) throw clearError;
  }
  return valid;
}
