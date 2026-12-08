import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'

const TONES = [
  'bg-primary text-primary-foreground',
  'bg-coral text-forest',
  'bg-sage text-forest',
  'bg-charcoal text-ivory',
] as const

function toneFor(name: string) {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return TONES[hash % TONES.length]
}

export function MemberAvatar({
  name,
  className,
}: {
  name: string
  className?: string
}) {
  return (
    <Avatar className={cn('ring-2 ring-card', className)}>
      <AvatarFallback className={cn('text-xs font-semibold', toneFor(name))}>
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  )
}

export function MemberAvatarStack({
  names,
  className,
  avatarClassName,
}: {
  names: readonly string[]
  className?: string
  avatarClassName?: string
}) {
  return (
    <ul className={cn('flex -space-x-2', className)} aria-label={`${names.length} members`}>
      {names.map((name, index) => (
        <li key={`${name}-${index}`} title={name}>
          <MemberAvatar name={name} className={avatarClassName} />
          <span className="sr-only">{name}</span>
        </li>
      ))}
    </ul>
  )
}
