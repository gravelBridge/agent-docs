import { v } from "convex/values";

import { mutation, query } from "./_generated/server";

const STALE_AFTER_MS = 30_000;

export const list = query({
  args: { docId: v.id("documents") },
  handler: async (ctx, { docId }) => {
    const cutoff = Date.now() - STALE_AFTER_MS;
    const rows = await ctx.db
      .query("presence")
      .withIndex("by_doc", (q) => q.eq("docId", docId))
      .collect();
    return rows.filter((r) => r.updatedAt > cutoff);
  },
});

export const set = mutation({
  args: {
    docId: v.id("documents"),
    clientId: v.float64(),
    name: v.string(),
    color: v.string(),
    state: v.bytes(),
  },
  handler: async (ctx, { docId, clientId, name, color, state }) => {
    const existing = await ctx.db
      .query("presence")
      .withIndex("by_doc_client", (q) =>
        q.eq("docId", docId).eq("clientId", clientId),
      )
      .unique();

    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        name,
        color,
        state,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("presence", {
        docId,
        clientId,
        name,
        color,
        state,
        updatedAt: now,
      });
    }
  },
});

export const clear = mutation({
  args: { docId: v.id("documents"), clientId: v.float64() },
  handler: async (ctx, { docId, clientId }) => {
    const existing = await ctx.db
      .query("presence")
      .withIndex("by_doc_client", (q) =>
        q.eq("docId", docId).eq("clientId", clientId),
      )
      .unique();
    if (existing) await ctx.db.delete(existing._id);
  },
});
