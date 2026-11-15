import type { createServiceClient } from '@isreadyai/supabase'

import { readAlertChannels } from '@/lib/alert-preferences'

type TServiceClient = Awaited<ReturnType<typeof createServiceClient>>

/** Active workspace members whose weekly report is not switched off in any workspace. */
export async function weeklyRecipients(
  client: TServiceClient,
  workspaceId: string,
): Promise<string[]> {
  const { data: members } = await client
    .from('workspace_members')
    .select('user_id')
    .eq('workspace_id', workspaceId)
    .eq('status', 'active')
  const userIds = (members ?? []).map((m) => m.user_id)
  if (userIds.length === 0) {
    return []
  }

  const channels = await readAlertChannels(client, userIds)

  const { data: profiles } = await client.from('profiles').select('id, email').in('id', userIds)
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
