import { afterAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'

import { createFakeSupabase, type TFakeTables } from '@/lib/test-support/fake-supabase'

const OPTED_IN = 'user-in'
const OPTED_OUT = 'user-out'
const OPTED_IN_EMAIL = 'in@example.com'
const OPTED_OUT_EMAIL = 'out@example.com'

const savedCronSecret = process.env.CRON_SECRET
process.env.CRON_SECRET = 'test-secret'

interface ISentWeeklyReport {
  email: string
  report: unknown
  scanId: string
  host: string
}

let fake = createFakeSupabase()
const sentMails: ISentWeeklyReport[] = []

const realSupabase = await import('@isreadyai/supabase')
const realScanner = await import('@isreadyai/scanner')
const realEmail = await import('@/lib/email-monitoring')

mock.module('@isreadyai/supabase', () => ({
  ...realSupabase,
  createServiceClient: () => Promise.resolve(fake.client),
  isSupabaseConfigured: () => true,
}))
mock.module('@isreadyai/scanner', () => ({
  ...realScanner,
  isScanReport: () => true,
}))
mock.module('@/lib/email-monitoring', () => ({
  ...realEmail,
  sendWeeklyReportEmail: (
    email: string,
    report: Parameters<typeof realEmail.sendWeeklyReportEmail>[1],
    scanId: string,
    host: string,
  ): Promise<boolean> => {
    sentMails.push({ email, report, scanId, host })
    return Promise.resolve(true)
  },
}))

const { GET } = await import('./route')

afterAll(() => {
  if (savedCronSecret === undefined) {
    delete process.env.CRON_SECRET
  } else {
    process.env.CRON_SECRET = savedCronSecret
  }
  mock.module('@isreadyai/supabase', () => realSupabase)
  mock.module('@isreadyai/scanner', () => realScanner)
  mock.module('@/lib/email-monitoring', () => realEmail)
})

function weeklyTables(): TFakeTables {
  return {
    monitoring_schedules: [
      {
        id: 'sched-1',
        website_id: 'site-1',
        paused_at: null,
        last_weekly_report_at: null,
      },
    ],
    websites: [{ id: 'site-1', host: 'example.com', workspace_id: 'ws-a' }],
    scans: [
      {
        id: 'scan-1',
        website_id: 'site-1',
        status: 'done',
        report: { overall: 90 },
        created_at: '2026-11-10T00:00:00.000Z',
      },
    ],
    workspace_members: [
      { workspace_id: 'ws-a', user_id: OPTED_IN, status: 'active' },
      { workspace_id: 'ws-a', user_id: OPTED_OUT, status: 'active' },
    ],
    profiles: [
      { id: OPTED_IN, email: OPTED_IN_EMAIL },
      { id: OPTED_OUT, email: OPTED_OUT_EMAIL },
    ],
    notification_preferences: [
      {
        workspace_id: 'ws-b',
        user_id: OPTED_OUT,
        event_type: '*',
        email: false,
        in_app: true,
        digest: 'daily',
      },
    ],
  }
}

function cronRequest(authorized: boolean): Request {
  const headers: Record<string, string> = {}
  if (authorized) {
    headers.authorization = 'Bearer test-secret'
  }
  return new Request('https://isready.ai/api/cron/weekly-report', { headers })
}

function scheduleStamp(): unknown {
  return fake.tables.monitoring_schedules?.find((row) => row.id === 'sched-1')
    ?.last_weekly_report_at
}

function expectIsoStamp(value: unknown): void {
  expect(typeof value).toBe('string')
  if (typeof value !== 'string') {
    return
  }
  expect(new Date(value).toISOString()).toBe(value)
}

beforeEach(() => {
  sentMails.length = 0
})

describe('GET /api/cron/weekly-report', () => {
  test('emails the opted-in member and stamps the schedule', async () => {
    fake = createFakeSupabase({ tables: weeklyTables() })

    const response = await GET(cronRequest(true))

    expect(await response.json()).toEqual({ sent: 1 })
    expect(sentMails).toEqual([
      {
        email: OPTED_IN_EMAIL,
        report: { overall: 90 },
        scanId: 'scan-1',
        host: 'example.com',
      },
    ])
    expectIsoStamp(scheduleStamp())
  })

  test('sends nothing when notification preferences cannot be read', async () => {
    await expectUnread(
      'notification_preferences',
      'alert-preferences: notification_preferences read failed: FAKE',
    )
  })

  test('sends nothing when workspace members cannot be read', async () => {
    await expectUnread('workspace_members', 'weekly-report: workspace_members read failed: FAKE')
  })

  test('sends nothing when profiles cannot be read', async () => {
    await expectUnread('profiles', 'weekly-report: profiles read failed: FAKE')
  })

  test('retries a schedule left due after preferences could not be read', async () => {
    fake = createFakeSupabase({
      tables: weeklyTables(),
      errors: { notification_preferences: 'boom' },
    })
    const errorLog = spyOn(console, 'error').mockImplementation(() => {})
    try {
      const failed = await GET(cronRequest(true))
      expect(await failed.json()).toEqual({ sent: 0 })
      expect(sentMails).toHaveLength(0)
      expect(scheduleStamp()).toBeNull()

      const retained = fake.tables
      fake = createFakeSupabase({ tables: retained })
      sentMails.length = 0
      const retried = await GET(cronRequest(true))

      expect(await retried.json()).toEqual({ sent: 1 })
      expect(sentMails.map((mail) => mail.email)).toEqual([OPTED_IN_EMAIL])
      expectIsoStamp(scheduleStamp())
      expect(errorLog.mock.calls).toHaveLength(1)
    } finally {
      errorLog.mockRestore()
    }
  })

  test('rejects a request without the bearer token', async () => {
    fake = createFakeSupabase({ tables: weeklyTables() })

    const response = await GET(cronRequest(false))

    expect(response.status).toBe(401)
    expect(sentMails).toHaveLength(0)
  })
})

async function expectUnread(table: string, logged: string): Promise<void> {
  fake = createFakeSupabase({
    tables: weeklyTables(),
    errors: { [table]: 'boom' },
  })
  const errorLog = spyOn(console, 'error').mockImplementation(() => {})
  try {
    const response = await GET(cronRequest(true))
    expect(await response.json()).toEqual({ sent: 0 })
    expect(sentMails).toHaveLength(0)
    expect(scheduleStamp()).toBeNull()
    expect(errorLog.mock.calls).toHaveLength(1)
    const text = String(errorLog.mock.calls[0]?.[0])
    expect(text).toBe(logged)
    expect(text).not.toContain(OPTED_IN_EMAIL)
    expect(text).not.toContain(OPTED_OUT_EMAIL)
  } finally {
    errorLog.mockRestore()
  }
}
