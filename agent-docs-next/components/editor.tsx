"use client"

import CollaborationCaret from "@tiptap/extension-collaboration-caret"
import Collaboration from "@tiptap/extension-collaboration"
import { EditorContent, useEditor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import type { Preloaded } from "convex/react"
import { useMutation } from "convex/react"
import { MessageSquarePlus } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { Awareness } from "y-protocols/awareness"
import type * as Y from "yjs"

import { CommentsSidebar } from "@/components/comments-sidebar"
import { Button } from "@/components/ui/button"
import { api } from "@/convex/_generated/api"
import { Id } from "@/convex/_generated/dataModel"
import {
  type CommentAnchor,
  getCommentAnchors,
} from "@/lib/comment-anchors"
import { Comment } from "@/lib/extensions/comment"
import { DraftCommentHighlight } from "@/lib/extensions/draft-comment-highlight"
import { LocalUser } from "@/lib/user"

type Draft = { from: number; to: number }
const ESTIMATED_DRAFT_HEIGHT = 142

function areTopMapsEqual(a: Map<string, number>, b: Map<string, number>) {
  if (a.size !== b.size) return false
  for (const [key, value] of a) {
    if (b.get(key) !== value) return false
  }
  return true
}

function renderCollaborationCaret(
  user: Record<string, unknown>,
  clientId?: number
): HTMLElement {
  const name = typeof user.name === "string" ? user.name : "Collaborator"
  const color = typeof user.color === "string" ? user.color : "#2563eb"
  const cursor = document.createElement("span")

  cursor.classList.add("collaboration-carets__caret")
  cursor.style.borderColor = color
  cursor.setAttribute("aria-label", `${name} cursor`)
  if (typeof clientId === "number") {
    cursor.dataset.clientId = String(clientId)
  }

  const label = document.createElement("div")

  label.classList.add("collaboration-carets__label")
  label.style.backgroundColor = color
  label.setAttribute("aria-hidden", "true")
  label.textContent = name
  cursor.append(label)

  return cursor
}

export function Editor({
  docId,
  ydoc,
  awareness,
  user,
  preloadedComments,
}: {
  docId: Id<"documents">
  ydoc: Y.Doc
  awareness: Awareness
  user: LocalUser
  preloadedComments: Preloaded<typeof api.comments.list>
}) {
  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({ undoRedo: false }),
        Collaboration.configure({ document: ydoc }),
        CollaborationCaret.configure({
          provider: { awareness },
          user: { name: user.name, color: user.color },
          render: renderCollaborationCaret,
        }),
        DraftCommentHighlight,
        Comment,
      ],
      immediatelyRender: false,
      editorProps: {
        attributes: {
          class:
            "prose prose-zinc dark:prose-invert max-w-none focus:outline-none min-h-[60vh]",
        },
      },
    },
    [ydoc, awareness]
  )

  const addComment = useMutation(api.comments.add)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [draftBody, setDraftBody] = useState("")
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null)
  const [anchors, setAnchors] = useState<Map<string, CommentAnchor>>(new Map())
  const [anchorTops, setAnchorTops] = useState<Map<string, number>>(new Map())
  const [anchorsReady, setAnchorsReady] = useState(false)

  const railRef = useRef<HTMLDivElement>(null)
  const draftRef = useRef<HTMLDivElement>(null)
  const [floaterTop, setFloaterTop] = useState<number | null>(null)
  const [draftHeight, setDraftHeight] = useState(0)

  useEffect(() => {
    if (!draft) return
    const el = draftRef.current
    if (!el) return
    setDraftHeight(el.offsetHeight)
    const ro = new ResizeObserver(() => {
      setDraftHeight(el.offsetHeight)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [draft])

  const draftBlock =
    draft && floaterTop !== null
      ? { top: floaterTop, height: draftHeight || ESTIMATED_DRAFT_HEIGHT }
      : null

  useEffect(() => {
    if (!editor) return
    let frame: number | null = null

    const scheduleUpdate = () => {
      if (frame !== null) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        frame = null
        const nextAnchors = getCommentAnchors(editor)
        const rail = railRef.current
        const nextAnchorTops = new Map<string, number>()

        if (rail) {
          const rect = rail.getBoundingClientRect()
          for (const anchor of nextAnchors.values()) {
            try {
              const coords = editor.view.coordsAtPos(anchor.from)
              nextAnchorTops.set(
                anchor.threadId,
                Math.round(coords.top - rect.top)
              )
            } catch {
              // Positions can be temporarily unavailable while ProseMirror remounts.
            }
          }
        }

        setAnchors(nextAnchors)
        setAnchorTops((prev) =>
          areTopMapsEqual(prev, nextAnchorTops) ? prev : nextAnchorTops
        )
        setAnchorsReady(true)
      })
    }

    scheduleUpdate()
    editor.on("transaction", scheduleUpdate)
    editor.on("update", scheduleUpdate)
    editor.on("selectionUpdate", scheduleUpdate)
    ydoc.on("update", scheduleUpdate)
    window.addEventListener("resize", scheduleUpdate)
    window.addEventListener("scroll", scheduleUpdate, true)
    return () => {
      if (frame !== null) cancelAnimationFrame(frame)
      editor.off("transaction", scheduleUpdate)
      editor.off("update", scheduleUpdate)
      editor.off("selectionUpdate", scheduleUpdate)
      ydoc.off("update", scheduleUpdate)
      window.removeEventListener("resize", scheduleUpdate)
      window.removeEventListener("scroll", scheduleUpdate, true)
    }
  }, [editor, ydoc])

  useEffect(() => {
    if (!editor) return
    const dom = editor.view.dom
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      const span = target?.closest<HTMLElement>("[data-thread-id]")
      if (span) {
        const id = span.getAttribute("data-thread-id")
        if (id) setActiveThreadId(id)
      } else {
        setActiveThreadId(null)
      }
    }
    dom.addEventListener("click", handler)
    return () => dom.removeEventListener("click", handler)
  }, [editor])

  useEffect(() => {
    if (!editor) return
    const apply = () => {
      const root = editor.view.dom
      root
        .querySelectorAll("[data-thread-id].is-active-comment")
        .forEach((el) => el.classList.remove("is-active-comment"))
      if (activeThreadId) {
        root
          .querySelectorAll(`[data-thread-id="${CSS.escape(activeThreadId)}"]`)
          .forEach((el) => el.classList.add("is-active-comment"))
      }
    }
    apply()
    editor.on("update", apply)
    editor.on("selectionUpdate", apply)
    return () => {
      editor.off("update", apply)
      editor.off("selectionUpdate", apply)
    }
  }, [editor, activeThreadId])

  useEffect(() => {
    if (!editor) return
    const update = () => {
      const rail = railRef.current
      if (!rail) return
      let pos: number | null = null
      if (draft) {
        pos = draft.from
      } else {
        const { from, to } = editor.state.selection
        if (from !== to) pos = from
      }
      if (pos === null) {
        setFloaterTop(null)
        return
      }
      try {
        const coords = editor.view.coordsAtPos(pos)
        const rect = rail.getBoundingClientRect()
        setFloaterTop(coords.top - rect.top)
      } catch {
        setFloaterTop(null)
      }
    }
    update()
    editor.on("selectionUpdate", update)
    editor.on("update", update)
    window.addEventListener("resize", update)
    window.addEventListener("scroll", update, true)
    return () => {
      editor.off("selectionUpdate", update)
      editor.off("update", update)
      window.removeEventListener("resize", update)
      window.removeEventListener("scroll", update, true)
    }
  }, [editor, draft])

  function startComment() {
    if (!editor) return
    const { from, to } = editor.state.selection
    if (from === to) return
    editor.commands.setDraftCommentHighlight({ from, to })
    setDraftHeight(0)
    setDraft({ from, to })
    setDraftBody("")
  }

  async function submitComment() {
    if (!editor || !draft || !draftBody.trim()) return
    const threadId = crypto.randomUUID()
    editor
      .chain()
      .setTextSelection({ from: draft.from, to: draft.to })
      .setComment(threadId)
      .setTextSelection({ from: draft.to, to: draft.to })
      .clearDraftCommentHighlight()
      .run()
    await addComment({
      docId,
      threadId,
      author: user.name,
      body: draftBody.trim(),
    })
    setDraft(null)
    setDraftBody("")
    setDraftHeight(0)
  }

  function cancelDraft() {
    editor?.commands.clearDraftCommentHighlight()
    setDraft(null)
    setDraftBody("")
    setDraftHeight(0)
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="min-w-0">
        <EditorContent editor={editor} />
      </div>

      <div ref={railRef} className="relative">
        {floaterTop !== null && !draft && (
          <button
            type="button"
            onClick={startComment}
            onMouseDown={(e) => e.preventDefault()}
            title="Comment"
            aria-label="Comment"
            className="absolute left-0 z-10 flex size-8 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:text-foreground"
            style={{ top: floaterTop }}
          >
            <MessageSquarePlus className="size-4" />
          </button>
        )}

        {floaterTop !== null && draft && (
          <div
            ref={draftRef}
            className="absolute right-0 left-10 z-10 rounded-md border border-border bg-card p-2 shadow-md"
            style={{ top: floaterTop }}
          >
            <textarea
              autoFocus
              value={draftBody}
              onChange={(e) => setDraftBody(e.target.value)}
              placeholder="Add a comment…"
              rows={3}
              className="w-full resize-none rounded-sm border border-transparent bg-background p-1.5 text-sm text-foreground focus:outline-none"
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault()
                  submitComment()
                }
                if (e.key === "Escape") {
                  e.preventDefault()
                  cancelDraft()
                }
              }}
            />
            <div className="mt-1 flex justify-end gap-1">
              <Button size="sm" variant="ghost" onClick={cancelDraft}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={submitComment}
                disabled={!draftBody.trim()}
              >
                Comment
              </Button>
            </div>
          </div>
        )}

        <div className="pl-10">
          <CommentsSidebar
            docId={docId}
            preloadedComments={preloadedComments}
            anchors={anchors}
            anchorTops={anchorTops}
            anchorsReady={anchorsReady}
            blockedRange={draftBlock}
            user={user}
            editor={editor}
            activeThreadId={activeThreadId}
            onSelectThread={setActiveThreadId}
          />
        </div>
      </div>
    </div>
  )
}
