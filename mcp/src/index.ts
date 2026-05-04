#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import {
  createDocument,
  deleteAllComments,
  deleteComment,
  deleteCommentThread,
  deleteText,
  editComment,
  findText,
  getConvexUrl,
  insertText,
  insertTextAfter,
  insertTextBefore,
  leaveComment,
  leaveCommentOnText,
  listDocuments,
  readDocument,
  renameDocument,
  replaceRange,
  replaceText,
  replyToComment,
  resolveThread,
} from "./document.js";

const server = new McpServer({
  name: "agent-docs",
  version: "0.0.1",
});

function jsonResponse(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(value, null, 2),
      },
    ],
  };
}

server.registerTool(
  "server_info",
  {
    title: "Server Info",
    description:
      "Show which Convex URL this local AgentDocs MCP server is using.",
    inputSchema: {},
  },
  async () => jsonResponse({ convexUrl: getConvexUrl() }),
);

server.registerTool(
  "list_documents",
  {
    title: "List Documents",
    description: "List AgentDocs documents from the connected Convex app.",
    inputSchema: {
      limit: z.number().int().min(1).max(200).optional(),
    },
  },
  async ({ limit }) => jsonResponse(await listDocuments(limit ?? 50)),
);

server.registerTool(
  "create_document",
  {
    title: "Create Document",
    description: "Create a new AgentDocs document.",
    inputSchema: {
      title: z.string().min(1).optional(),
    },
  },
  async ({ title }) => jsonResponse(await createDocument(title)),
);

server.registerTool(
  "rename_document",
  {
    title: "Rename Document",
    description: "Rename an AgentDocs document.",
    inputSchema: {
      docId: z.string().min(1),
      title: z.string().min(1),
    },
  },
  async ({ docId, title }) => jsonResponse(await renameDocument(docId, title)),
);

server.registerTool(
  "read_document",
  {
    title: "Read Document",
    description:
      "Read a document, including plain text, ProseMirror text positions, comments, and anchors.",
    inputSchema: {
      docId: z.string().min(1),
      includeJson: z.boolean().optional(),
    },
  },
  async ({ docId, includeJson }) =>
    jsonResponse(await readDocument(docId, includeJson ?? false)),
);

server.registerTool(
  "find_text",
  {
    title: "Find Text",
    description:
      "Find exact text in a document and return ProseMirror ranges plus nearby context.",
    inputSchema: {
      docId: z.string().min(1),
      find: z.string().min(1),
      limit: z.number().int().min(1).max(200).optional(),
    },
  },
  async ({ docId, find, limit }) =>
    jsonResponse(await findText(docId, find, limit ?? 20)),
);

server.registerTool(
  "insert_text",
  {
    title: "Insert Text",
    description:
      "Insert text at a ProseMirror position. Use read_document textSpans to choose positions.",
    inputSchema: {
      docId: z.string().min(1),
      position: z.number().int().min(0),
      text: z.string(),
    },
  },
  async ({ docId, position, text }) =>
    jsonResponse(await insertText(docId, position, text)),
);

server.registerTool(
  "insert_text_before",
  {
    title: "Insert Text Before",
    description:
      "Insert text before the nth exact occurrence of text, without manually choosing positions.",
    inputSchema: {
      docId: z.string().min(1),
      find: z.string().min(1),
      text: z.string(),
      occurrence: z.number().int().min(1).optional(),
    },
  },
  async ({ docId, find, text, occurrence }) =>
    jsonResponse(
      await insertTextBefore(docId, find, text, occurrence ?? 1),
    ),
);

server.registerTool(
  "insert_text_after",
  {
    title: "Insert Text After",
    description:
      "Insert text after the nth exact occurrence of text, without manually choosing positions.",
    inputSchema: {
      docId: z.string().min(1),
      find: z.string().min(1),
      text: z.string(),
      occurrence: z.number().int().min(1).optional(),
    },
  },
  async ({ docId, find, text, occurrence }) =>
    jsonResponse(await insertTextAfter(docId, find, text, occurrence ?? 1)),
);

server.registerTool(
  "replace_range",
  {
    title: "Replace Range",
    description:
      "Replace a ProseMirror position range with text. Use read_document textSpans to choose ranges.",
    inputSchema: {
      docId: z.string().min(1),
      from: z.number().int().min(0),
      to: z.number().int().min(0),
      text: z.string(),
    },
  },
  async ({ docId, from, to, text }) =>
    jsonResponse(await replaceRange(docId, from, to, text)),
);

