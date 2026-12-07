import { afterAll, describe, expect, mock, spyOn, test } from 'bun:test'

import { createFakeSupabase, type IFakeCall } from '@/lib/test-support/fake-supabase'

interface ISessionUser {
  id: string
}

const USER_ID = 'user-1'
const OTHER_USER_ID = 'user-2'
const WORKSPACE_A = 'ws-a'
const WORKSPACE_B = 'ws-b'

let currentUser: ISessionUser | null = null
let activeWorkspaceId: string | null = null
let fake = createFakeSupabase()

// mock.module is process-global; re-install the real modules in afterAll so fakes do not leak.
const realServer = await import('@/lib/supabase/server.ts')
const realSupabase = await import('@isreadyai/supabase')
const realCache = await import('next/cache')
const realWorkspace = await import('@/lib/workspace')

mock.module('@/lib/supabase/server.ts', () => ({
  ...realServer,
  createServerSupabaseClient: () =>
    Promise.resolve({
      auth: {
        getUser: (): Promise<{ data: { user: ISessionUser | null } }> =>
          Promise.resolve({ data: { user: currentUser } }),
      },
    }),
}))
mock.module('@isreadyai/supabase', () => ({
  ...realSupabase,
  createServiceClient: () => Promise.resolve(fake.client),
}))
mock.module('next/cache', () => ({ ...realCache, revalidatePath: () => {} }))
mock.module('@/lib/workspace', () => ({
  ...realWorkspace,
  getActiveWorkspaceId: () => Promise.resolve(activeWorkspaceId),
}))

const { getAlertsEnabled, setAlertsEnabled } = await import('./account')

afterAll(() => {
  mock.module('@/lib/supabase/server.ts', () => realServer)
  mock.module('@isreadyai/supabase', () => realSupabase)
  mock.module('next/cache', () => realCache)
  mock.module('@/lib/workspace', () => realWorkspace)
})

function hasWrite(calls: IFakeCall[]): boolean {
  return calls.some(
    (call) =>
      call.op === 'insert' || call.op === 'update' || call.op === 'upsert' || call.op === 'delete',
  )
}

describe('setAlertsEnabled', () => {
  test('turns off the user star rows in every workspace and leaves other rows unchanged', async () => {
    currentUser = { id: USER_ID }
    activeWorkspaceId = WORKSPACE_A
    fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            id: 'pref-a',
            workspace_id: WORKSPACE_A,
            user_id: USER_ID,
            event_type: '*',
            in_app: true,
            email: true,
            digest: 'daily',
            webhook: false,
          },
          {
            id: 'pref-b',
            workspace_id: WORKSPACE_B,
            user_id: USER_ID,
            event_type: '*',
            in_app: true,
            email: true,
            digest: 'daily',
            webhook: true,
          },
          {
            id: 'pref-other',
            workspace_id: WORKSPACE_A,
            user_id: OTHER_USER_ID,
            event_type: '*',
            in_app: true,
            email: true,
            digest: 'daily',
            webhook: false,
          },
          {
            id: 'pref-weekly',
            workspace_id: WORKSPACE_A,
            user_id: USER_ID,
            event_type: 'weekly_report',
            in_app: true,
            email: true,
            digest: 'weekly',
            webhook: false,
          },
        ],
      },
    })

    expect(await setAlertsEnabled(false)).toEqual({ ok: true })
    expect(fake.tables.notification_preferences).toEqual([
      {
        id: 'pref-a',
        workspace_id: WORKSPACE_A,
        user_id: USER_ID,
        event_type: '*',
        in_app: false,
        email: false,
        digest: 'daily',
        webhook: false,
      },
      {
        id: 'pref-b',
        workspace_id: WORKSPACE_B,
        user_id: USER_ID,
        event_type: '*',
        in_app: false,
        email: false,
        digest: 'daily',
        webhook: true,
      },
      {
        id: 'pref-other',
        workspace_id: WORKSPACE_A,
        user_id: OTHER_USER_ID,
        event_type: '*',
        in_app: true,
        email: true,
        digest: 'daily',
        webhook: false,
      },
      {
        id: 'pref-weekly',
        workspace_id: WORKSPACE_A,
        user_id: USER_ID,
        event_type: 'weekly_report',
        in_app: true,
        email: true,
        digest: 'weekly',
        webhook: false,
      },
    ])
  })

  test('creates the active workspace row and updates the row in the other workspace', async () => {
    const enabled = false
    currentUser = { id: USER_ID }
    activeWorkspaceId = WORKSPACE_A
    fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            id: 'pref-b',
            workspace_id: WORKSPACE_B,
            user_id: USER_ID,
            event_type: '*',
            in_app: true,
            email: true,
            digest: 'daily',
            webhook: false,
          },
        ],
      },
    })

    expect(await setAlertsEnabled(enabled)).toEqual({ ok: true })
    expect(fake.tables.notification_preferences).toEqual([
      {
        id: 'pref-b',
        workspace_id: WORKSPACE_B,
        user_id: USER_ID,
        event_type: '*',
        in_app: enabled,
        email: enabled,
        digest: 'daily',
        webhook: false,
      },
      {
        workspace_id: WORKSPACE_A,
        user_id: USER_ID,
        event_type: '*',
        in_app: enabled,
        email: enabled,
      },
    ])
  })

  test('turns previously off rows back on', async () => {
    currentUser = { id: USER_ID }
    activeWorkspaceId = WORKSPACE_A
    fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            id: 'pref-a',
            workspace_id: WORKSPACE_A,
            user_id: USER_ID,
            event_type: '*',
            in_app: false,
            email: false,
            digest: 'daily',
            webhook: false,
          },
          {
            id: 'pref-b',
            workspace_id: WORKSPACE_B,
            user_id: USER_ID,
            event_type: '*',
            in_app: false,
            email: false,
            digest: 'weekly',
            webhook: true,
          },
        ],
      },
    })

    expect(await setAlertsEnabled(true)).toEqual({ ok: true })
    expect(fake.tables.notification_preferences).toEqual([
      {
        id: 'pref-a',
        workspace_id: WORKSPACE_A,
        user_id: USER_ID,
        event_type: '*',
        in_app: true,
        email: true,
        digest: 'daily',
        webhook: false,
      },
      {
        id: 'pref-b',
        workspace_id: WORKSPACE_B,
        user_id: USER_ID,
        event_type: '*',
        in_app: true,
        email: true,
        digest: 'weekly',
        webhook: true,
      },
    ])
  })

  test('rejects an unauthenticated caller without writing', async () => {
    currentUser = null
    activeWorkspaceId = WORKSPACE_A
    fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            id: 'pref-a',
            workspace_id: WORKSPACE_A,
            user_id: USER_ID,
            event_type: '*',
            in_app: true,
            email: true,
            digest: 'daily',
            webhook: false,
          },
        ],
      },
    })

    expect(await setAlertsEnabled(false)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(hasWrite(fake.calls)).toBe(false)
  })

  test('rejects a null workspace without writing', async () => {
    currentUser = { id: USER_ID }
    activeWorkspaceId = null
    fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            id: 'pref-a',
            workspace_id: WORKSPACE_A,
            user_id: USER_ID,
            event_type: '*',
            in_app: true,
            email: true,
            digest: 'daily',
            webhook: false,
          },
        ],
      },
    })

    expect(await setAlertsEnabled(false)).toEqual({ ok: false, error: 'no_workspace' })
    expect(hasWrite(fake.calls)).toBe(false)
  })

  test('returns the forced error and does not upsert', async () => {
    currentUser = { id: USER_ID }
    activeWorkspaceId = WORKSPACE_A
    fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            id: 'pref-a',
            workspace_id: WORKSPACE_A,
            user_id: USER_ID,
            event_type: '*',
            in_app: true,
            email: true,
            digest: 'daily',
            webhook: false,
          },
        ],
      },
      errors: { notification_preferences: 'boom' },
    })

    expect(await setAlertsEnabled(false)).toEqual({ ok: false, error: 'boom' })
    expect(fake.calls.some((call) => call.op === 'upsert')).toBe(false)
  })
})

