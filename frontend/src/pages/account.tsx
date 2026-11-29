import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { LoaderCircle } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FormActions } from '@/components/ui/form-actions'
import { FormField } from '@/components/ui/form-field'
import { InlineNotice } from '@/components/ui/inline-notice'
import { PasswordInput } from '@/components/ui/password-input'
import { useAuth } from '@/hooks/use-auth'
import {
  ApiError,
  changePassword,
  isBackendUnavailable,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '@/lib/api'

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z
      .string()
      .min(
        PASSWORD_MIN_LENGTH,
        `Use at least ${PASSWORD_MIN_LENGTH} characters`,
      )
      .max(
        PASSWORD_MAX_LENGTH,
        `Use at most ${PASSWORD_MAX_LENGTH} characters`,
      ),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  })

type Values = z.infer<typeof schema>

function errorMessage(error: unknown): string | null {
  if (error === null || error === undefined || isBackendUnavailable(error)) {
    return null
  }
  return error instanceof ApiError
    ? error.message
    : 'Something went wrong. Try again.'
}

export function AccountPage() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  })

  const mutation = useMutation({
    mutationFn: ({ currentPassword, newPassword }: Values) =>
      changePassword(currentPassword, newPassword),
    onSuccess: () => {
      signOut()
      navigate('/login', {
        replace: true,
        state: { passwordChanged: true },
      })
    },
  })

  function onSubmit(values: Values) {
    mutation.mutate(values)
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Change password</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-muted-foreground">
            Signed in as {user?.email ?? '—'}. Changing your password signs you
            out everywhere.
          </p>
          <form
            noValidate
            className="grid gap-4"
            onSubmit={form.handleSubmit(onSubmit)}
          >
            <FormField
              label="Current password"
              htmlFor="current-password"
              error={form.formState.errors.currentPassword?.message}
            >
              <PasswordInput
                autoComplete="current-password"
                disabled={mutation.isPending}
                {...form.register('currentPassword')}
              />
            </FormField>

            <FormField
              label="New password"
              htmlFor="new-password"
              hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
              error={form.formState.errors.newPassword?.message}
            >
              <PasswordInput
                autoComplete="new-password"
                disabled={mutation.isPending}
                {...form.register('newPassword')}
              />
            </FormField>

            <FormField
              label="Confirm new password"
              htmlFor="confirm-password"
              error={form.formState.errors.confirmPassword?.message}
            >
              <PasswordInput
                autoComplete="new-password"
                disabled={mutation.isPending}
                {...form.register('confirmPassword')}
              />
            </FormField>

            <InlineNotice message={errorMessage(mutation.error)} />

            <FormActions>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" />
                    Changing password
                  </>
                ) : (
                  'Change password'
                )}
              </Button>
            </FormActions>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
