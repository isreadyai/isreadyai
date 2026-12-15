import { cookies, headers } from 'next/headers'
import { requestAnalyticsDecision, type IAnalyticsDecision } from '@/lib/analytics-consent'
import { gaSessionFromCookies, type IGaSession } from '@/lib/analytics-server'
import { dataFastSessionFromCookies, type IDataFastSession } from '@/lib/datafast-server'

/** Country, consent cookie, and GPC for one request, plus the sessions those allow. */
export async function allowedAnalyticsSessions(): Promise<{
  decision: IAnalyticsDecision
  ga: IGaSession | null
  datafast: IDataFastSession | null
}> {
  const headerStore = await headers()
  const cookieStore = await cookies()
  const read = (name: string) => cookieStore.get(name)?.value
  const decision = requestAnalyticsDecision((name) => headerStore.get(name), read)
  return {
    decision,
    ga: gaSessionFromCookies(read, decision.allowed),
    datafast: dataFastSessionFromCookies(read, decision.allowed),
  }
}
