import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'

import { SessionLoader } from '@/components/auth/session-loader'
import { SafelockLogo } from '@/components/brand/safelock-logo'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { InlineNotice } from '@/components/ui/inline-notice'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/ui/password-input'
import { useAuth } from '@/hooks/use-auth'
import { ApiError } from '@/lib/api'

const loginSchema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
})

type LoginValues = z.infer<typeof loginSchema>

type LoginLocationState = {
  from?: string
  passwordChanged?: boolean
  emailChanged?: boolean
}

const currentTimestamp = () => Date.now()

export function LoginPage() {
  const { user, isLoading, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = location.state as LoginLocationState | null
  const from = locationState?.from ?? '/'
  const successMessage =
    locationState?.passwordChanged && locationState?.emailChanged
      ? 'Email and password changed. Sign in with your new credentials.'
      : locationState?.passwordChanged
        ? 'Password changed. Sign in with your new password.'
        : locationState?.emailChanged
          ? 'Email changed. Sign in with your new email.'
          : null
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(null)
  const [now, setNow] = useState(() => currentTimestamp())
  const remaining = lockoutUntil
    ? Math.max(0, Math.ceil((lockoutUntil - now) / 1000))
    : 0
  const locked = remaining > 0

  useEffect(() => {
    if (!locked) return
    const timer = window.setInterval(() => setNow(currentTimestamp()), 500)
    return () => window.clearInterval(timer)
  }, [locked])

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  async function onSubmit(values: LoginValues) {
    form.clearErrors('root')
    try {
      await signIn(values.email, values.password)
      setLockoutUntil(null)
      navigate(from, { replace: true })
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 429 &&
        error.retryAfter !== undefined
      ) {
        setNow(currentTimestamp())
        setLockoutUntil(currentTimestamp() + error.retryAfter * 1000)
        return
      }
      form.setError('root', {
        message:
          error instanceof ApiError
            ? error.message
            : 'Could not sign in. Try again.',
      })
    }
  }

  if (isLoading) {
    return <SessionLoader />
  }

  if (user !== null) {
    return <Navigate to={from} replace />
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-4 text-center">
          <SafelockLogo className="text-3xl" />
          <p className="text-sm text-muted-foreground">Sign in to continue</p>
        </div>

        <Card className="py-5">
          <CardContent>
            <form
              noValidate
              className="grid gap-4"
              onSubmit={form.handleSubmit(onSubmit)}
            >
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@example.com"
                  disabled={locked}
                  aria-invalid={Boolean(form.formState.errors.email)}
                  {...form.register('email')}
                />
                <InlineNotice
                  compact
                  message={form.formState.errors.email?.message}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="password">Password</Label>
                <PasswordInput
                  id="password"
                  autoComplete="current-password"
                  disabled={locked}
                  aria-invalid={Boolean(form.formState.errors.password)}
                  {...form.register('password')}
                />
                <InlineNotice
                  compact
                  message={form.formState.errors.password?.message}
                />
              </div>

              <InlineNotice
                tone="success"
                message={successMessage}
              />
              <InlineNotice
                message={
                  locked
                    ? `Too many attempts. Try again in ${remaining} s.`
                    : form.formState.errors.root?.message
                }
              />

              <Button
                type="submit"
                className="mt-1 w-full"
                disabled={locked || form.formState.isSubmitting}
              >
                {form.formState.isSubmitting ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" />
                    Signing in
                  </>
                ) : locked ? (
                  `Try again in ${remaining} s`
                ) : (
                  'Sign in'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
