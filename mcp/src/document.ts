import { getSchema } from "@tiptap/core";
import { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { EditorState, type Transaction } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import {
  prosemirrorToYXmlFragment,
  yDocToProsemirrorJSON,
} from "@tiptap/y-tiptap";
import { ConvexHttpClient } from "convex/browser";
import {
  makeFunctionReference,
  type DefaultFunctionArgs,
  type FunctionReference,
} from "convex/server";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import * as Y from "yjs";

import { Comment } from "./comment-mark.js";

const YJS_FRAGMENT = "default";

const schema = getSchema([
  StarterKit.configure({ undoRedo: false }),
  Comment,
]);

type QueryRef<Args extends DefaultFunctionArgs, Return> = FunctionReference<
  "query",
  "public",
  Args,
  Return
>;
type MutationRef<Args extends DefaultFunctionArgs, Return> = FunctionReference<
  "mutation",
  "public",
  Args,
  Return
>;

export type DocumentRow = {
  _id: string;
  _creationTime: number;
  title: string;
  snapshot?: ArrayBuffer;
};

export type CommentRow = {
  _id: string;
  _creationTime: number;
  docId: string;
  threadId: string;
  author: string;
  body: string;
  resolved: boolean;
};

type YjsUpdateRow = {
  _id: string;
  update: ArrayBuffer;
};

type DocState = {
  snapshot: ArrayBuffer | null;
  updates: YjsUpdateRow[];
} | null;

type ApiRefs = {
  documents: {
    list: QueryRef<Record<string, never>, DocumentRow[]>;
    get: QueryRef<{ docId: string }, DocumentRow | null>;
    create: MutationRef<{ title?: string }, string>;
    rename: MutationRef<{ docId: string; title: string }, null>;
    getDocState: QueryRef<{ docId: string }, DocState>;
    pushUpdate: MutationRef<{ docId: string; update: ArrayBuffer }, null>;
  };
  comments: {
    list: QueryRef<{ docId: string }, CommentRow[]>;
    add: MutationRef<
      { docId: string; threadId: string; author: string; body: string },
      string
    >;
    edit: MutationRef<{ commentId: string; body: string }, null>;
    remove: MutationRef<{ commentId: string }, null>;
    resolveThread: MutationRef<
      { docId: string; threadId: string; resolved: boolean },
      null
    >;
  };
};

function queryRef<Args extends DefaultFunctionArgs, Return>(
  name: string,
): QueryRef<Args, Return> {
  return makeFunctionReference<"query", Args, Return>(name);
}

function mutationRef<Args extends DefaultFunctionArgs, Return>(
  name: string,
): MutationRef<Args, Return> {
  return makeFunctionReference<"mutation", Args, Return>(name);
}

const refs: ApiRefs = {
  documents: {
    list: queryRef("documents:list"),
    get: queryRef("documents:get"),
    create: mutationRef("documents:create"),
    rename: mutationRef("documents:rename"),
    getDocState: queryRef("documents:getDocState"),
    pushUpdate: mutationRef("documents:pushUpdate"),
  },
  comments: {
    list: queryRef("comments:list"),
    add: mutationRef("comments:add"),
    edit: mutationRef("comments:edit"),
    remove: mutationRef("comments:remove"),
    resolveThread: mutationRef("comments:resolveThread"),
  },
};

let envLoaded = false;
let client: ConvexHttpClient | null = null;

function packageRoot() {
  return resolve(dirname(fileURLToPath(import.meta.url)), "..");
}

function appRoot() {
  return resolve(packageRoot(), "../agent-docs-next");
}

function parseEnvValue(value: string) {
  const trimmed = value.trim();
  const quote = trimmed[0];
  if (
    (quote === '"' || quote === "'") &&
    trimmed.endsWith(quote) &&
    trimmed.length >= 2
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function loadEnvFile(path: string) {
  if (!existsSync(path)) return;
  const contents = readFileSync(path, "utf8");
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (!match) continue;
    const [, key, value] = match;
    if (process.env[key] === undefined) {
      process.env[key] = parseEnvValue(value);
    }
  }
}

function loadEnv() {
  if (envLoaded) return;
  envLoaded = true;
  loadEnvFile(join(appRoot(), ".env.local"));
  loadEnvFile(join(packageRoot(), ".env.local"));
  loadEnvFile(join(packageRoot(), ".env"));
}

export function getConvexUrl() {
  loadEnv();
  const url = process.env.CONVEX_URL ?? process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) {
    throw new Error(
      "Set CONVEX_URL or NEXT_PUBLIC_CONVEX_URL, or keep agent-docs-next/.env.local available.",
    );
  }
  return url;
}

function getClient() {
  if (client) return client;
  client = new ConvexHttpClient(getConvexUrl());
  return client;
}

function arrayBufferFromBytes(bytes: Uint8Array) {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

function ydocFromState(state: DocState) {
  if (!state) throw new Error("Document not found.");
  const ydoc = new Y.Doc();
  if (state.snapshot) {
    Y.applyUpdate(ydoc, new Uint8Array(state.snapshot));
  }
  for (const update of state.updates) {
    Y.applyUpdate(ydoc, new Uint8Array(update.update));
  }
  return ydoc;
}

function normalizeDocJson(json: Record<string, unknown>) {
  if (!Array.isArray(json.content) || json.content.length === 0) {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }
  return json;
}

function proseMirrorDocFromYDoc(ydoc: Y.Doc) {
  const json = normalizeDocJson(
    yDocToProsemirrorJSON(ydoc, YJS_FRAGMENT),
  );
  return ProseMirrorNode.fromJSON(schema, json);
}

function assertPosition(doc: ProseMirrorNode, position: number) {
  if (!Number.isInteger(position)) {
    throw new Error("Position must be an integer ProseMirror position.");
  }
  const max = doc.content.size;
  if (position < 0 || position > max) {
    throw new Error(`Position ${position} is outside the document range 0-${max}.`);
  }
}

function assertRange(doc: ProseMirrorNode, from: number, to: number) {
  assertPosition(doc, from);
  assertPosition(doc, to);
  if (from >= to) {
    throw new Error("Range must have from < to.");
  }
}

function textSpans(doc: ProseMirrorNode) {
  const spans: {
    from: number;
    to: number;
    text: string;
    commentThreadIds: string[];
  }[] = [];

  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    spans.push({
      from: pos,
      to: pos + node.nodeSize,
      text: node.text,
      commentThreadIds: node.marks
        .filter((mark) => mark.type.name === "comment")
        .map((mark) => String(mark.attrs.threadId)),
    });
  });

  return spans;
}

