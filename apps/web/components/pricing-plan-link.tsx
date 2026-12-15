'use client'

import type { ReactNode } from 'react'
import { Button, EButtonVariant, type TButtonAppearance } from '@/components/ui/button'
import { trackFunnelEvent } from '@/lib/funnel'

/** Get Pro / Get Team. The click is the pricing_clicked funnel event. */
export function PricingPlanLink({
  href,
  appearance,
  children,
}: {
  href: string
  appearance: TButtonAppearance
  children: ReactNode
}) {
  return (
    <Button
      variant={EButtonVariant.SECONDARY}
      appearance={appearance}
      href={href}
      className="w-full text-xs"
      onPress={() => trackFunnelEvent('pricing_clicked')}
    >
      {children}
    </Button>
  )
}
