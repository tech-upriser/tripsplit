import { cn } from '@/lib/utils'

export function SectionHeading({
  id,
  eyebrow,
  title,
  description,
  align = 'left',
  tone = 'default',
  className,
}: {
  id: string
  eyebrow: string
  title: React.ReactNode
  description?: React.ReactNode
  align?: 'left' | 'center'
  tone?: 'default' | 'inverse'
  className?: string
}) {
  const inverse = tone === 'inverse'
  return (
    <div
      className={cn(
        'flex max-w-2xl flex-col gap-3',
        align === 'center' && 'mx-auto items-center text-center',
        className,
      )}
    >
      <p className={cn('eyebrow', inverse ? 'text-coral' : 'text-coral-ink')}>{eyebrow}</p>
      <h2
        id={id}
        className={cn(
          'font-serif text-3xl leading-tight font-semibold tracking-tight text-balance md:text-[2.75rem]',
          inverse ? 'text-ivory' : 'text-primary',
        )}
      >
        {title}
      </h2>
      {description && (
        <p
          className={cn(
            'text-base leading-relaxed text-pretty md:text-lg',
            inverse ? 'text-ivory/80' : 'text-muted-foreground',
          )}
        >
          {description}
        </p>
      )}
    </div>
  )
}
