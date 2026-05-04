import { Extension } from "@tiptap/core"
import { Plugin, PluginKey } from "@tiptap/pm/state"
import { Decoration, DecorationSet } from "@tiptap/pm/view"

type DraftCommentRange = {
  from: number
  to: number
}

const draftCommentHighlightKey = new PluginKey<DraftCommentRange | null>(
  "draftCommentHighlight"
)

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    draftCommentHighlight: {
      setDraftCommentHighlight: (range: DraftCommentRange) => ReturnType
      clearDraftCommentHighlight: () => ReturnType
    }
  }
}

export const DraftCommentHighlight = Extension.create({
  name: "draftCommentHighlight",

  addCommands() {
    return {
      setDraftCommentHighlight:
        (range) =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            dispatch(tr.setMeta(draftCommentHighlightKey, range))
          }
          return true
        },
      clearDraftCommentHighlight:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            dispatch(tr.setMeta(draftCommentHighlightKey, null))
          }
          return true
        },
    }
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<DraftCommentRange | null>({
        key: draftCommentHighlightKey,
        state: {
          init: () => null,
          apply(tr, current) {
            const next = tr.getMeta(draftCommentHighlightKey) as
              | DraftCommentRange
              | null
              | undefined

            if (next !== undefined) {
              return next && next.from < next.to ? next : null
            }
            if (!current) return null

            const from = tr.mapping.map(current.from, -1)
            const to = tr.mapping.map(current.to, 1)

            return from < to ? { from, to } : null
          },
        },
        props: {
          decorations(state) {
            const range = draftCommentHighlightKey.getState(state)
            if (!range) return DecorationSet.empty

            return DecorationSet.create(state.doc, [
              Decoration.inline(range.from, range.to, {
                class: "is-draft-comment",
                "data-draft-comment": "true",
              }),
            ])
          },
        },
      }),
    ]
  },
})
