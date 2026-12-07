import { describe, expect, spyOn, test } from 'bun:test'

import { readAlertChannels } from '@/lib/alert-preferences'
import { createFakeSupabase } from '@/lib/test-support/fake-supabase'

const ON = { inApp: true, email: true, weeklyReport: true }

function requireChannels(channels: Awaited<ReturnType<typeof readAlertChannels>>) {
  if (channels === null) {
    throw new Error('readAlertChannels returned null')
  }
  return channels
}

describe('readAlertChannels', () => {
  test('returns an empty map and does not query when no users are requested', async () => {
    const fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            user_id: 'user-1',
            workspace_id: 'ws-a',
            event_type: '*',
            in_app: false,
            email: false,
            digest: 'off',
          },
        ],
      },
    })

    const channels = requireChannels(await readAlertChannels(fake.client, []))

    expect(channels.size).toBe(0)
    expect(fake.calls).toEqual([])
  })

  test('keeps every channel on for a user with no preference rows', async () => {
    const fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            user_id: 'someone-else',
            workspace_id: 'ws-a',
            event_type: '*',
            in_app: false,
            email: false,
            digest: 'off',
          },
        ],
      },
    })

    const channels = requireChannels(await readAlertChannels(fake.client, ['user-1']))

    expect(channels.size).toBe(1)
    expect(channels.get('user-1')).toEqual(ON)
    expect(fake.calls).toHaveLength(1)
  })

  test('turns in-app off when a global switch is off in another workspace', async () => {
    const fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            user_id: 'user-1',
            workspace_id: 'ws-other',
            event_type: '*',
            in_app: false,
            email: true,
            digest: 'daily',
          },
        ],
      },
    })

    const channels = requireChannels(await readAlertChannels(fake.client, ['user-1', 'user-2']))

    expect(channels.get('user-1')).toEqual({ inApp: false, email: true, weeklyReport: true })
    expect(channels.get('user-2')).toEqual(ON)
  })

  test('turns email and the weekly report off when a global row disables email', async () => {
    const fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            user_id: 'user-1',
            workspace_id: 'ws-a',
            event_type: '*',
            in_app: true,
            email: false,
            digest: 'daily',
          },
        ],
      },
    })

    const channels = requireChannels(await readAlertChannels(fake.client, ['user-1']))

    expect(channels.get('user-1')).toEqual({ inApp: true, email: false, weeklyReport: false })
  })

  test('turns only the weekly report off when a weekly_report row disables email', async () => {
    const fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            user_id: 'user-1',
            workspace_id: 'ws-a',
            event_type: 'weekly_report',
            in_app: true,
            email: false,
            digest: 'daily',
          },
        ],
      },
    })

    const channels = requireChannels(await readAlertChannels(fake.client, ['user-1']))

    expect(channels.get('user-1')).toEqual({ inApp: true, email: true, weeklyReport: false })
  })

  test('turns only the weekly report off when a weekly_report row sets digest off', async () => {
    const fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            user_id: 'user-1',
            workspace_id: 'ws-a',
            event_type: 'weekly_report',
            in_app: true,
            email: true,
            digest: 'off',
          },
        ],
      },
    })

    const channels = requireChannels(await readAlertChannels(fake.client, ['user-1']))

    expect(channels.get('user-1')).toEqual({ inApp: true, email: true, weeklyReport: false })
  })

  test('turns only the weekly report off when a global row sets digest off', async () => {
    const fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            user_id: 'user-1',
            workspace_id: 'ws-a',
            event_type: '*',
            in_app: true,
            email: true,
            digest: 'off',
          },
        ],
      },
    })

    const channels = requireChannels(await readAlertChannels(fake.client, ['user-1']))

    expect(channels.get('user-1')).toEqual({ inApp: true, email: true, weeklyReport: false })
  })

  test('keeps a channel off when another workspace still has it on', async () => {
    const fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            user_id: 'user-1',
            workspace_id: 'ws-b',
            event_type: '*',
            in_app: false,
            email: false,
            digest: 'daily',
          },
          {
            user_id: 'user-1',
            workspace_id: 'ws-a',
            event_type: '*',
            in_app: true,
            email: true,
            digest: 'daily',
          },
        ],
      },
    })

    const channels = requireChannels(await readAlertChannels(fake.client, ['user-1']))

    expect(channels.get('user-1')).toEqual({ inApp: false, email: false, weeklyReport: false })
  })

  test('does not turn in-app off for a weekly_report row', async () => {
    const fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            user_id: 'user-1',
            workspace_id: 'ws-a',
            event_type: 'weekly_report',
            in_app: false,
            email: true,
            digest: 'daily',
          },
        ],
      },
    })

    const channels = requireChannels(await readAlertChannels(fake.client, ['user-1']))

    expect(channels.get('user-1')).toEqual(ON)
  })

  test('does not filter notification preferences by workspace', async () => {
    const fake = createFakeSupabase({ tables: { notification_preferences: [] } })

    await readAlertChannels(fake.client, ['user-1'])

    expect(fake.calls).toEqual([
      {
        table: 'notification_preferences',
        op: 'select',
        filters: [
          { kind: 'in', column: 'user_id', value: ['user-1'] },
          { kind: 'in', column: 'event_type', value: ['*', 'weekly_report'] },
        ],
      },
    ])
  })

  test('returns null and logs the error code once when the preference read fails', async () => {
    const fake = createFakeSupabase({
      errors: { notification_preferences: 'boom' },
    })
    const errorLog = spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(await readAlertChannels(fake.client, ['user-1'])).toBeNull()
      expect(errorLog.mock.calls).toHaveLength(1)
      const logged = String(errorLog.mock.calls[0]?.[0])
      expect(logged).toContain('FAKE')
      expect(logged).not.toContain('user-1')
      expect(logged).not.toContain('boom')
    } finally {
      errorLog.mockRestore()
    }
  })
})