function commentAnchors(doc: ProseMirrorNode) {
  const anchors = new Map<
    string,
    {
      threadId: string;
      text: string;
      from: number;
      to: number;
      segments: { from: number; to: number; text: string }[];
    }
  >();

  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    for (const mark of node.marks) {
      if (mark.type.name !== "comment") continue;
      const threadId = mark.attrs.threadId;
      if (typeof threadId !== "string" || !threadId) continue;
      const segment = {
        from: pos,
        to: pos + node.nodeSize,
        text: node.text,
      };
      const existing = anchors.get(threadId);
      if (existing) {
        existing.text += node.text;
        existing.to = segment.to;
        existing.segments.push(segment);
      } else {
        anchors.set(threadId, {
          threadId,
          text: node.text,
          from: segment.from,
          to: segment.to,
          segments: [segment],
        });
      }
    }
  });

  return anchors;
}

function buildTextIndex(doc: ProseMirrorNode) {
  const chars: string[] = [];
  const positions: number[] = [];

  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    for (let i = 0; i < node.text.length; i += 1) {
      chars.push(node.text[i]);
      positions.push(pos + i);
    }
  });

  return { text: chars.join(""), positions };
}

function textMatchContext(indexText: string, from: number, to: number) {
  const radius = 40;
  const beforeStart = Math.max(0, from - radius);
  const afterEnd = Math.min(indexText.length, to + radius);

  return {
    before: indexText.slice(beforeStart, from),
    matchedText: indexText.slice(from, to),
    after: indexText.slice(to, afterEnd),
    context: indexText.slice(beforeStart, afterEnd),
  };
}

