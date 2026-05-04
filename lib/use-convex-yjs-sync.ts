"use client";

import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef } from "react";
import * as Y from "yjs";

import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

const REMOTE_ORIGIN = Symbol("convex-remote");

export function useConvexYjsSync(docId: Id<"documents">, ydoc: Y.Doc) {
  const data = useQuery(api.documents.getDocState, { docId });
  const pushUpdate = useMutation(api.documents.pushUpdate);
  const appliedIds = useRef(new Set<string>());
  const appliedSnapshotSize = useRef<number | null>(null);

  useEffect(() => {
    if (!data) return;

    if (data.snapshot && data.snapshot.byteLength !== appliedSnapshotSize.current) {
      Y.applyUpdate(ydoc, new Uint8Array(data.snapshot), REMOTE_ORIGIN);
      appliedSnapshotSize.current = data.snapshot.byteLength;
    }

    for (const u of data.updates) {
      if (appliedIds.current.has(u._id)) continue;
      Y.applyUpdate(ydoc, new Uint8Array(u.update), REMOTE_ORIGIN);
      appliedIds.current.add(u._id);
    }
  }, [data, ydoc]);

  useEffect(() => {
    const handler = (update: Uint8Array, origin: unknown) => {
      if (origin === REMOTE_ORIGIN) return;
      pushUpdate({ docId, update: new Uint8Array(update).buffer });
    };
    ydoc.on("update", handler);
    return () => {
      ydoc.off("update", handler);
    };
  }, [ydoc, pushUpdate, docId]);

  return { loaded: data !== undefined };
}
