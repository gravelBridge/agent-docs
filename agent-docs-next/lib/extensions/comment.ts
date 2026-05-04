import { Mark, mergeAttributes } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    comment: {
      setComment: (threadId: string) => ReturnType;
      unsetComment: (threadId: string) => ReturnType;
    };
  }
}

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

  addCommands() {
    return {
      setComment:
        (threadId) =>
        ({ commands }) =>
          commands.setMark(this.name, { threadId }),
      unsetComment:
        (threadId) =>
        ({ tr, state, dispatch }) => {
          const markType = state.schema.marks[this.name];
          let found = false;
          state.doc.descendants((node, pos) => {
            for (const mark of node.marks) {
              if (
                mark.type === markType &&
                mark.attrs.threadId === threadId
              ) {
                tr.removeMark(pos, pos + node.nodeSize, mark);
                found = true;
              }
            }
          });
          if (found && dispatch) dispatch(tr);
          return found;
        },
    };
  },
});
