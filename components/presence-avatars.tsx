"use client";

import type { CSSProperties } from "react";
import { useEffect, useState } from "react";
import type { Awareness } from "y-protocols/awareness";

import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "@/components/ui/avatar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const MAX_VISIBLE = 4;

type User = {
  clientId: number;
  name: string;
  color: string;
  isLocal: boolean;
};

function readUsers(awareness: Awareness): User[] {
  const list: User[] = [];
  awareness.getStates().forEach((state, clientId) => {
    const u = (state as { user?: { name?: unknown; color?: unknown } })?.user;
    if (!u || typeof u.name !== "string" || typeof u.color !== "string") return;
    list.push({
      clientId,
      name: u.name,
      color: u.color,
      isLocal: clientId === awareness.clientID,
    });
  });
  list.sort((a, b) => {
    if (a.isLocal !== b.isLocal) return a.isLocal ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return list;
}

export function PresenceAvatars({
  awareness,
}: {
  awareness: Awareness | null;
}) {
  const [users, setUsers] = useState<User[]>([]);

  useEffect(() => {
    if (!awareness) return;
    const update = () => setUsers(readUsers(awareness));
    update();
    awareness.on("update", update);
    return () => awareness.off("update", update);
  }, [awareness]);

  if (users.length === 0) return null;

  const visible = users.slice(0, MAX_VISIBLE);
  const overflow = users.length - visible.length;

  return (
    <AvatarGroup>
      {visible.map((u) => (
        <Tooltip key={u.clientId}>
          <TooltipTrigger asChild>
            <Avatar
              className="bg-(--user-color)"
              style={{ "--user-color": u.color } as CSSProperties}
            >
              <AvatarFallback className="bg-transparent text-sm font-medium text-white">
                {u.name.slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          </TooltipTrigger>
          <TooltipContent>
            {u.name}
            {u.isLocal ? " (you)" : ""}
          </TooltipContent>
        </Tooltip>
      ))}
      {overflow > 0 && <AvatarGroupCount>+{overflow}</AvatarGroupCount>}
    </AvatarGroup>
  );
}
