import { Skeleton } from '@/components/ui/skeleton'

export default function ProfileLoading() {
  return (
    <div className="lg:pl-64" aria-busy="true" aria-label="Loading profile">
      <div className="h-16 border-b border-border" />
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 pt-8 md:px-8">
        <Skeleton className="h-52 max-w-3xl rounded-[2rem]" />
        <div className="grid max-w-3xl grid-cols-2 gap-3">
          <Skeleton className="h-32 rounded-3xl" />
          <Skeleton className="h-32 rounded-3xl" />
        </div>
      </div>
    </div>
  )
}
