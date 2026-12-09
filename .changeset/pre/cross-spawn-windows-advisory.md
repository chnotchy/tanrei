---
'@tanrei/mcp': patch
---

The MCP server's transitive `cross-spawn` (through `@modelcontextprotocol/sdk`) is raised from 7.0.6 to 7.1.2, past the
Windows advisory GHSA-ghv9-86vm-4v8m: 7.0.x let arguments inject commands when it spawned a batch file on Windows.