server.registerTool(
  "replace_text",
  {
    title: "Replace Text",
    description:
      "Replace the nth occurrence of text found in the document text-node stream.",
    inputSchema: {
      docId: z.string().min(1),
      find: z.string().min(1),
      replacement: z.string(),
      occurrence: z.number().int().min(1).optional(),
    },
  },
  async ({ docId, find, replacement, occurrence }) =>
    jsonResponse(
      await replaceText(docId, find, replacement, occurrence ?? 1),
    ),
);

server.registerTool(
  "delete_text",
  {
    title: "Delete Text",
    description:
      "Delete the nth exact occurrence of text, without manually choosing positions.",
    inputSchema: {
      docId: z.string().min(1),
      find: z.string().min(1),
      occurrence: z.number().int().min(1).optional(),
    },
  },
  async ({ docId, find, occurrence }) =>
    jsonResponse(await deleteText(docId, find, occurrence ?? 1)),
);

server.registerTool(
  "leave_comment",
  {
    title: "Leave Comment",
    description:
      "Anchor a new comment thread to a ProseMirror text range and add the first comment.",
    inputSchema: {
      docId: z.string().min(1),
      from: z.number().int().min(0),
      to: z.number().int().min(0),
      body: z.string().min(1),
      author: z.string().min(1).optional(),
      threadId: z.string().min(1).optional(),
    },
  },
  async ({ docId, from, to, body, author, threadId }) =>
    jsonResponse(
      await leaveComment({
        docId,
        from,
        to,
        body,
        author: author ?? "Agent",
        threadId,
      }),
    ),
);

server.registerTool(
  "leave_comment_on_text",
  {
    title: "Leave Comment On Text",
    description:
      "Anchor a comment to the nth exact occurrence of text, without manually choosing positions.",
    inputSchema: {
      docId: z.string().min(1),
      find: z.string().min(1),
      occurrence: z.number().int().min(1).optional(),
      body: z.string().min(1),
      author: z.string().min(1).optional(),
      threadId: z.string().min(1).optional(),
    },
  },
  async ({ docId, find, occurrence, body, author, threadId }) =>
    jsonResponse(
      await leaveCommentOnText({
        docId,
        find,
        occurrence: occurrence ?? 1,
        body,
        author: author ?? "Agent",
        threadId,
      }),
    ),
);

server.registerTool(
  "reply_to_comment",
  {
    title: "Reply To Comment",
    description: "Add a reply to an existing comment thread.",
    inputSchema: {
      docId: z.string().min(1),
      threadId: z.string().min(1),
      body: z.string().min(1),
      author: z.string().min(1).optional(),
    },
  },
  async ({ docId, threadId, body, author }) =>
    jsonResponse(
      await replyToComment(docId, threadId, body, author ?? "Agent"),
    ),
);

server.registerTool(
  "edit_comment",
  {
    title: "Edit Comment",
    description: "Edit the body of an existing comment.",
    inputSchema: {
      commentId: z.string().min(1),
      body: z.string().min(1),
    },
  },
  async ({ commentId, body }) =>
    jsonResponse(await editComment(commentId, body)),
);

server.registerTool(
  "delete_comment",
  {
    title: "Delete Comment",
    description: "Delete a single comment row.",
    inputSchema: {
      commentId: z.string().min(1),
    },
  },
  async ({ commentId }) => jsonResponse(await deleteComment(commentId)),
);

server.registerTool(
  "delete_comment_thread",
  {
    title: "Delete Comment Thread",
    description:
      "Delete every comment row in a thread and remove the thread's text anchor mark.",
    inputSchema: {
      docId: z.string().min(1),
      threadId: z.string().min(1),
    },
  },
  async ({ docId, threadId }) =>
    jsonResponse(await deleteCommentThread(docId, threadId)),
);

server.registerTool(
  "delete_all_comments",
  {
    title: "Delete All Comments",
    description:
      "Delete all comment rows in a document and remove comment anchor marks.",
    inputSchema: {
      docId: z.string().min(1),
      includeResolved: z.boolean().optional(),
    },
  },
  async ({ docId, includeResolved }) =>
    jsonResponse(await deleteAllComments(docId, includeResolved ?? true)),
);

server.registerTool(
  "resolve_comment_thread",
  {
    title: "Resolve Comment Thread",
    description:
      "Resolve or reopen a comment thread. Resolving also removes the text anchor mark.",
    inputSchema: {
      docId: z.string().min(1),
      threadId: z.string().min(1),
      resolved: z.boolean().optional(),
    },
  },
  async ({ docId, threadId, resolved }) =>
    jsonResponse(await resolveThread(docId, threadId, resolved ?? true)),
);

await server.connect(new StdioServerTransport());