function findTextMatches(
  doc: ProseMirrorNode,
  find: string,
  limit: number,
) {
  if (!find) throw new Error("find must not be empty.");
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error("limit must be an integer greater than 0.");
  }

  const index = buildTextIndex(doc);
  const matches: {
    occurrence: number;
    from: number;
    to: number;
    indexFrom: number;
    indexTo: number;
    before: string;
    matchedText: string;
    after: string;
    context: string;
  }[] = [];

  let searchFrom = 0;
  let totalOccurrences = 0;
  while (searchFrom <= index.text.length) {
    const found = index.text.indexOf(find, searchFrom);
    if (found === -1) break;

    totalOccurrences += 1;
    if (matches.length < limit) {
      const indexTo = found + find.length;
      matches.push({
        occurrence: totalOccurrences,
        from: index.positions[found],
        to: index.positions[indexTo - 1] + 1,
        indexFrom: found,
        indexTo,
        ...textMatchContext(index.text, found, indexTo),
      });
    }
    searchFrom = found + find.length;
  }

  return {
    plainText: index.text,
    matches,
    totalOccurrences,
    hasMore: totalOccurrences > matches.length,
  };
}

function findTextRange(
  doc: ProseMirrorNode,
  find: string,
  occurrence: number,
) {
  if (!find) throw new Error("find must not be empty.");
  if (!Number.isInteger(occurrence) || occurrence < 1) {
    throw new Error("occurrence must be an integer greater than 0.");
  }

  const index = buildTextIndex(doc);
  let start = 0;
  let found = -1;
  for (let i = 0; i < occurrence; i += 1) {
    found = index.text.indexOf(find, start);
    if (found === -1) break;
    start = found + find.length;
  }
  if (found === -1) {
    throw new Error(`Could not find occurrence ${occurrence} of "${find}".`);
  }

  return {
    from: index.positions[found],
    to: index.positions[found + find.length - 1] + 1,
  };
}

function removeCommentMarks(
  transaction: Transaction,
  doc: ProseMirrorNode,
  threadIds?: string[],
) {
  if (!threadIds) {
    return transaction.removeMark(0, doc.content.size, schema.marks.comment);
  }

  let next = transaction;
  for (const threadId of threadIds) {
    const mark = schema.marks.comment.create({ threadId });
    next = next.removeMark(0, doc.content.size, mark);
  }
  return next;
}

function summarizeDocument(
  doc: DocumentRow,
  pmDoc: ProseMirrorNode,
  comments: CommentRow[],
  includeJson: boolean,
) {
  const anchors = commentAnchors(pmDoc);

  return {
    id: doc._id,
    title: doc.title,
    createdAt: new Date(doc._creationTime).toISOString(),
    plainText: pmDoc.textBetween(0, pmDoc.content.size, "\n", "\n"),
    textSpans: textSpans(pmDoc),
    comments: comments.map((comment) => ({
      id: comment._id,
      createdAt: new Date(comment._creationTime).toISOString(),
      threadId: comment.threadId,
      author: comment.author,
      body: comment.body,
      resolved: comment.resolved,
      anchor: anchors.get(comment.threadId) ?? null,
    })),
    ...(includeJson ? { prosemirrorJson: pmDoc.toJSON() } : {}),
  };
}

async function loadDocument(docId: string) {
  const convex = getClient();
  const [doc, state, comments] = await Promise.all([
    convex.query(refs.documents.get, { docId }),
    convex.query(refs.documents.getDocState, { docId }),
    convex.query(refs.comments.list, { docId }),
  ]);
  if (!doc) throw new Error("Document not found.");

  const ydoc = ydocFromState(state);
  const pmDoc = proseMirrorDocFromYDoc(ydoc);
  return { doc, ydoc, pmDoc, comments };
}

