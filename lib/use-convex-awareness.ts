"use client";

import { useMutation, useQuery } from "convex/react";
import { useEffect, useMemo, useRef } from "react";
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from "y-protocols/awareness";
import * as Y from "yjs";

import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { LocalUser } from "@/lib/user";

const REMOTE_AWARENESS_ORIGIN = Symbol("convex-remote-awareness");
const SEND_THROTTLE_MS = 200;

export function useConvexAwareness(
  docId: Id<"documents">,
  ydoc: Y.Doc,
  user: LocalUser,
) {
  const awareness = useMemo(() => new Awareness(ydoc), [ydoc]);
  const presence = useQuery(api.presence.list, { docId });
  const setPresence = useMutation(api.presence.set);
  const clearPresence = useMutation(api.presence.clear);
  const appliedClock = useRef(new Map<number, number>());

  useEffect(() => {
    awareness.setLocalStateField("user", { name: user.name, color: user.color });
  }, [awareness, user.name, user.color]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastSent = 0;

    const send = () => {
      const encoded = encodeAwarenessUpdate(awareness, [awareness.clientID]);
      setPresence({
        docId,
        clientId: awareness.clientID,
        name: user.name,
        color: user.color,
        state: new Uint8Array(encoded).buffer,
      });
      lastSent = Date.now();
    };

    const onUpdate = (_changes: unknown, origin: unknown) => {
      if (origin === REMOTE_AWARENESS_ORIGIN) return;
      if (timer) return;
      const elapsed = Date.now() - lastSent;
      const wait = Math.max(0, SEND_THROTTLE_MS - elapsed);
      timer = setTimeout(() => {
        timer = null;
        send();
      }, wait);
    };

    awareness.on("update", onUpdate);
    send();

    return () => {
      awareness.off("update", onUpdate);
      if (timer) clearTimeout(timer);
    };
  }, [awareness, docId, setPresence, user.name, user.color]);

  useEffect(() => {
    if (!presence) return;
    for (const p of presence) {
      if (p.clientId === awareness.clientID) continue;
      const last = appliedClock.current.get(p.clientId);
      if (last !== undefined && last >= p.updatedAt) continue;
      applyAwarenessUpdate(
        awareness,
        new Uint8Array(p.state),
        REMOTE_AWARENESS_ORIGIN,
      );
      appliedClock.current.set(p.clientId, p.updatedAt);
    }

    const presentIds = new Set(presence.map((p) => p.clientId));
    const stale = Array.from(awareness.getStates().keys()).filter(
      (id) => id !== awareness.clientID && !presentIds.has(id),
    );
    if (stale.length > 0) {
      removeAwarenessStates(awareness, stale, REMOTE_AWARENESS_ORIGIN);
      for (const id of stale) appliedClock.current.delete(id);
    }
  }, [presence, awareness]);

  useEffect(() => {
    const clientId = awareness.clientID;
    return () => {
      clearPresence({ docId, clientId });
    };
  }, [awareness, docId, clearPresence]);

  return awareness;
}
