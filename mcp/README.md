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
