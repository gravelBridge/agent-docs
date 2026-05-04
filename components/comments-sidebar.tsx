"use client";

import { Editor } from "@tiptap/react";
import { useMutation, useQuery } from "convex/react";
import { Check, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { CommentAnchor } from "@/lib/comment-anchors";
import { LocalUser } from "@/lib/user";

export function CommentsSidebar({
  docId,
  anchors,
  user,
  editor,
}: {
  docId: Id<"documents">;
  anchors: Map<string, CommentAnchor>;
  user: LocalUser;
  editor: Editor | null;
}) {
  const comments = useQuery(api.comments.list, { docId });
  const addComment = useMutation(api.comments.add);
  const resolveThread = useMutation(api.comments.resolveThread);

  const grouped = new Map<string, typeof comments>();
  for (const c of comments ?? []) {
    const arr = grouped.get(c.threadId) ?? [];
    arr.push(c);
    grouped.set(c.threadId, arr);
  }
  for (const arr of grouped.values()) {
    arr?.sort((a, b) => a._creationTime - b._creationTime);
  }

  const threadIds = Array.from(grouped.keys()).sort((a, b) => {
    const aFirst = grouped.get(a)?.[0]?._creationTime ?? 0;
    const bFirst = grouped.get(b)?.[0]?._creationTime ?? 0;
    return bFirst - aFirst;
  });

  function scrollTo(threadId: string) {
    const el = document.querySelector(`[data-thread-id="${threadId}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <aside className="space-y-3">
      <h2 className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
        Comments
      </h2>
      {comments === undefined ? (
        <p className="text-muted-foreground text-xs">Loading…</p>
      ) : threadIds.length === 0 ? (
        <p className="text-muted-foreground text-xs">
          Select text and click Comment to add one.
        </p>
      ) : (
        threadIds.map((threadId) => {
          const thread = grouped.get(threadId) ?? [];
          if (thread.length === 0) return null;
          const root = thread[0]!;
          const anchor = anchors.get(threadId);
          return (
            <Thread
              key={threadId}
              docId={docId}
              threadId={threadId}
              comments={thread}
              resolved={root.resolved}
              quote={anchor?.text}
              orphaned={!anchor}
              onScrollTo={() => scrollTo(threadId)}
              onReply={(body) =>
                addComment({
                  docId,
                  threadId,
                  author: user.name,
                  body,
                })
              }
              onResolve={async (resolved) => {
                await resolveThread({ docId, threadId, resolved });
                if (resolved && editor) {
                  editor.chain().unsetComment(threadId).run();
                }
              }}
            />
          );
        })
      )}
    </aside>
  );
}

function Thread({
  threadId,
  comments,
  quote,
  orphaned,
  resolved,
  onScrollTo,
  onReply,
  onResolve,
}: {
  docId: Id<"documents">;
  threadId: string;
  comments: { _id: Id<"comments">; author: string; body: string }[];
  quote: string | undefined;
  orphaned: boolean;
  resolved: boolean;
  onScrollTo: () => void;
  onReply: (body: string) => Promise<unknown>;
  onResolve: (resolved: boolean) => Promise<unknown>;
}) {
  const [reply, setReply] = useState("");

  async function submitReply() {
    if (!reply.trim()) return;
    await onReply(reply.trim());
    setReply("");
  }

  return (
    <div
      className="border-border bg-card cursor-pointer rounded-md border p-3 text-sm"
      onClick={onScrollTo}
      data-thread-id={threadId}
    >
      <div className="mb-1 flex items-start justify-between gap-2">
        {quote ? (
          <p className="text-muted-foreground line-clamp-2 flex-1 text-xs italic">
            “{quote}”
          </p>
        ) : (
          <p className="text-muted-foreground/70 flex-1 text-xs italic">
            {orphaned ? "(anchor removed)" : "—"}
          </p>
        )}
        <button
          className="text-muted-foreground hover:text-foreground"
          onClick={(e) => {
            e.stopPropagation();
            onResolve(!resolved);
          }}
          title={resolved ? "Reopen" : "Resolve"}
        >
          {resolved ? (
            <X className="size-3.5" />
          ) : (
            <Check className="size-3.5" />
          )}
        </button>
      </div>
      <ul className="space-y-2">
        {comments.map((c) => (
          <li key={c._id}>
            <p className="text-foreground/80 text-xs font-medium">{c.author}</p>
            <p className="text-foreground text-sm whitespace-pre-wrap">
              {c.body}
            </p>
          </li>
        ))}
      </ul>
      {!resolved && (
        <div className="mt-2" onClick={(e) => e.stopPropagation()}>
          <textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="Reply…"
            rows={2}
            className="bg-background w-full resize-none rounded-sm border border-transparent p-1.5 text-xs focus:outline-none"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                submitReply();
              }
            }}
          />
          <div className="mt-1 flex justify-end">
            <Button size="sm" variant="ghost" onClick={submitReply} disabled={!reply.trim()}>
              Reply
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
