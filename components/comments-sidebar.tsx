"use client"

import { Editor } from "@tiptap/react"
import { useMutation, useQuery } from "convex/react"
import { Check } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { api } from "@/convex/_generated/api"
import { Id } from "@/convex/_generated/dataModel"
import { CommentAnchor } from "@/lib/comment-anchors"
import { cn } from "@/lib/utils"
import { LocalUser } from "@/lib/user"

type BlockedRange = {
  top: number
  height: number
}

type LayoutInput = {
  id: string
  targetTop: number
  height: number
}

type LayoutEntry = LayoutInput & {
  order: number
}

const COMMENT_GAP = 12
const ESTIMATED_THREAD_HEIGHT = 168

function placeBelow(items: readonly LayoutEntry[], topLimit: number) {
  const positions = new Map<string, number>()
  let cursor = Math.max(0, topLimit)

  for (const item of items) {
    const top = Math.max(item.targetTop, cursor)
    positions.set(item.id, top)
    cursor = top + item.height + COMMENT_GAP
  }

  return positions
}

function placeAbove(items: readonly LayoutEntry[], bottomLimit: number) {
  const positions = new Map<string, number>()
  const forward: number[] = []
  let cursor = 0

  for (const item of items) {
    const top = Math.max(item.targetTop, cursor)
    forward.push(top)
    cursor = top + item.height + COMMENT_GAP
  }

  let limit = bottomLimit
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const item = items[i]
    const top = Math.min(forward[i], limit - item.height)
    if (top < 0) return null
    positions.set(item.id, top)
    limit = top - COMMENT_GAP
  }

  return positions
}

function getLayoutCost(
  items: readonly LayoutEntry[],
  positions: Map<string, number>
) {
  return items.reduce((sum, item) => {
    const top = positions.get(item.id) ?? item.targetTop
    const distance = top - item.targetTop
    return sum + distance * distance
  }, 0)
}

function getLayoutHeight(
  items: readonly LayoutEntry[],
  positions: Map<string, number>,
  blockedRange: BlockedRange | null
) {
  const heights = new Map(items.map((item) => [item.id, item.height]))
  let bottom = blockedRange
    ? Math.max(0, blockedRange.top) + Math.max(0, blockedRange.height)
    : 0

  for (const [id, top] of positions) {
    bottom = Math.max(bottom, top + (heights.get(id) ?? 0))
  }

  return Math.ceil(bottom + (bottom > 0 ? COMMENT_GAP : 0))
}

function layoutThreadPositions(
  inputs: readonly LayoutInput[],
  blockedRange: BlockedRange | null
) {
  const items = inputs
    .map((item, order) => ({ ...item, order }))
    .sort((a, b) => a.targetTop - b.targetTop || a.order - b.order)

  if (!blockedRange) {
    const positions = placeBelow(items, 0)
    return {
      positions,
      height: getLayoutHeight(items, positions, null),
    }
  }

  const blockTop = Math.max(0, blockedRange.top)
  const blockBottom = blockTop + Math.max(0, blockedRange.height)
  let best: { positions: Map<string, number>; cost: number } | null = null

  for (let split = 0; split <= items.length; split += 1) {
    const above = placeAbove(items.slice(0, split), blockTop - COMMENT_GAP)
    if (!above) continue

    const below = placeBelow(items.slice(split), blockBottom + COMMENT_GAP)
    const positions = new Map([...above, ...below])
    const cost = getLayoutCost(items, positions)

    if (!best || cost < best.cost) {
      best = { positions, cost }
    }
  }

  const positions =
    best?.positions ?? placeBelow(items, blockBottom + COMMENT_GAP)

  return {
    positions,
    height: getLayoutHeight(items, positions, blockedRange),
  }
}

