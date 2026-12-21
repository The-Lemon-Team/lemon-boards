import * as readline from 'node:readline';

const API_BASE = (process.env.BOARDS_API_URL || 'http://127.0.0.1:3060/api').replace(/\/+$/, '');
const UPSTREAM_TIMEOUT_MS = Number(process.env.MCP_TIMEOUT_MS || 15_000);

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-mcp-client': 'true',
  };
  const envHeaderMap: Array<[string, string]> = [
    ['MCP_API_KEY', 'x-api-key'],
    ['MCP_PROFILE_ID', 'x-profile-id'],
    ['MCP_PROFILE_NAME', 'x-profile-name'],
    ['MCP_PROFILE_TYPE', 'x-profile-type'],
    ['MCP_WORKSTATION_USER', 'x-workstation-user'],
  ];
  for (const [envName, headerName] of envHeaderMap) {
    const val = process.env[envName]?.trim();
    if (val) headers[headerName] = val;
  }
  return headers;
}

async function forwardRpc(rpc: unknown) {
  const res = await fetch(`${API_BASE}/mcp`, {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify(rpc),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  return res.json();
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const rpc = JSON.parse(trimmed) as { id?: unknown; method?: string };
    const isNotification = rpc.id === undefined && typeof rpc.method === 'string';
    const out = await forwardRpc(rpc);
    if (!isNotification) {
      process.stdout.write(`${JSON.stringify(out)}\n`);
    }
  } catch (err) {
    process.stdout.write(
      `${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32603, message: String(err) } })}\n`,
    );
  }
});
