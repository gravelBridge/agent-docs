"use client";

import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import Collaboration from "@tiptap/extension-collaboration";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useMutation } from "convex/react";
import { MessageSquarePlus } from "lucide-react";
import { useState } from "react";
import type { Awareness } from "y-protocols/awareness";
import type * as Y from "yjs";

import { CommentsSidebar } from "@/components/comments-sidebar";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { getCommentAnchors } from "@/lib/comment-anchors";
import { Comment } from "@/lib/extensions/comment";
import { LocalUser } from "@/lib/user";

type Draft = { from: number; to: number; quote: string };

export function Editor({
  docId,
  ydoc,
  awareness,
  user,
}: {
  docId: Id<"documents">;
  ydoc: Y.Doc;
  awareness: Awareness;
  user: LocalUser;
}) {
  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({ undoRedo: false }),
        Collaboration.configure({ document: ydoc }),
        CollaborationCaret.configure({
          provider: { awareness },
          user: { name: user.name, color: user.color },
        }),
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
    [ydoc, awareness],
  );

  const selectionEmpty = useEditorState({
    editor,
    selector: ({ editor }) => {
      if (!editor) return true;
      const { from, to } = editor.state.selection;
      return from === to;
    },
  });

  const anchors = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor ? getCommentAnchors(editor) : new Map<string, never>(),
  }) as ReturnType<typeof getCommentAnchors>;

  const addComment = useMutation(api.comments.add);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftBody, setDraftBody] = useState("");

  function startComment() {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (from === to) return;
    const quote = editor.state.doc.textBetween(from, to, " ");
    setDraft({ from, to, quote });
    setDraftBody("");
  }

  async function submitComment() {
    if (!editor || !draft || !draftBody.trim()) return;
    const threadId = crypto.randomUUID();
    editor
      .chain()
      .setTextSelection({ from: draft.from, to: draft.to })
      .setComment(threadId)
      .run();
    await addComment({
      docId,
      threadId,
      author: user.name,
      body: draftBody.trim(),
    });
    setDraft(null);
    setDraftBody("");
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="min-w-0">
        <div className="mb-3 flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={startComment}
            disabled={selectionEmpty || !!draft}
          >
            <MessageSquarePlus className="size-4" />
            Comment
          </Button>
        </div>

        {draft && (
          <div className="border-border bg-card mb-4 rounded-md border p-3">
            <p className="text-muted-foreground mb-2 truncate text-xs italic">
              “{draft.quote}”
            </p>
            <textarea
              autoFocus
              value={draftBody}
              onChange={(e) => setDraftBody(e.target.value)}
              placeholder="Add a comment…"
              className="bg-background text-foreground w-full resize-none rounded-sm border border-transparent p-2 text-sm focus:outline-none"
              rows={3}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  submitComment();
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setDraft(null);
                  setDraftBody("");
                }
              }}
            />
            <div className="mt-2 flex justify-end gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDraft(null);
                  setDraftBody("");
                }}
              >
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

        <EditorContent editor={editor} />
      </div>

      <CommentsSidebar
        docId={docId}
        anchors={anchors}
        user={user}
        editor={editor}
      />
    </div>
  );
}
