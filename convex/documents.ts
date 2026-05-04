import { v } from "convex/values";
import * as Y from "yjs";

import { internal } from "./_generated/api";
import {
  internalMutation,
  mutation,
  query,
} from "./_generated/server";

const COMPACT_THRESHOLD = 50;

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("documents").order("desc").collect();
  },
});

export const get = query({
  args: { docId: v.id("documents") },
  handler: async (ctx, { docId }) => {
    return await ctx.db.get(docId);
  },
});

export const create = mutation({
  args: { title: v.optional(v.string()) },
  handler: async (ctx, { title }) => {
    return await ctx.db.insert("documents", {
      title: title ?? "Untitled",
    });
  },
});

export const rename = mutation({
  args: { docId: v.id("documents"), title: v.string() },
  handler: async (ctx, { docId, title }) => {
    await ctx.db.patch(docId, { title });
  },
});

export const remove = mutation({
  args: { docId: v.id("documents") },
  handler: async (ctx, { docId }) => {
    const updates = await ctx.db
      .query("yjsUpdates")
      .withIndex("by_doc", (q) => q.eq("docId", docId))
      .collect();
    await Promise.all(updates.map((u) => ctx.db.delete(u._id)));

    const presence = await ctx.db
      .query("presence")
      .withIndex("by_doc", (q) => q.eq("docId", docId))
      .collect();
    await Promise.all(presence.map((p) => ctx.db.delete(p._id)));

    const comments = await ctx.db
      .query("comments")
      .withIndex("by_doc", (q) => q.eq("docId", docId))
      .collect();
    await Promise.all(comments.map((c) => ctx.db.delete(c._id)));

    await ctx.db.delete(docId);
  },
});

export const getDocState = query({
  args: { docId: v.id("documents") },
  handler: async (ctx, { docId }) => {
    const doc = await ctx.db.get(docId);
    if (!doc) return null;
    const updates = await ctx.db
      .query("yjsUpdates")
      .withIndex("by_doc", (q) => q.eq("docId", docId))
      .collect();
    return {
      snapshot: doc.snapshot ?? null,
      updates: updates.map((u) => ({ _id: u._id, update: u.update })),
    };
  },
});

export const pushUpdate = mutation({
  args: { docId: v.id("documents"), update: v.bytes() },
  handler: async (ctx, { docId, update }) => {
    await ctx.db.insert("yjsUpdates", { docId, update });

    const sample = await ctx.db
      .query("yjsUpdates")
      .withIndex("by_doc", (q) => q.eq("docId", docId))
      .take(COMPACT_THRESHOLD + 1);
    if (sample.length > COMPACT_THRESHOLD) {
      await ctx.scheduler.runAfter(0, internal.documents.compact, { docId });
    }
  },
});

export const compact = internalMutation({
  args: { docId: v.id("documents") },
  handler: async (ctx, { docId }) => {
    const doc = await ctx.db.get(docId);
    if (!doc) return;

    const updates = await ctx.db
      .query("yjsUpdates")
      .withIndex("by_doc", (q) => q.eq("docId", docId))
      .collect();
    if (updates.length < COMPACT_THRESHOLD) return;

    const inputs: Uint8Array[] = [];
    if (doc.snapshot) inputs.push(new Uint8Array(doc.snapshot));
    for (const u of updates) inputs.push(new Uint8Array(u.update));

    const merged = Y.mergeUpdates(inputs);
    const buffer = new Uint8Array(merged).buffer;

    await ctx.db.patch(docId, { snapshot: buffer });
    await Promise.all(updates.map((u) => ctx.db.delete(u._id)));
  },
});
