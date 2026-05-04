import { preloadQuery } from "convex/nextjs"

import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"

import { DocPageClient } from "./doc-page-client"

export default async function DocPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const docId = id as Id<"documents">
  const [preloadedDoc, preloadedDocState, preloadedComments] =
    await Promise.all([
      preloadQuery(api.documents.get, { docId }),
      preloadQuery(api.documents.getDocState, { docId }),
      preloadQuery(api.comments.list, { docId }),
    ])

  return (
    <DocPageClient
      docId={docId}
      preloadedDoc={preloadedDoc}
      preloadedDocState={preloadedDocState}
      preloadedComments={preloadedComments}
    />
  )
}