describe('getAlertsEnabled', () => {
  test('returns true when the caller is unauthenticated', async () => {
    currentUser = null
    fake = createFakeSupabase()

    expect(await getAlertsEnabled()).toBe(true)
  })

  test('returns true when the user has no rows', async () => {
    currentUser = { id: USER_ID }
    fake = createFakeSupabase({ tables: { notification_preferences: [] } })

    expect(await getAlertsEnabled()).toBe(true)
  })

  test('returns false when a star row in a different workspace is off', async () => {
    currentUser = { id: USER_ID }
    activeWorkspaceId = WORKSPACE_A
    fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            id: 'pref-a',
            workspace_id: WORKSPACE_A,
            user_id: USER_ID,
            event_type: '*',
            in_app: true,
            email: true,
            digest: 'daily',
            webhook: false,
          },
          {
            id: 'pref-b',
            workspace_id: WORKSPACE_B,
            user_id: USER_ID,
            event_type: '*',
            in_app: false,
            email: true,
            digest: 'daily',
            webhook: false,
          },
        ],
      },
    })

    expect(await getAlertsEnabled()).toBe(false)
  })

  test('returns true when every star row is on', async () => {
    currentUser = { id: USER_ID }
    activeWorkspaceId = WORKSPACE_A
    fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            id: 'pref-a',
            workspace_id: WORKSPACE_A,
            user_id: USER_ID,
            event_type: '*',
            in_app: true,
            email: true,
            digest: 'daily',
            webhook: false,
          },
          {
            id: 'pref-b',
            workspace_id: WORKSPACE_B,
            user_id: USER_ID,
            event_type: '*',
            in_app: true,
            email: true,
            digest: 'daily',
            webhook: false,
          },
        ],
      },
    })

    expect(await getAlertsEnabled()).toBe(true)
  })

  test('returns true when preference rows cannot be read', async () => {
    currentUser = { id: USER_ID }
    fake = createFakeSupabase({
      errors: { notification_preferences: 'boom' },
    })
    const errorLog = spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(await getAlertsEnabled()).toBe(true)
      expect(errorLog.mock.calls).toHaveLength(1)
    } finally {
      errorLog.mockRestore()
    }
  })
})
