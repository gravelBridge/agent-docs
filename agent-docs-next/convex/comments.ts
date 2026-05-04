import { v } from "convex/values";

import { mutation, query } from "./_generated/server";

export const list = query({
  args: { docId: v.id("documents") },
  handler: async (ctx, { docId }) => {
    return await ctx.db
      .query("comments")
      .withIndex("by_doc", (q) => q.eq("docId", docId))
      .collect();
  },
});

export const add = mutation({
  args: {
    docId: v.id("documents"),
    threadId: v.string(),
    author: v.string(),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("comments", { ...args, resolved: false });
  },
});

export const resolveThread = mutation({
  args: {
    docId: v.id("documents"),
    threadId: v.string(),
    resolved: v.boolean(),
  },
  handler: async (ctx, { docId, threadId, resolved }) => {
    const rows = await ctx.db
      .query("comments")
      .withIndex("by_doc_and_thread", (q) =>
        q.eq("docId", docId).eq("threadId", threadId),
      )
      .collect();
    await Promise.all(rows.map((r) => ctx.db.patch(r._id, { resolved })));
  },
});

export const edit = mutation({
  args: { commentId: v.id("comments"), body: v.string() },
  handler: async (ctx, { commentId, body }) => {
    await ctx.db.patch(commentId, { body });
  },
});

export const remove = mutation({
  args: { commentId: v.id("comments") },
  handler: async (ctx, { commentId }) => {
    await ctx.db.delete(commentId);
  },
});
