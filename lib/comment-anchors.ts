import { Editor } from "@tiptap/react";

export type CommentAnchor = {
  threadId: string;
  text: string;
  from: number;
  to: number;
};

export function getCommentAnchors(editor: Editor): Map<string, CommentAnchor> {
  const anchors = new Map<string, CommentAnchor>();
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    for (const mark of node.marks) {
      if (mark.type.name !== "comment") continue;
      const threadId = mark.attrs.threadId as string | null;
      if (!threadId) continue;
      const from = pos;
      const to = pos + node.nodeSize;
      const existing = anchors.get(threadId);
      if (existing) {
        existing.text += node.text ?? "";
        existing.to = to;
      } else {
        anchors.set(threadId, {
          threadId,
          text: node.text ?? "",
          from,
          to,
        });
      }
    }
  });
  return anchors;
}
