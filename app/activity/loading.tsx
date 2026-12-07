import { Skeleton } from '@/components/ui/skeleton'

export default function ActivityLoading() {
  return (
    <div className="lg:pl-64" aria-busy="true" aria-label="Loading activity">
      <div className="h-16 border-b border-border" />
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 pt-8 md:px-8">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-5 w-72" />
        </div>
        <div className="flex max-w-3xl flex-col gap-4">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      </div>
    </div>
  )
}
