"use client";

import { useMutation, useQuery } from "convex/react";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { use, useMemo } from "react";
import * as Y from "yjs";

import { Editor } from "@/components/editor";
import { PresenceAvatars } from "@/components/presence-avatars";
import { Input } from "@/components/ui/input";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useConvexAwareness } from "@/lib/use-convex-awareness";
import { useConvexYjsSync } from "@/lib/use-convex-yjs-sync";
import { LocalUser, useLocalUser } from "@/lib/user";

export default function DocPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const docId = id as Id<"documents">;
  const doc = useQuery(api.documents.get, { docId });
  const rename = useMutation(api.documents.rename);
  const user = useLocalUser();

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <Link
        href="/"
        className="text-muted-foreground hover:text-foreground mb-6 inline-flex items-center gap-1 text-sm"
      >
        <ChevronLeft className="size-4" />
        All documents
      </Link>

      {doc === undefined || !user ? (
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : doc === null ? (
        <p className="text-muted-foreground text-sm">Document not found.</p>
      ) : (
        <DocBody
          docId={docId}
          title={doc.title}
          user={user}
          onRename={(title) => rename({ docId, title })}
        />
      )}
    </div>
  );
}

function DocBody({
  docId,
  title,
  user,
  onRename,
}: {
  docId: Id<"documents">;
  title: string;
  user: LocalUser;
  onRename: (title: string) => void;
}) {
  const ydoc = useMemo(() => new Y.Doc({ guid: docId }), [docId]);
  const { loaded } = useConvexYjsSync(docId, ydoc);
  const awareness = useConvexAwareness(docId, ydoc, user);

  return (
    <>
      <div className="mb-6 flex items-center gap-4">
        <Input
          defaultValue={title}
          onBlur={(e) => {
            const next = e.currentTarget.value.trim() || "Untitled";
            if (next !== title) onRename(next);
          }}
          className="min-w-0 flex-1 border-none px-0 text-2xl font-medium shadow-none focus-visible:ring-0 md:text-2xl"
        />
        <PresenceAvatars awareness={awareness} />
      </div>

      {loaded ? (
        <Editor docId={docId} ydoc={ydoc} awareness={awareness} user={user} />
      ) : (
        <p className="text-muted-foreground text-sm">Loading document…</p>
      )}
    </>
  );
}
