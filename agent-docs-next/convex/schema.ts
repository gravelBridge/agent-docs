import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  documents: defineTable({
    title: v.string(),
    snapshot: v.optional(v.bytes()),
  }),

  yjsUpdates: defineTable({
    docId: v.id("documents"),
    update: v.bytes(),
  }).index("by_doc", ["docId"]),

  presence: defineTable({
    docId: v.id("documents"),
    sessionId: v.string(),
    clientId: v.float64(),
    name: v.string(),
    color: v.string(),
    state: v.bytes(),
    updatedAt: v.float64(),
  })
    .index("by_doc", ["docId"])
    .index("by_doc_session", ["docId", "sessionId"]),

  comments: defineTable({
    docId: v.id("documents"),
    threadId: v.string(),
    author: v.string(),
    body: v.string(),
    resolved: v.boolean(),
  })
    .index("by_doc", ["docId"])
    .index("by_thread", ["threadId"])
    .index("by_doc_and_thread", ["docId", "threadId"]),
});
