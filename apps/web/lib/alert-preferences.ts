import type { createServiceClient } from '@isreadyai/supabase'

type TServiceClient = Awaited<ReturnType<typeof createServiceClient>>

/** Per-user switches for each alert channel, folded across every workspace. */
export interface IAlertChannels {
  inApp: boolean
  email: boolean
  weeklyReport: boolean
}

const GLOBAL_EVENT = '*'
const WEEKLY_REPORT_EVENT = 'weekly_report'

/** Per-user channels, or null when the preference read fails and callers must not send. */
export async function readAlertChannels(
  client: TServiceClient,
  userIds: string[],
): Promise<Map<string, IAlertChannels> | null> {
  if (userIds.length === 0) {
    return new Map()
  }

  const channels = new Map<string, IAlertChannels>()
  for (const userId of userIds) {
    channels.set(userId, { inApp: true, email: true, weeklyReport: true })
  }

  // The missing workspace filter is intentional: a switch saved in one workspace applies to the user's mail in every workspace.
  const { data, error } = await client
    .from('notification_preferences')
    .select('user_id, in_app, email, digest, event_type')
    .in('user_id', userIds)
    .in('event_type', [GLOBAL_EVENT, WEEKLY_REPORT_EVENT])

  /** Unreadable preferences fail closed: callers send email, and a wrong default reaches users who opted out. */
  if (error !== null) {
    console.error(`alert-preferences: notification_preferences read failed: ${error.code}`)
    return null
  }

  for (const row of data ?? []) {
    const current = channels.get(row.user_id)
    if (current === undefined) {
      continue
    }
    if (row.event_type === GLOBAL_EVENT && row.in_app === false) {
      current.inApp = false
    }
    if (row.event_type === GLOBAL_EVENT && row.email === false) {
      current.email = false
    }
    if (
      (row.event_type === GLOBAL_EVENT || row.event_type === WEEKLY_REPORT_EVENT) &&
      (row.email === false || row.digest === 'off')
    ) {
      current.weeklyReport = false
    }
  }

  return channels
}
