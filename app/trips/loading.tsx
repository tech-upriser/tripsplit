import { Skeleton } from '@/components/ui/skeleton'

export default function TripsLoading() {
  return (
    <div className="lg:pl-64" aria-busy="true" aria-label="Loading your journeys">
      <div className="h-16 border-b border-border" />
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 pt-8 md:px-8">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-5 w-80" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-24 rounded-full" />
          <Skeleton className="h-10 w-24 rounded-full" />
          <Skeleton className="h-10 w-24 rounded-full" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-64 rounded-3xl" />
          <Skeleton className="h-64 rounded-3xl" />
        </div>
      </div>
    </div>
  )
}
