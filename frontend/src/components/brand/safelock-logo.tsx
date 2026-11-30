import { cn } from '@/lib/utils'

type SafelockLogoProps = {
  className?: string
}

export function SafelockLogo({ className }: SafelockLogoProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 font-logo font-bold tracking-[0.01em] text-brand',
        className,
      )}
    >
      <svg
        aria-hidden="true"
        viewBox="6 5 20 21"
        className="size-[1.15em] -translate-y-[0.13em] shrink-0"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M11.5 14h9a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5h-9a2.5 2.5 0 0 1-2.5-2.5v-8a2.5 2.5 0 0 1 2.5-2.5ZM16 17.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6Z"
          fill="currentColor"
          fillRule="evenodd"
        />
        <path
          d="M12.5 14v-3a3.5 3.5 0 0 1 7 0v3"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
      Safelock
    </span>
  )
}
