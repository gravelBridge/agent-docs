"use client"

import type { Preloaded } from "convex/react"
import { useMutation, usePreloadedQuery } from "convex/react"
import { Plus } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"

export function HomePageClient({
  preloadedDocs,
}: {
  preloadedDocs: Preloaded<typeof api.documents.list>
}) {
  const docs = usePreloadedQuery(preloadedDocs)
  const create = useMutation(api.documents.create)
  const router = useRouter()
  const [isCreating, setIsCreating] = useState(false)
  const [isPending, startTransition] = useTransition()
  const prefetchedRoutes = useRef(new Set<string>())

  const isCreatePending = isCreating || isPending

  const prefetchDoc = useCallback(
    (docId: Id<"documents">) => {
      const href = `/d/${docId}`
      if (prefetchedRoutes.current.has(href)) return
      prefetchedRoutes.current.add(href)
      router.prefetch(href)
    },
    [router]
  )

  useEffect(() => {
    if (docs.length === 0) return

    const timer = window.setTimeout(() => {
      for (const doc of docs.slice(0, 6)) {
        prefetchDoc(doc._id)
      }
    }, 150)

    return () => window.clearTimeout(timer)
  }, [docs, prefetchDoc])

  async function onCreate() {
    if (isCreatePending) return

    setIsCreating(true)
    const id = await create({})
    const href = `/d/${id}`

    router.prefetch(href)
    startTransition(() => {
      router.push(href)
    })
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <header className="mb-8 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-medium">AgentDocs</h1>
        <Button
          onClick={onCreate}
          disabled={isCreatePending}
          aria-busy={isCreatePending}
          className="h-9 gap-1.5 pr-3 pl-2.5 text-sm"
        >
          <Plus className="size-4" />
          {isCreatePending ? "Creating…" : "New doc"}
        </Button>
      </header>

      {docs.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No documents yet. Create one to get started.
        </p>
      ) : (
        <ul className="grid gap-2" role="list">
          {docs.map((doc) => (
            <li key={doc._id}>
              <Link
                href={`/d/${doc._id}`}
                prefetch
                onMouseEnter={() => prefetchDoc(doc._id)}
                onFocus={() => prefetchDoc(doc._id)}
              >
                <Card className="transition-colors hover:bg-accent/50">
                  <CardContent className="px-4 py-3">
                    <p className="truncate text-sm font-medium">{doc.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(doc._creationTime).toLocaleString()}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
