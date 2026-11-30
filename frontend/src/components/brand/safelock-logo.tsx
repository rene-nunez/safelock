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
        viewBox="0 0 32 32"
        className="size-[1.1em] shrink-0"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M16 2.75 5.5 6.75v7.9c0 6.2 4.3 11.2 10.5 13.6 6.2-2.4 10.5-7.4 10.5-13.6V6.75L16 2.75Z"
          fill="currentColor"
          fillOpacity="0.12"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="14.25" r="2.5" fill="currentColor" />
        <path d="M14.5 16.4h3l1 5.6h-5l1-5.6Z" fill="currentColor" />
      </svg>
      Safelock
    </span>
  )
}
