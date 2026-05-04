"use client"

import type { Preloaded } from "convex/react"
import { useMutation, usePreloadedQuery } from "convex/react"
import { ChevronLeft } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo } from "react"
import * as Y from "yjs"

import { Editor } from "@/components/editor"
import {
  DocumentContentSkeleton,
  EditorSkeleton,
} from "@/components/loading-skeletons"
import { PresenceAvatars } from "@/components/presence-avatars"
import { Input } from "@/components/ui/input"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { useConvexAwareness } from "@/lib/use-convex-awareness"
import { useConvexYjsSync } from "@/lib/use-convex-yjs-sync"
import { LocalUser, useLocalUser } from "@/lib/user"

export function DocPageClient({
  docId,
  preloadedDoc,
  preloadedDocState,
  preloadedComments,
}: {
  docId: Id<"documents">
  preloadedDoc: Preloaded<typeof api.documents.get>
  preloadedDocState: Preloaded<typeof api.documents.getDocState>
  preloadedComments: Preloaded<typeof api.comments.list>
}) {
  const doc = usePreloadedQuery(preloadedDoc)
  const rename = useMutation(api.documents.rename)
  const user = useLocalUser()
  const router = useRouter()

  const prefetchHome = useCallback(() => {
    router.prefetch("/")
  }, [router])

  useEffect(() => {
    prefetchHome()
  }, [prefetchHome])

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <Link
        href="/"
        prefetch
        onMouseEnter={prefetchHome}
        onFocus={prefetchHome}
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" />
        All documents
      </Link>

      {doc === null ? (
        <p className="text-sm text-muted-foreground">Document not found.</p>
      ) : !user ? (
        <DocumentContentSkeleton />
      ) : (
        <DocBody
          docId={docId}
          title={doc.title}
          user={user}
          preloadedDocState={preloadedDocState}
          preloadedComments={preloadedComments}
          onRename={(title) => rename({ docId, title })}
        />
      )}
    </div>
  )
}

function DocBody({
  docId,
  title,
  user,
  preloadedDocState,
  preloadedComments,
  onRename,
}: {
  docId: Id<"documents">
  title: string
  user: LocalUser
  preloadedDocState: Preloaded<typeof api.documents.getDocState>
  preloadedComments: Preloaded<typeof api.comments.list>
  onRename: (title: string) => void
}) {
  const ydoc = useMemo(() => new Y.Doc({ guid: docId }), [docId])
  const { loaded } = useConvexYjsSync(docId, ydoc, preloadedDocState)
  const awareness = useConvexAwareness(docId, ydoc, user)

  return (
    <>
      <div className="mb-6 flex items-center gap-4">
        <Input
          defaultValue={title}
          onBlur={(e) => {
            const next = e.currentTarget.value.trim() || "Untitled"
            if (next !== title) onRename(next)
          }}
          className="min-w-0 flex-1 border-none px-0 text-2xl font-medium shadow-none focus-visible:ring-0 md:text-2xl"
        />
        <PresenceAvatars awareness={awareness} />
      </div>

      {loaded ? (
        <Editor
          docId={docId}
          ydoc={ydoc}
          awareness={awareness}
          user={user}
          preloadedComments={preloadedComments}
        />
      ) : (
        <EditorSkeleton />
      )}
    </>
  )
}
