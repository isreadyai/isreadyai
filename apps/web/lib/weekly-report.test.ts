import { describe, expect, spyOn, test } from 'bun:test'

import { createFakeSupabase } from '@/lib/test-support/fake-supabase'
import { weeklyRecipients } from '@/lib/weekly-report'

describe('weeklyRecipients', () => {
  test('excludes a member whose opt-out was saved in another workspace', async () => {
    const fake = createFakeSupabase({
      tables: {
        workspace_members: [
          { workspace_id: 'ws-a', user_id: 'user-1', status: 'active' },
          { workspace_id: 'ws-b', user_id: 'user-1', status: 'active' },
        ],
        notification_preferences: [
          {
            workspace_id: 'ws-b',
            user_id: 'user-1',
            event_type: '*',
            email: false,
            in_app: true,
            digest: 'daily',
          },
        ],
        profiles: [{ id: 'user-1', email: 'one@example.com' }],
      },
    })

    const emails = await weeklyRecipients(fake.client, 'ws-a')

    expect(emails).toEqual([])
  })

  test('excludes a member whose weekly_report digest is off', async () => {
    const fake = createFakeSupabase({
      tables: {
        workspace_members: [{ workspace_id: 'ws-a', user_id: 'user-1', status: 'active' }],
        notification_preferences: [
          {
            workspace_id: 'ws-a',
            user_id: 'user-1',
            event_type: 'weekly_report',
            email: true,
            in_app: true,
            digest: 'off',
          },
        ],
        profiles: [{ id: 'user-1', email: 'one@example.com' }],
      },
    })

    const emails = await weeklyRecipients(fake.client, 'ws-a')

    expect(emails).toEqual([])
  })

  test('excludes a member whose global email switch is off in this workspace', async () => {
    const fake = createFakeSupabase({
      tables: {
        workspace_members: [{ workspace_id: 'ws-a', user_id: 'user-1', status: 'active' }],
        notification_preferences: [
          {
            workspace_id: 'ws-a',
            user_id: 'user-1',
            event_type: '*',
            email: false,
            in_app: true,
            digest: 'daily',
          },
        ],
        profiles: [{ id: 'user-1', email: 'one@example.com' }],
      },
    })

    const emails = await weeklyRecipients(fake.client, 'ws-a')

    expect(emails).toEqual([])
  })

  test('keeps the other members when one member opted out', async () => {
    const fake = createFakeSupabase({
      tables: {
        workspace_members: [
          { workspace_id: 'ws-a', user_id: 'user-1', status: 'active' },
          { workspace_id: 'ws-a', user_id: 'user-2', status: 'active' },
        ],
        notification_preferences: [
          {
            workspace_id: 'ws-a',
            user_id: 'user-1',
            event_type: '*',
            email: false,
            in_app: true,
            digest: 'daily',
          },
        ],
        profiles: [
          { id: 'user-1', email: 'one@example.com' },
          { id: 'user-2', email: 'two@example.com' },
        ],
      },
    })

    const emails = await weeklyRecipients(fake.client, 'ws-a')

    expect(emails).toEqual(['two@example.com'])
  })

  test('includes active members who have no preference rows', async () => {
    const fake = createFakeSupabase({
      tables: {
        workspace_members: [{ workspace_id: 'ws-a', user_id: 'user-1', status: 'active' }],
        profiles: [{ id: 'user-1', email: 'one@example.com' }],
      },
    })

    const emails = await weeklyRecipients(fake.client, 'ws-a')

    expect(emails).toEqual(['one@example.com'])
  })

  test('skips profiles with a null or empty email', async () => {
    const fake = createFakeSupabase({
      tables: {
        workspace_members: [
          { workspace_id: 'ws-a', user_id: 'user-null', status: 'active' },
          { workspace_id: 'ws-a', user_id: 'user-empty', status: 'active' },
          { workspace_id: 'ws-a', user_id: 'user-ok', status: 'active' },
        ],
        profiles: [
          { id: 'user-null', email: null },
          { id: 'user-empty', email: '' },
          { id: 'user-ok', email: 'ok@example.com' },
        ],
      },
    })

    const emails = await weeklyRecipients(fake.client, 'ws-a')

    expect(emails).toEqual(['ok@example.com'])
  })

  test('excludes members who are not active and members of other workspaces', async () => {
    const fake = createFakeSupabase({
      tables: {
        workspace_members: [
          { workspace_id: 'ws-a', user_id: 'user-active', status: 'active' },
          { workspace_id: 'ws-a', user_id: 'user-invited', status: 'invited' },
          { workspace_id: 'ws-b', user_id: 'user-other', status: 'active' },
        ],
        profiles: [
          { id: 'user-active', email: 'active@example.com' },
          { id: 'user-invited', email: 'invited@example.com' },
          { id: 'user-other', email: 'other@example.com' },
        ],
      },
    })

    const emails = await weeklyRecipients(fake.client, 'ws-a')

    expect(emails).toEqual(['active@example.com'])
  })

  test('returns no recipients and skips preference and profile queries when there are no members', async () => {
    const fake = createFakeSupabase({
      tables: {
        workspace_members: [],
        notification_preferences: [
          {
            workspace_id: 'ws-a',
            user_id: 'user-1',
            event_type: '*',
            email: true,
            in_app: true,
            digest: 'daily',
          },
        ],
        profiles: [{ id: 'user-1', email: 'one@example.com' }],
      },
    })

    const emails = await weeklyRecipients(fake.client, 'ws-a')

    expect(emails).toEqual([])
    expect(fake.calls.map((call) => call.table)).toEqual(['workspace_members'])
  })

  test('returns an empty list when the workspace has no members', async () => {
    const fake = createFakeSupabase({ tables: { workspace_members: [] } })
    const errorLog = spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(await weeklyRecipients(fake.client, 'ws-a')).toEqual([])
      expect(errorLog.mock.calls).toHaveLength(0)
    } finally {
      errorLog.mockRestore()
    }
  })

  test('returns null when workspace members cannot be read', async () => {
    const fake = createFakeSupabase({
      tables: {
        workspace_members: [{ workspace_id: 'ws-a', user_id: 'user-1', status: 'active' }],
        profiles: [{ id: 'user-1', email: 'one@example.com' }],
      },
      errors: { workspace_members: 'boom' },
    })
    const errorLog = spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(await weeklyRecipients(fake.client, 'ws-a')).toBeNull()
      expect(errorLog.mock.calls).toHaveLength(1)
      const logged = String(errorLog.mock.calls[0]?.[0])
      expect(logged).toBe('weekly-report: workspace_members read failed: FAKE')
      expect(logged).not.toContain('one@example.com')
      expect(logged).not.toContain('user-1')
    } finally {
      errorLog.mockRestore()
    }
  })

  test('returns null when notification preferences cannot be read', async () => {
    const fake = createFakeSupabase({
      tables: {
        workspace_members: [{ workspace_id: 'ws-a', user_id: 'user-1', status: 'active' }],
        profiles: [{ id: 'user-1', email: 'one@example.com' }],
      },
      errors: { notification_preferences: 'boom' },
    })
    const errorLog = spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(await weeklyRecipients(fake.client, 'ws-a')).toBeNull()
      expect(errorLog.mock.calls).toHaveLength(1)
      const logged = String(errorLog.mock.calls[0]?.[0])
      expect(logged).toBe('alert-preferences: notification_preferences read failed: FAKE')
      expect(logged).not.toContain('weekly-report:')
      expect(logged).not.toContain('one@example.com')
      expect(logged).not.toContain('user-1')
    } finally {
      errorLog.mockRestore()
    }
  })

  test('returns null when profiles cannot be read', async () => {
    const fake = createFakeSupabase({
      tables: {
        workspace_members: [{ workspace_id: 'ws-a', user_id: 'user-1', status: 'active' }],
        profiles: [{ id: 'user-1', email: 'one@example.com' }],
      },
      errors: { profiles: 'boom' },
    })
    const errorLog = spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(await weeklyRecipients(fake.client, 'ws-a')).toBeNull()
      expect(errorLog.mock.calls).toHaveLength(1)
      const logged = String(errorLog.mock.calls[0]?.[0])
      expect(logged).toBe('weekly-report: profiles read failed: FAKE')
      expect(logged).not.toContain('one@example.com')
      expect(logged).not.toContain('user-1')
    } finally {
      errorLog.mockRestore()
    }
  })
})