async function applyTransaction(
  docId: string,
  buildTransaction: (state: EditorState) => Transaction,
) {
  const convex = getClient();
  const { ydoc, pmDoc } = await loadDocument(docId);
  const before = Y.encodeStateVector(ydoc);
  const state = EditorState.create({ schema, doc: pmDoc });
  const transaction = buildTransaction(state);

  if (!transaction.docChanged) {
    return { updateBytes: 0 };
  }

  prosemirrorToYXmlFragment(
    transaction.doc,
    ydoc.getXmlFragment(YJS_FRAGMENT),
  );
  const update = Y.encodeStateAsUpdate(ydoc, before);
  if (update.byteLength > 0) {
    await convex.mutation(refs.documents.pushUpdate, {
      docId,
      update: arrayBufferFromBytes(update),
    });
  }
  return { updateBytes: update.byteLength };
}

export async function listDocuments(limit = 50) {
  const docs = await getClient().query(refs.documents.list, {});
  return docs.slice(0, limit).map((doc) => ({
    id: doc._id,
    title: doc.title,
    createdAt: new Date(doc._creationTime).toISOString(),
  }));
}

export async function createDocument(title?: string) {
  const docId = await getClient().mutation(refs.documents.create, { title });
  return { id: docId, title: title ?? "Untitled" };
}

export async function renameDocument(docId: string, title: string) {
  await getClient().mutation(refs.documents.rename, { docId, title });
  return { id: docId, title };
}

export async function readDocument(docId: string, includeJson = false) {
  const { doc, pmDoc, comments } = await loadDocument(docId);
  return summarizeDocument(doc, pmDoc, comments, includeJson);
}

export async function findText(docId: string, find: string, limit = 20) {
  const { doc, pmDoc } = await loadDocument(docId);
  const result = findTextMatches(pmDoc, find, limit);
  return {
    docId,
    title: doc.title,
    find,
    limit,
    matchCount: result.matches.length,
    totalOccurrences: result.totalOccurrences,
    hasMore: result.hasMore,
    matches: result.matches,
  };
}

export async function insertText(
  docId: string,
  position: number,
  text: string,
) {
  const result = await applyTransaction(docId, (state) => {
    assertPosition(state.doc, position);
    return state.tr.insertText(text, position);
  });
  return { docId, position, insertedText: text, ...result };
}

export async function replaceRange(
  docId: string,
  from: number,
  to: number,
  text: string,
) {
  const result = await applyTransaction(docId, (state) => {
    assertRange(state.doc, from, to);
    return state.tr.insertText(text, from, to);
  });
  return { docId, from, to, replacementText: text, ...result };
}

export async function insertTextBefore(
  docId: string,
  find: string,
  text: string,
  occurrence = 1,
) {
  let matchedRange: { from: number; to: number } | null = null;
  let insertedAt = 0;
  const result = await applyTransaction(docId, (state) => {
    matchedRange = findTextRange(state.doc, find, occurrence);
    insertedAt = matchedRange.from;
    return state.tr.insertText(text, matchedRange.from);
  });
  return {
    docId,
    find,
    occurrence,
    insertedText: text,
    insertedAt,
    matchedRange,
    ...result,
  };
}

export async function insertTextAfter(
  docId: string,
  find: string,
  text: string,
  occurrence = 1,
) {
  let matchedRange: { from: number; to: number } | null = null;
  let insertedAt = 0;
  const result = await applyTransaction(docId, (state) => {
    matchedRange = findTextRange(state.doc, find, occurrence);
    insertedAt = matchedRange.to;
    return state.tr.insertText(text, matchedRange.to);
  });
  return {
    docId,
    find,
    occurrence,
    insertedText: text,
    insertedAt,
    matchedRange,
    ...result,
  };
}

export async function replaceText(
  docId: string,
  find: string,
  replacement: string,
  occurrence = 1,
) {
  let matchedRange: { from: number; to: number } | null = null;
  const result = await applyTransaction(docId, (state) => {
    matchedRange = findTextRange(state.doc, find, occurrence);
    return state.tr.insertText(replacement, matchedRange.from, matchedRange.to);
  });
  return {
    docId,
    find,
    replacement,
    occurrence,
    ...(matchedRange ?? {}),
    ...result,
  };
}

export async function deleteText(
  docId: string,
  find: string,
  occurrence = 1,
) {
  let matchedRange: { from: number; to: number } | null = null;
  const result = await applyTransaction(docId, (state) => {
    matchedRange = findTextRange(state.doc, find, occurrence);
    return state.tr.delete(matchedRange.from, matchedRange.to);
  });
  return {
    docId,
    find,
    occurrence,
    deletedRange: matchedRange,
    ...result,
  };
}

