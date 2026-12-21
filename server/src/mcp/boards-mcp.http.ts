import * as http from 'node:http';

const API_BASE = (process.env.BOARDS_API_URL || 'http://127.0.0.1:3060/api').replace(/\/+$/, '');
const PORT = Number(process.env.MCP_PORT || 4340);
const UPSTREAM_TIMEOUT_MS = Number(process.env.MCP_TIMEOUT_MS || 15_000);

const FORWARD_HEADERS = [
  'authorization',
  'x-api-key',
  'x-profile-id',
  'x-profile-name',
  'x-profile-type',
  'x-workstation-user',
  'x-admin-token',
  'x-mcp-client',
];

const server = http.createServer(async (req, res) => {
  if (req.url === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', service: 'lemon-boards-mcp', apiBase: API_BASE }));
    return;
  }

  if (req.url === '/mcp/tools' && req.method === 'GET') {
    try {
      const upstream = await fetch(`${API_BASE}/mcp/tools`, {
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      const text = await upstream.text();
      res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
      res.end(text);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: String(err) }));
    }
    return;
  }

  if (req.url === '/mcp' && req.method === 'POST') {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', async () => {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json', 'x-mcp-client': 'true' };
        for (const name of FORWARD_HEADERS) {
          const value = req.headers[name];
          if (typeof value === 'string' && value.trim()) headers[name] = value;
        }
        const upstream = await fetch(`${API_BASE}/mcp`, {
          method: 'POST',
          headers,
          body: raw,
          signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        });
        const text = await upstream.text();
        res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
        res.end(text);
      } catch (err) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: String(err) } }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end('Not Found');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[lemon-boards-mcp] HTTP JSON-RPC server listening on :${PORT}/mcp -> ${API_BASE}`);
});
