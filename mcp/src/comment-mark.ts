import { Mark, mergeAttributes } from "@tiptap/core";

export const Comment = Mark.create({
  name: "comment",

  inclusive: false,
  excludes: "",

  addAttributes() {
    return {
      threadId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-thread-id"),
        renderHTML: (attrs) =>
          attrs.threadId ? { "data-thread-id": attrs.threadId } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-thread-id]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        class:
          "bg-yellow-200/60 dark:bg-yellow-900/40 border-b-2 border-yellow-500/70 cursor-pointer rounded-sm",
      }),
      0,
    ];
  },
});
