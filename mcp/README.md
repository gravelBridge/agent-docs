# AgentDocs MCP

Local stdio MCP server for the AgentDocs Convex app.

It reads `../agent-docs-next/.env.local` by default and uses
`NEXT_PUBLIC_CONVEX_URL` or `CONVEX_URL` to talk to the same Convex deployment
as the local app. There is intentionally no auth layer here.

```bash
pnpm install
pnpm run build
pnpm start
```

For MCP clients, point the command at:

```bash
node /Users/john/Desktop/Code/agent-docs/mcp/dist/index.js
```

Useful higher-level tools:

- `find_text`: find an exact quote and return positions plus context.
- `leave_comment_on_text`: anchor a comment to an exact quote.
- `insert_text_before` / `insert_text_after`: insert relative to an exact quote.
- `replace_text` / `delete_text`: edit the nth exact quote match.
- `delete_comment_thread` / `delete_all_comments`: clean up comment rows and anchors.
