import './stdioSafety';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { routeEvidenceInput, summarizeRouteEvidence } from './routeEvidence';

// Separate local process. No league credentials, provider, database or Research file access.
const server = new McpServer({ name: 'tiber-route-evidence-pilot', version: '0.1.0' });
server.registerTool('tiber_get_route_evidence', {
  description: 'Compare supplied reports for one receiver in one regular-season game. Provide only same-sample counts per report. Keeps disagreements and nulls. Does not look up players, verify citations or infer progression.',
  inputSchema: routeEvidenceInput,
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
}, input => {
  const result = summarizeRouteEvidence(input);
  return {
    content: [{ type: 'text', text: JSON.stringify(result) }],
    structuredContent: result,
    isError: false,
  };
});

await server.connect(new StdioServerTransport());