export async function leaveComment({
  docId,
  from,
  to,
  body,
  author,
  threadId = randomUUID(),
}: {
  docId: string;
  from: number;
  to: number;
  body: string;
  author: string;
  threadId?: string;
}) {
  const result = await applyTransaction(docId, (state) => {
    assertRange(state.doc, from, to);
    const mark = schema.marks.comment.create({ threadId });
    return state.tr.addMark(from, to, mark);
  });
  const commentId = await getClient().mutation(refs.comments.add, {
    docId,
    threadId,
    author,
    body,
  });
  return { docId, threadId, commentId, from, to, body, author, ...result };
}

export async function leaveCommentOnText({
  docId,
  find,
  occurrence = 1,
  body,
  author,
  threadId = randomUUID(),
}: {
  docId: string;
  find: string;
  occurrence?: number;
  body: string;
  author: string;
  threadId?: string;
}) {
  let matchedRange: { from: number; to: number } | null = null;
  const result = await applyTransaction(docId, (state) => {
    matchedRange = findTextRange(state.doc, find, occurrence);
    const mark = schema.marks.comment.create({ threadId });
    return state.tr.addMark(matchedRange.from, matchedRange.to, mark);
  });
  const commentId = await getClient().mutation(refs.comments.add, {
    docId,
    threadId,
    author,
    body,
  });
  return {
    docId,
    threadId,
    commentId,
    find,
    occurrence,
    matchedRange,
    body,
    author,
    ...result,
  };
}

export async function replyToComment(
  docId: string,
  threadId: string,
  body: string,
  author: string,
) {
  const commentId = await getClient().mutation(refs.comments.add, {
    docId,
    threadId,
    author,
    body,
  });
  return { docId, threadId, commentId, body, author };
}

export async function editComment(commentId: string, body: string) {
  await getClient().mutation(refs.comments.edit, { commentId, body });
  return { commentId, body };
}

export async function deleteComment(commentId: string) {
  await getClient().mutation(refs.comments.remove, { commentId });
  return { commentId, deleted: true };
}

export async function deleteCommentThread(docId: string, threadId: string) {
  const { comments } = await loadDocument(docId);
  const threadComments = comments.filter((comment) => comment.threadId === threadId);

  await Promise.all(
    threadComments.map((comment) =>
      getClient().mutation(refs.comments.remove, { commentId: comment._id }),
    ),
  );

  const result = await applyTransaction(docId, (state) =>
    removeCommentMarks(state.tr, state.doc, [threadId]),
  );

  return {
    docId,
    threadId,
    deletedComments: threadComments.length,
    ...result,
  };
}

export async function deleteAllComments(
  docId: string,
  includeResolved = true,
) {
  const { comments } = await loadDocument(docId);
  const commentsToDelete = includeResolved
    ? comments
    : comments.filter((comment) => !comment.resolved);
  const threadIds = Array.from(
    new Set(commentsToDelete.map((comment) => comment.threadId)),
  );

  await Promise.all(
    commentsToDelete.map((comment) =>
      getClient().mutation(refs.comments.remove, { commentId: comment._id }),
    ),
  );

  const result = await applyTransaction(docId, (state) =>
    removeCommentMarks(
      state.tr,
      state.doc,
      includeResolved ? undefined : threadIds,
    ),
  );

  return {
    docId,
    includeResolved,
    deletedComments: commentsToDelete.length,
    deletedThreads: threadIds.length,
    ...result,
  };
}

export async function resolveThread(
  docId: string,
  threadId: string,
  resolved: boolean,
) {
  await getClient().mutation(refs.comments.resolveThread, {
    docId,
    threadId,
    resolved,
  });

  let updateBytes = 0;
  if (resolved) {
    const result = await applyTransaction(docId, (state) => {
      const mark = schema.marks.comment.create({ threadId });
      return state.tr.removeMark(0, state.doc.content.size, mark);
    });
    updateBytes = result.updateBytes;
  }

  return { docId, threadId, resolved, updateBytes };
}
