import { Skeleton } from '@/components/ui/skeleton'

export default function HomeLoading() {
  return (
    <div className="lg:pl-64" aria-busy="true" aria-label="Loading your trips">
      <div className="h-16 border-b border-border" />
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 pt-8 md:px-8">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-10 w-full max-w-md" />
          <Skeleton className="h-5 w-64" />
        </div>
        <Skeleton className="h-[30rem] w-full rounded-[2rem]" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-32 rounded-3xl" />
          <Skeleton className="h-32 rounded-3xl" />
        </div>
      </div>
    </div>
  )
}
