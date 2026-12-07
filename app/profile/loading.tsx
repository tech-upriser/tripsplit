import { Skeleton } from '@/components/ui/skeleton'

export default function ProfileLoading() {
  return (
    <div className="lg:pl-64" aria-busy="true" aria-label="Loading profile">
      <div className="h-16 border-b border-border" />
      <div className="mx-auto flex max-w-xl flex-col gap-8 px-5 pt-6 md:px-8 md:pt-12">
        <Skeleton className="h-3 w-24 rounded-full" />
        <div className="flex items-center gap-4">
          <Skeleton className="size-16 rounded-full" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-7 w-44 rounded-md" />
            <Skeleton className="h-4 w-36 rounded-md" />
          </div>
        </div>
        <Skeleton className="h-12 rounded-xl" />
        <div className="flex flex-col gap-3">
          <Skeleton className="h-14 rounded-md" />
          <Skeleton className="h-14 rounded-md" />
        </div>
      </div>
    </div>
  )
}
