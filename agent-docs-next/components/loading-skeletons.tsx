import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

function DocumentRowSkeleton({ className }: { className?: string }) {
  return (
    <Card className={cn("bg-card", className)}>
      <CardContent className="space-y-2 px-4 py-3">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/3" />
      </CardContent>
    </Card>
  )
}

export function DocumentListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <ul className="grid gap-2" role="list" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <li key={index}>
          <DocumentRowSkeleton />
        </li>
      ))}
    </ul>
  )
}

export function HomePageSkeleton() {
  return (
    <div
      className="mx-auto max-w-3xl px-6 py-12"
      aria-label="Loading documents"
      aria-busy="true"
    >
      <header className="mb-8 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-medium">AgentDocs</h1>
        <Skeleton className="h-9 w-28" aria-hidden="true" />
      </header>
      <DocumentListSkeleton />
    </div>
  )
}

export function CommentsSidebarSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-3", className)} aria-hidden="true">
      {Array.from({ length: 3 }, (_, index) => (
        <div
          key={index}
          className="rounded-md border border-border bg-card p-3"
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-3/4" />
            </div>
            <Skeleton className="size-4 rounded-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
          <div className="mt-3 space-y-2">
            <Skeleton className="h-12 w-full" />
            <div className="flex justify-end">
              <Skeleton className="h-6 w-14" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function EditorSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_18rem]"
      aria-hidden="true"
    >
      <div className="space-y-5 pt-2">
        <div className="space-y-3">
          <Skeleton className="h-6 w-4/5" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-10/12" />
          <Skeleton className="h-4 w-9/12" />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-7/12" />
        </div>
      </div>
      <div className="pl-10">
        <CommentsSidebarSkeleton />
      </div>
    </div>
  )
}

export function DocumentContentSkeleton() {
  return (
    <>
      <div className="mb-6 flex items-center gap-4">
        <Skeleton className="h-9 min-w-0 flex-1" aria-hidden="true" />
        <div className="flex -space-x-2" aria-hidden="true">
          <Skeleton className="size-8 rounded-full ring-2 ring-background" />
          <Skeleton className="size-8 rounded-full ring-2 ring-background" />
        </div>
      </div>
      <EditorSkeleton />
    </>
  )
}

export function DocumentPageSkeleton() {
  return (
    <div
      className="mx-auto max-w-6xl px-6 py-8"
      aria-label="Loading document"
      aria-busy="true"
    >
      <Skeleton className="mb-6 h-5 w-32" aria-hidden="true" />
      <DocumentContentSkeleton />
    </div>
  )
}
