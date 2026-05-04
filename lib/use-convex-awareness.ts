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
import { useSessionId } from "@/lib/use-session-id";
import { LocalUser } from "@/lib/user";

const REMOTE_AWARENESS_ORIGIN = Symbol("convex-remote-awareness");
const SEND_THROTTLE_MS = 50;
const HEARTBEAT_MS = 5_000;

export function useConvexAwareness(
  docId: Id<"documents">,
  ydoc: Y.Doc,
  user: LocalUser,
) {
  const awareness = useMemo(() => new Awareness(ydoc), [ydoc]);
  const sessionId = useSessionId();
  const presence = useQuery(api.presence.list, { docId });
  const setPresence = useMutation(api.presence.set);
  const touchPresence = useMutation(api.presence.touch);
  const clearPresence = useMutation(api.presence.clear);
  const appliedClock = useRef(new Map<string, number>());

  useEffect(() => {
    awareness.setLocalStateField("user", { name: user.name, color: user.color });
  }, [awareness, user.name, user.color]);

  useEffect(() => {
    if (!sessionId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastSent = 0;

    const send = () => {
      const encoded = encodeAwarenessUpdate(awareness, [awareness.clientID]);
      setPresence({
        docId,
        sessionId,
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

    const heartbeat = setInterval(() => {
      touchPresence({ docId, sessionId });
    }, HEARTBEAT_MS);

    return () => {
      awareness.off("update", onUpdate);
      if (timer) clearTimeout(timer);
      clearInterval(heartbeat);
    };
  }, [
    awareness,
    docId,
    sessionId,
    setPresence,
    touchPresence,
    user.name,
    user.color,
  ]);

  useEffect(() => {
    if (!presence || !sessionId) return;
    for (const p of presence) {
      if (p.sessionId === sessionId) continue;
      const last = appliedClock.current.get(p.sessionId);
      if (last !== undefined && last >= p.updatedAt) continue;
      applyAwarenessUpdate(
        awareness,
        new Uint8Array(p.state),
        REMOTE_AWARENESS_ORIGIN,
      );
      appliedClock.current.set(p.sessionId, p.updatedAt);
    }

    const presentClientIds = new Set(
      presence
        .filter((p) => p.sessionId !== sessionId)
        .map((p) => p.clientId),
    );
    const stale = Array.from(awareness.getStates().keys()).filter(
      (id) => id !== awareness.clientID && !presentClientIds.has(id),
    );
    if (stale.length > 0) {
      removeAwarenessStates(awareness, stale, REMOTE_AWARENESS_ORIGIN);
    }
    const presentSessionIds = new Set(
      presence.filter((p) => p.sessionId !== sessionId).map((p) => p.sessionId),
    );
    for (const key of appliedClock.current.keys()) {
      if (!presentSessionIds.has(key)) appliedClock.current.delete(key);
    }
  }, [presence, awareness, sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    return () => {
      clearPresence({ docId, sessionId });
    };
  }, [docId, sessionId, clearPresence]);

  return awareness;
}
