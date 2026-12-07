import type { SignInInput, SignUpInput } from '@/lib/validation/auth'

export type AuthErrorCode =
  | 'not-configured'
  | 'invalid-credentials'
  | 'email-in-use'
  | 'network'
  | 'unknown'

export type AuthResult = { ok: true } | { ok: false; code: AuthErrorCode; message: string }

/**
 * Contract the UI depends on. The Firebase Authentication implementation
 * (modular SDK) will satisfy this interface; components never import
 * Firebase directly.
 */
export interface AuthService {
  signUp(input: Omit<SignUpInput, 'confirmPassword'>): Promise<AuthResult>
  signIn(input: SignInInput): Promise<AuthResult>
  sendPasswordReset(email: string): Promise<AuthResult>
}

const NOT_CONFIGURED: AuthResult = {
  ok: false,
  code: 'not-configured',
  message:
    'Accounts aren’t switched on yet. Nothing was sent or saved — sign-up opens once authentication is connected.',
}

const unconfiguredAuthService: AuthService = {
  signUp: async () => NOT_CONFIGURED,
  signIn: async () => NOT_CONFIGURED,
  sendPasswordReset: async () => NOT_CONFIGURED,
}

export const authService: AuthService = unconfiguredAuthService