export function CommentsSidebar({
  docId,
  anchors,
  anchorTops,
  blockedRange,
  user,
  editor,
  activeThreadId,
  onSelectThread,
}: {
  docId: Id<"documents">
  anchors: Map<string, CommentAnchor>
  anchorTops: Map<string, number>
  blockedRange: BlockedRange | null
  user: LocalUser
  editor: Editor | null
  activeThreadId: string | null
  onSelectThread: (threadId: string | null) => void
}) {
  const comments = useQuery(api.comments.list, { docId })
  const addComment = useMutation(api.comments.add)
  const resolveThread = useMutation(api.comments.resolveThread)
  const [threadHeights, setThreadHeights] = useState<Record<string, number>>({})
  type Comment = NonNullable<typeof comments>[number]

  const grouped = useMemo(() => {
    const next = new Map<string, Comment[]>()
    for (const c of comments ?? []) {
      if (c.resolved) continue
      const arr = next.get(c.threadId) ?? []
      arr.push(c)
      next.set(c.threadId, arr)
    }
    for (const arr of next.values()) {
      arr.sort((a, b) => a._creationTime - b._creationTime)
    }
    return next
  }, [comments])

  const threads = useMemo(
    () =>
      Array.from(grouped.entries())
        .map(([threadId, thread]) => ({
          threadId,
          thread,
          anchorTop: anchorTops.get(threadId) ?? null,
          firstCreatedAt: thread[0]?._creationTime ?? 0,
        }))
        .sort((a, b) => {
          if (a.anchorTop !== null && b.anchorTop !== null) {
            return (
              a.anchorTop - b.anchorTop || a.firstCreatedAt - b.firstCreatedAt
            )
          }
          if (a.anchorTop !== null) return -1
          if (b.anchorTop !== null) return 1
          return b.firstCreatedAt - a.firstCreatedAt
        }),
    [anchorTops, grouped]
  )

  const layout = useMemo(() => {
    const firstOrphanTop = threads.reduce((top, thread) => {
      if (thread.anchorTop === null) return top
      const height = threadHeights[thread.threadId] ?? ESTIMATED_THREAD_HEIGHT
      return Math.max(top, thread.anchorTop + height + COMMENT_GAP)
    }, 0)

    const { inputs } = threads.reduce<{
      inputs: LayoutInput[]
      nextOrphanTop: number
    }>(
      (state, thread) => {
        const height = threadHeights[thread.threadId] ?? ESTIMATED_THREAD_HEIGHT
        const targetTop = thread.anchorTop ?? state.nextOrphanTop

        return {
          inputs: [...state.inputs, { id: thread.threadId, targetTop, height }],
          nextOrphanTop:
            thread.anchorTop === null
              ? state.nextOrphanTop + height + COMMENT_GAP
              : state.nextOrphanTop,
        }
      },
      { inputs: [], nextOrphanTop: firstOrphanTop }
    )

    return layoutThreadPositions(inputs, blockedRange)
  }, [blockedRange, threadHeights, threads])

  const onThreadHeightChange = useCallback(
    (threadId: string, height: number) => {
      setThreadHeights((prev) =>
        prev[threadId] === height ? prev : { ...prev, [threadId]: height }
      )
    },
    []
  )

  function scrollEditorTo(threadId: string) {
    if (!editor) return
    const el = editor.view.dom.querySelector(
      `[data-thread-id="${CSS.escape(threadId)}"]`
    )
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" })
  }

  return (
    <aside
      aria-label="Comments"
      className="relative"
      style={threads.length > 0 ? { minHeight: layout.height } : undefined}
    >
      {comments === undefined ? (
        <p className="text-xs text-muted-foreground">Loading…</p>
      ) : threads.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Select text and click Comment to add one.
        </p>
      ) : (
        threads.map(({ threadId, thread }) => {
          const anchor = anchors.get(threadId)
          const top = layout.positions.get(threadId) ?? 0

          return (
            <Thread
              key={threadId}
              threadId={threadId}
              comments={thread}
              quote={anchor?.text}
              orphaned={!anchor}
              top={top}
              active={activeThreadId === threadId}
              onHeightChange={onThreadHeightChange}
              onSelect={() => {
                onSelectThread(threadId)
                scrollEditorTo(threadId)
              }}
              onReply={(body) =>
                addComment({
                  docId,
                  threadId,
                  author: user.name,
                  body,
                })
              }
              onResolve={async () => {
                await resolveThread({ docId, threadId, resolved: true })
                if (editor) {
                  editor.chain().unsetComment(threadId).run()
                }
                if (activeThreadId === threadId) {
                  onSelectThread(null)
                }
              }}
            />
          )
        })
      )}
    </aside>
  )
}

function Thread({
  threadId,
  comments,
  quote,
  orphaned,
  top,
  active,
  onHeightChange,
  onSelect,
  onReply,
  onResolve,
}: {
  threadId: string
  comments: { _id: Id<"comments">; author: string; body: string }[]
  quote: string | undefined
  orphaned: boolean
  top: number
  active: boolean
  onHeightChange: (threadId: string, height: number) => void
  onSelect: () => void
  onReply: (body: string) => Promise<unknown>
  onResolve: () => Promise<unknown>
}) {
  const [reply, setReply] = useState("")
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => onHeightChange(threadId, Math.ceil(el.offsetHeight))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [onHeightChange, threadId])

  useEffect(() => {
    if (active && ref.current) {
      ref.current.scrollIntoView({ behavior: "smooth", block: "nearest" })
    }
  }, [active])

  async function submitReply() {
    if (!reply.trim()) return
    await onReply(reply.trim())
    setReply("")
  }

  return (
    <div
      ref={ref}
      className={cn(
        "absolute inset-x-0 cursor-pointer rounded-md border border-border bg-card p-3 text-sm transition-[top,box-shadow] duration-200 ease-out",
        active && "shadow-md ring-2 ring-yellow-500/70"
      )}
      onClick={onSelect}
      data-sidebar-thread-id={threadId}
      style={{ top }}
    >
      <div className="mb-1 flex items-start justify-between gap-2">
        {quote ? (
          <p className="line-clamp-2 flex-1 text-xs text-muted-foreground italic">
            “{quote}”
          </p>
        ) : (
          <p className="flex-1 text-xs text-muted-foreground/70 italic">
            {orphaned ? "(anchor removed)" : "—"}
          </p>
        )}
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground"
          onClick={(e) => {
            e.stopPropagation()
            onResolve()
          }}
          title="Resolve"
          aria-label="Resolve thread"
        >
          <Check className="size-3.5" />
        </button>
      </div>
      <ul className="space-y-2" role="list">
        {comments.map((c) => (
          <li key={c._id}>
            <p className="text-xs font-medium text-foreground/80">{c.author}</p>
            <p className="text-sm whitespace-pre-wrap text-foreground">
              {c.body}
            </p>
          </li>
        ))}
      </ul>
      <div className="mt-2" onClick={(e) => e.stopPropagation()}>
        <textarea
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          placeholder="Reply…"
          rows={2}
          className="w-full resize-none rounded-sm border border-transparent bg-background p-1.5 text-xs focus:outline-none"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              submitReply()
            }
          }}
        />
        <div className="mt-1 flex justify-end">
          <Button
            size="sm"
            variant="ghost"
            onClick={submitReply}
            disabled={!reply.trim()}
          >
            Reply
          </Button>
        </div>
      </div>
    </div>
  )
}
