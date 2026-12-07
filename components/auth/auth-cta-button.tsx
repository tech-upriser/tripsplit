'use client'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import type { AuthMode } from '@/components/auth/auth-dialog'
import { Button } from '@/components/ui/button'

type AuthCtaButtonProps = Omit<React.ComponentProps<typeof Button>, 'onClick'> & {
  mode: AuthMode
}

export function AuthCtaButton({ mode, ...props }: AuthCtaButtonProps) {
  const { openAuth } = useAuthDialog()
  return <Button type="button" aria-haspopup="dialog" {...props} onClick={() => openAuth(mode)} />
}
