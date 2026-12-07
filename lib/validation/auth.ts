export type FieldErrors<T extends string> = Partial<Record<T, string>>

export interface SignUpInput {
  fullName: string
  email: string
  password: string
  confirmPassword: string
}

export interface SignInInput {
  email: string
  password: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const PASSWORD_MIN_LENGTH = 8

export function validateEmail(email: string): string | undefined {
  const value = email.trim()
  if (!value) return 'Enter your email address.'
  if (value.length > 254 || !EMAIL_PATTERN.test(value)) {
    return 'Enter a valid email address, like name@example.com.'
  }
}

export function validateSignUp(input: SignUpInput): FieldErrors<keyof SignUpInput> {
  const errors: FieldErrors<keyof SignUpInput> = {}
  const name = input.fullName.trim()

  if (!name) errors.fullName = 'Enter your full name.'
  else if (name.length < 2) errors.fullName = 'Name must be at least 2 characters.'
  else if (name.length > 80) errors.fullName = 'Name must be 80 characters or fewer.'

  const emailError = validateEmail(input.email)
  if (emailError) errors.email = emailError

  if (!input.password) errors.password = 'Create a password.'
  else if (input.password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Use at least ${PASSWORD_MIN_LENGTH} characters.`
  } else if (!/[A-Za-z]/.test(input.password) || !/\d/.test(input.password)) {
    errors.password = 'Include at least one letter and one number.'
  }

  if (!input.confirmPassword) errors.confirmPassword = 'Confirm your password.'
  else if (input.confirmPassword !== input.password) {
    errors.confirmPassword = 'Passwords don’t match.'
  }

  return errors
}

export function validateSignIn(input: SignInInput): FieldErrors<keyof SignInInput> {
  const errors: FieldErrors<keyof SignInInput> = {}
  const emailError = validateEmail(input.email)
  if (emailError) errors.email = emailError
  if (!input.password) errors.password = 'Enter your password.'
  return errors
}
