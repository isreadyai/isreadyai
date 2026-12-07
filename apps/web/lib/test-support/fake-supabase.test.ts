import { describe, expect, test } from 'bun:test'

import { createFakeSupabase } from '@/lib/test-support/fake-supabase'

const PGRST116 = {
  message: 'JSON object requested, multiple (or no) rows returned',
  code: 'PGRST116',
}

function expectResult(
  result: { data: unknown; error: { message: string; code: string } | null },
  data: unknown,
  error: { message: string; code: string } | null = null,
): void {
  expect(result.data).toEqual(data)
  expect(result.error).toEqual(error)
}

const PROFILES = [
  { id: '1', email: 'b@example.com', plan: 'free' },
  { id: '2', email: null, plan: 'pro' },
  { id: '3', email: 'a@example.com', plan: 'free' },
]

describe('createFakeSupabase', () => {
  test('filters with eq, neq, in, is and not', async () => {
    const fake = createFakeSupabase({ tables: { profiles: PROFILES } })
    const { client } = fake

    const eq = await client.from('profiles').select('id').eq('plan', 'free')
    expect(eq.data).toEqual([{ id: '1' }, { id: '3' }])

    const neq = await client.from('profiles').select('id').neq('plan', 'free')
    expect(neq.data).toEqual([{ id: '2' }])

    const included = await client.from('profiles').select('id').in('id', ['1', '3'])
    expect(included.data).toEqual([{ id: '1' }, { id: '3' }])

    const missingEmail = await client.from('profiles').select('id').is('email', null)
    expect(missingEmail.data).toEqual([{ id: '2' }])

    const withEmail = await client.from('profiles').select('id').not('email', 'is', null)
    expect(withEmail.data).toEqual([{ id: '1' }, { id: '3' }])

    const notPro = await client.from('profiles').select('id').not('plan', 'eq', 'pro')
    expect(notPro.data).toEqual([{ id: '1' }, { id: '3' }])
  })

  test('is null matches a null value and a missing column', async () => {
    const fake = createFakeSupabase({
      tables: {
        profiles: [{ id: '1', email: null }, { id: '2' }, { id: '3', email: 'a@example.com' }],
      },
    })

    const isNull = await fake.client.from('profiles').select('id').is('email', null)
    expect(isNull.data).toEqual([{ id: '1' }, { id: '2' }])
  })

  test('not rejects an unsupported operator', () => {
    const fake = createFakeSupabase({ tables: { profiles: PROFILES } })
    expect(() => fake.client.from('profiles').select('id').not('email', 'gt', 'a')).toThrow(
      'fake-supabase: unsupported not operator',
    )
  })

  test('lte matches a same-type value and excludes null cells', async () => {
    const cutoff = '2026-11-10T08:00:00.000Z'
    const fake = createFakeSupabase({
      tables: {
        monitoring_schedules: [
          { id: 'early', last_weekly_report_at: '2026-11-01T00:00:00.000Z', alert_delta: 1 },
          { id: 'equal', last_weekly_report_at: cutoff, alert_delta: 3 },
          { id: 'late', last_weekly_report_at: '2026-11-20T00:00:00.000Z', alert_delta: 9 },
          { id: 'empty', last_weekly_report_at: null, alert_delta: null },
          { id: 'missing', alert_delta: 0 },
          { id: 'crossed', last_weekly_report_at: 1, alert_delta: 1 },
        ],
      },
    })

    const byTime = await fake.client
      .from('monitoring_schedules')
      .select('id')
      .lte('last_weekly_report_at', cutoff)
    expect(byTime.data).toEqual([{ id: 'early' }, { id: 'equal' }])

    const byNumber = await fake.client
      .from('monitoring_schedules')
      .select('id')
      .lte('alert_delta', 3)
    expect(byNumber.data).toEqual([
      { id: 'early' },
      { id: 'equal' },
      { id: 'missing' },
      { id: 'crossed' },
    ])
    expect(fake.calls[0]?.filters).toEqual([
      { kind: 'lte', column: 'last_weekly_report_at', value: cutoff },
    ])
  })

  test('or matches is.null or an lte iso timestamp', async () => {
    const cutoff = '2026-11-10T08:00:00.000Z'
    const expression = `last_weekly_report_at.is.null,last_weekly_report_at.lte.${cutoff}`
    const fake = createFakeSupabase({
      tables: {
        monitoring_schedules: [
          { id: 'due-null', paused_at: null, last_weekly_report_at: null },
          { id: 'due-old', paused_at: null, last_weekly_report_at: '2026-11-01T00:00:00.000Z' },
          { id: 'fresh', paused_at: null, last_weekly_report_at: '2026-11-18T00:00:00.000Z' },
          { id: 'paused', paused_at: cutoff, last_weekly_report_at: null },
        ],
      },
    })

    const result = await fake.client
      .from('monitoring_schedules')
      .select('id')
      .is('paused_at', null)
      .or(expression)

    expect(result.data).toEqual([{ id: 'due-null' }, { id: 'due-old' }])
    expect(fake.calls[0]?.filters).toEqual([
      { kind: 'is', column: 'paused_at', value: null },
      { kind: 'or', column: '', value: expression },
    ])
  })

  test('or matches nothing when every term misses', async () => {
    const fake = createFakeSupabase({
      tables: {
        monitoring_schedules: [{ id: 'fresh', last_weekly_report_at: '2026-11-18T00:00:00.000Z' }],
      },
    })

    const result = await fake.client
      .from('monitoring_schedules')
      .select('id')
      .or('last_weekly_report_at.is.null,last_weekly_report_at.lte.2026-11-10T08:00:00.000Z')

    expect(result.data).toEqual([])
  })

  test('or rejects an unsupported operator', () => {
    const fake = createFakeSupabase({ tables: { profiles: PROFILES } })
    expect(() => fake.client.from('profiles').select('id').or('email.gt.a')).toThrow(
      'fake-supabase: unsupported or term',
    )
  })

  test('projects named columns and returns every column for star', async () => {
    const fake = createFakeSupabase({ tables: { profiles: PROFILES } })

    const projected = await fake.client.from('profiles').select('id, email').eq('id', '1')
    expect(projected.data).toEqual([{ id: '1', email: 'b@example.com' }])

    const filtered = await fake.client.from('profiles').select('id').eq('plan', 'pro')
    expect(filtered.data).toEqual([{ id: '2' }])

    const star = await fake.client.from('profiles').select('*').eq('id', '2')
    expectResult(star, [{ id: '2', email: null, plan: 'pro' }])

    const all = await fake.client.from('profiles').select().eq('id', '3')
    expectResult(all, [{ id: '3', email: 'a@example.com', plan: 'free' }])
  })

  test('orders with nulls last and limits after ordering', async () => {
    const fake = createFakeSupabase({ tables: { profiles: PROFILES } })

    const ascending = await fake.client.from('profiles').select('id').order('email').limit(2)
    expect(ascending.data).toEqual([{ id: '3' }, { id: '1' }])

    const descending = await fake.client
      .from('profiles')
      .select('id')
      .order('email', { ascending: false })
    expect(descending.data).toEqual([{ id: '1' }, { id: '3' }, { id: '2' }])
  })

  test('maybeSingle returns null, the row, or PGRST116', async () => {
    const fake = createFakeSupabase({ tables: { profiles: PROFILES } })

    const none = await fake.client.from('profiles').select('id').eq('id', 'missing').maybeSingle()
    expectResult(none, null)

    const one = await fake.client.from('profiles').select('id, plan').eq('id', '2').maybeSingle()
    expectResult(one, { id: '2', plan: 'pro' })

    const many = await fake.client.from('profiles').select('id').maybeSingle()
    expectResult(many, null, PGRST116)
  })

  test('single returns the row or PGRST116', async () => {
    const fake = createFakeSupabase({ tables: { profiles: PROFILES } })

    const none = await fake.client.from('profiles').select('id').eq('id', 'missing').single()
    expectResult(none, null, PGRST116)

    const one = await fake.client.from('profiles').select('id').eq('id', '1').single()
    expectResult(one, { id: '1' })

    const many = await fake.client.from('profiles').select('id').single()
    expectResult(many, null, PGRST116)
  })

  test('inserts copies, updates matches, and deletes matches', async () => {
    const fake = createFakeSupabase({
      tables: {
        profiles: [
          { id: '1', email: 'a@example.com', plan: 'free' },
          { id: '2', email: 'b@example.com', plan: 'free' },
        ],
      },
    })
    const inserted = { id: '3', email: 'c@example.com', plan: 'pro' }

    const insertResult = await fake.client.from('profiles').insert(inserted)
    inserted.email = 'changed@example.com'
    expectResult(insertResult, null)
    expect(fake.tables.profiles).toEqual([
      { id: '1', email: 'a@example.com', plan: 'free' },
      { id: '2', email: 'b@example.com', plan: 'free' },
      { id: '3', email: 'c@example.com', plan: 'pro' },
    ])

    const updateResult = await fake.client.from('profiles').update({ plan: 'team' }).eq('id', '1')
    expectResult(updateResult, null)
    expect(fake.tables.profiles?.[0]).toEqual({ id: '1', email: 'a@example.com', plan: 'team' })
    expect(fake.tables.profiles?.[1]).toEqual({ id: '2', email: 'b@example.com', plan: 'free' })

    const returned = await fake.client
      .from('profiles')
      .insert({ id: '4', email: 'd@example.com', plan: 'free' })
      .select('id')
    expectResult(returned, [{ id: '4' }])

    const deleteResult = await fake.client.from('profiles').delete().eq('id', '2')
    expectResult(deleteResult, null)
    expect(fake.tables.profiles?.map((row) => row.id)).toEqual(['1', '3', '4'])
  })

  test('upsert updates a conflict match and appends otherwise', async () => {
    const fake = createFakeSupabase({
      tables: {
        notification_preferences: [
          {
            id: 'pref-1',
            workspace_id: 'ws-a',
            user_id: 'user-1',
            event_type: '*',
            email: true,
            in_app: true,
            digest: 'daily',
          },
        ],
      },
    })

    const appended = await fake.client.from('notification_preferences').upsert(
      {
        workspace_id: 'ws-b',
        user_id: 'user-1',
        event_type: '*',
        email: false,
      },
      { onConflict: 'workspace_id, user_id, event_type' },
    )
    expectResult(appended, null)
    expect(fake.tables.notification_preferences).toHaveLength(2)

    const updated = await fake.client.from('notification_preferences').upsert(
      {
        workspace_id: 'ws-a',
        user_id: 'user-1',
        event_type: '*',
        email: false,
      },
      { onConflict: 'workspace_id, user_id, event_type' },
    )
    expectResult(updated, null)
    expect(fake.tables.notification_preferences).toHaveLength(2)
    expect(fake.tables.notification_preferences?.[0]).toEqual({
      id: 'pref-1',
      workspace_id: 'ws-a',
      user_id: 'user-1',
      event_type: '*',
      email: false,
      in_app: true,
      digest: 'daily',
    })
  })

  test('returns the configured error for reads, writes and terminals without mutating', async () => {
    const fake = createFakeSupabase({
      tables: { profiles: [{ id: '1', email: 'a@example.com', plan: 'free' }] },
      errors: { profiles: 'boom' },
    })

    const read = await fake.client.from('profiles').select('id')
    expectResult(read, null, { message: 'boom', code: 'FAKE' })

    const write = await fake.client.from('profiles').delete().eq('id', '1')
    expectResult(write, null, { message: 'boom', code: 'FAKE' })

    const terminal = await fake.client.from('profiles').select('id').maybeSingle()
    expectResult(terminal, null, { message: 'boom', code: 'FAKE' })

    expect(fake.tables.profiles).toEqual([{ id: '1', email: 'a@example.com', plan: 'free' }])
  })

  test('deep-copies seed tables so the input stays unchanged', async () => {
    const input = {
      profiles: [{ id: '1', email: 'a@example.com', plan: 'free' }],
    }
    const fake = createFakeSupabase({ tables: input })

    await fake.client.from('profiles').update({ plan: 'pro' }).eq('id', '1')

    expect(input.profiles[0]?.plan).toBe('free')
    expect(fake.tables.profiles?.[0]?.plan).toBe('pro')
    expect(fake.tables.profiles).not.toBe(input.profiles)
  })

  test('an unknown table reads as empty and is not created', async () => {
    const fake = createFakeSupabase()
    const result = await fake.client.from('audit_events').select('id')
    expectResult(result, [])
    expect(fake.tables.audit_events).toBeUndefined()
  })

  test('records the call when the operation starts and appends filters after', async () => {
    const fake = createFakeSupabase()
    const query = fake.client.from('profiles').select('id, email').eq('plan', 'pro')

    expect(fake.calls).toEqual([
      {
        table: 'profiles',
        op: 'select',
        filters: [{ kind: 'eq', column: 'plan', value: 'pro' }],
      },
    ])

    query.in('id', ['1']).is('email', null).not('plan', 'eq', 'free')
    expect(fake.calls[0]?.filters).toEqual([
      { kind: 'eq', column: 'plan', value: 'pro' },
      { kind: 'in', column: 'id', value: ['1'] },
      { kind: 'is', column: 'email', value: null },
      { kind: 'not', column: 'plan', value: 'free' },
    ])

    await fake.client.from('profiles').insert({ id: '9', email: 'n@example.com' })
    expect(fake.calls[1]).toEqual({
      table: 'profiles',
      op: 'insert',
      values: { id: '9', email: 'n@example.com' },
      filters: [],
    })
  })
})
