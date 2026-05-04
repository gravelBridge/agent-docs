"use client"

import { useMutation, useQuery } from "convex/react"
import { Plus } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { api } from "@/convex/_generated/api"

export default function Page() {
  const docs = useQuery(api.documents.list)
  const create = useMutation(api.documents.create)
  const router = useRouter()

  async function onCreate() {
    const id = await create({})
    router.push(`/d/${id}`)
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <header className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-medium">AgentDocs</h1>
        <Button onClick={onCreate} className="h-9 gap-1.5 pr-3 pl-2.5 text-sm">
          <Plus className="size-4" />
          New doc
        </Button>
      </header>

      {docs === undefined ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : docs.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No documents yet. Create one to get started.
        </p>
      ) : (
        <ul className="grid gap-2">
          {docs.map((doc) => (
            <li key={doc._id}>
              <Link href={`/d/${doc._id}`}>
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
