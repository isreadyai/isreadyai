import type { createServiceClient } from '@isreadyai/supabase'

import { readAlertChannels } from '@/lib/alert-preferences'

type TServiceClient = Awaited<ReturnType<typeof createServiceClient>>

/** Active members still receiving the weekly report, or null when a lookup failed so the caller can retry. */
export async function weeklyRecipients(
  client: TServiceClient,
  workspaceId: string,
): Promise<string[] | null> {
  const { data: members, error: membersError } = await client
    .from('workspace_members')
    .select('user_id')
    .eq('workspace_id', workspaceId)
    .eq('status', 'active')
  if (membersError !== null) {
    console.error(`weekly-report: workspace_members read failed: ${membersError.code}`)
    return null
  }
  const userIds = (members ?? []).map((m) => m.user_id)
  if (userIds.length === 0) {
    return []
  }

  const channels = await readAlertChannels(client, userIds)
  if (channels === null) {
    return null
  }

  const { data: profiles, error: profilesError } = await client
    .from('profiles')
    .select('id, email')
    .in('id', userIds)
  if (profilesError !== null) {
    console.error(`weekly-report: profiles read failed: ${profilesError.code}`)
    return null
  }
  const emails: string[] = []
  for (const profile of profiles ?? []) {
    if (
      (channels.get(profile.id)?.weeklyReport ?? true) &&
      profile.email !== null &&
      profile.email !== ''
    ) {
      emails.push(profile.email)
    }
  }
  return emails
}
