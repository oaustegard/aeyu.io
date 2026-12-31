/**
 * Strava Skill — MCP Server + OAuth Mediator
 * 
 * MCP Endpoint: POST/GET /mcp (Streamable HTTP transport)
 * OAuth:
 *   GET  /auth/start?state=xxx     → 302 to Strava OAuth
 *   GET  /auth/callback            → exchange code, store tokens in KV
 *   POST /auth/refresh             → refresh expired access token
 * Health: GET /health
 *
 * KV Binding: TOKENS
 * Secrets: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET
 */

const STRAVA_AUTH_URL = 'https://www.strava.com/oauth/authorize';
const STRAVA_TOKEN_URL = 'https://www.strava.com/oauth/token';
const STRAVA_API_BASE = 'https://www.strava.com/api/v3';
const SCOPES = 'read,activity:read_all,profile:read_all';
const REDIRECT_URI = 'https://aeyu.io/skill-callback.html';
const PROTOCOL_VERSION = '2025-03-26';

const SERVER_INFO = {
  name: 'aeyu-strava',
  version: '1.0.0',
};

const CAPABILITIES = {
  tools: {},
};

// ── Tool definitions ──

const TOOLS = [
  {
    name: 'start_auth',
    description: 'Start Strava OAuth flow. Returns an authorization URL the user must visit. Save the returned session_key for all subsequent calls.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'check_auth',
    description: 'Check if OAuth authorization is complete for a session.',
    inputSchema: {
      type: 'object',
      properties: { session_key: { type: 'string', description: 'Session key from start_auth' } },
      required: ['session_key'],
    },
  },
  {
    name: 'get_athlete',
    description: 'Get authenticated athlete profile.',
    inputSchema: {
      type: 'object',
      properties: { session_key: { type: 'string', description: 'Session key' } },
      required: ['session_key'],
    },
  },
  {
    name: 'get_activities',
    description: 'Get recent activities. Returns summaries with distance (meters), time (seconds), elevation (meters), power, HR.',
    inputSchema: {
      type: 'object',
      properties: {
        session_key: { type: 'string', description: 'Session key' },
        per_page: { type: 'number', description: 'Results per page (max 50, default 15)' },
        page: { type: 'number', description: 'Page number (default 1)' },
      },
      required: ['session_key'],
    },
  },
  {
    name: 'get_activity',
    description: 'Get detailed info for a single activity by ID.',
    inputSchema: {
      type: 'object',
      properties: {
        session_key: { type: 'string', description: 'Session key' },
        activity_id: { type: 'number', description: 'Strava activity ID' },
      },
      required: ['session_key', 'activity_id'],
    },
  },
  {
    name: 'get_activity_streams',
    description: 'Get time-series data streams (power, HR, speed, altitude, cadence) for an activity.',
    inputSchema: {
      type: 'object',
      properties: {
        session_key: { type: 'string', description: 'Session key' },
        activity_id: { type: 'number', description: 'Strava activity ID' },
        stream_types: { type: 'string', description: 'Comma-separated: time,distance,altitude,heartrate,watts,cadence,velocity_smooth (default: all)' },
      },
      required: ['session_key', 'activity_id'],
    },
  },
];

// ── Helpers ──

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, Authorization',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id',
    'Access-Control-Max-Age': '86400',
  };
}

function jsonResp(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...cors(), ...extra },
  });
}

function rpcResult(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

async function getTokens(env, sessionKey) {
  const raw = await env.TOKENS.get(`session:${sessionKey}`);
  if (!raw) return null;
  return JSON.parse(raw);
}

async function refreshIfNeeded(env, sessionKey, tokens) {
  if (tokens.expires_at > Date.now() / 1000 + 120) return tokens;

  const resp = await fetch(STRAVA_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.STRAVA_CLIENT_ID,
      client_secret: env.STRAVA_CLIENT_SECRET,
      refresh_token: tokens.refresh_token,
      grant_type: 'refresh_token',
    }),
  });

  if (!resp.ok) throw new Error('Token refresh failed');
  const d = await resp.json();
  const updated = { ...tokens, access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at };
  await env.TOKENS.put(`session:${sessionKey}`, JSON.stringify(updated), { expirationTtl: 86400 * 30 });
  return updated;
}

async function stravaApi(env, sessionKey, path) {
  const tokens = await getTokens(env, sessionKey);
  if (!tokens) return { error: 'Not authenticated. Call start_auth first, have the user visit the URL, then call check_auth.' };

  const fresh = await refreshIfNeeded(env, sessionKey, tokens);
  const resp = await fetch(`${STRAVA_API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${fresh.access_token}` },
  });

  if (resp.status === 401) return { error: 'Authentication expired. Call start_auth to re-authenticate.' };
  if (!resp.ok) return { error: `Strava API error: ${resp.status}` };
  return await resp.json();
}

// ── Tool execution ──

async function executeTool(name, args, env, url) {
  switch (name) {
    case 'start_auth': {
      const sessionKey = crypto.randomUUID();
      await env.TOKENS.put(`pending:${sessionKey}`, 'waiting', { expirationTtl: 600 });
      const authUrl = `${url.origin}/auth/start?state=${sessionKey}`;
      return {
        session_key: sessionKey,
        auth_url: authUrl,
        instructions: 'The user must visit auth_url to authorize with Strava. After they authorize, call check_auth with the session_key to verify.',
      };
    }

    case 'check_auth': {
      const tokens = await getTokens(env, args.session_key);
      if (tokens) {
        return { authenticated: true, athlete: tokens.athlete };
      }
      // Check if still pending
      const pending = await env.TOKENS.get(`pending:${args.session_key}`);
      if (pending) {
        return { authenticated: false, status: 'waiting', message: 'User has not yet completed authorization.' };
      }
      return { authenticated: false, status: 'expired', message: 'Session expired or invalid. Call start_auth for a new session.' };
    }

    case 'get_athlete': {
      return await stravaApi(env, args.session_key, '/athlete');
    }

    case 'get_activities': {
      const page = args.page || 1;
      const perPage = Math.min(args.per_page || 15, 50);
      return await stravaApi(env, args.session_key, `/athlete/activities?page=${page}&per_page=${perPage}`);
    }

    case 'get_activity': {
      return await stravaApi(env, args.session_key, `/activities/${args.activity_id}`);
    }

    case 'get_activity_streams': {
      const types = args.stream_types || 'time,distance,altitude,heartrate,watts,cadence,velocity_smooth';
      return await stravaApi(env, args.session_key, `/activities/${args.activity_id}/streams?keys=${types}&key_by_type=true`);
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}

// ── MCP Protocol Handler ──

async function handleMcpPost(request, env, url) {
  const body = await request.json();
  const { jsonrpc, id, method, params } = body;

  if (jsonrpc !== '2.0') {
    return jsonResp(rpcError(id, -32600, 'Invalid JSON-RPC version'), 400);
  }

  // Generate or retrieve session
  const sessionId = request.headers.get('Mcp-Session-Id') || crypto.randomUUID();
  const headers = { 'Mcp-Session-Id': sessionId };

  switch (method) {
    case 'initialize':
      return jsonResp(rpcResult(id, {
        protocolVersion: PROTOCOL_VERSION,
        serverInfo: SERVER_INFO,
        capabilities: CAPABILITIES,
      }), 200, headers);

    case 'notifications/initialized':
      return new Response(null, { status: 202, headers: { ...cors(), ...headers } });

    case 'tools/list':
      return jsonResp(rpcResult(id, { tools: TOOLS }), 200, headers);

    case 'tools/call': {
      const { name, arguments: toolArgs } = params || {};
      try {
        const result = await executeTool(name, toolArgs || {}, env, url);
        return jsonResp(rpcResult(id, {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        }), 200, headers);
      } catch (e) {
        return jsonResp(rpcResult(id, {
          content: [{ type: 'text', text: `Error: ${e.message}` }],
          isError: true,
        }), 200, headers);
      }
    }

    case 'ping':
      return jsonResp(rpcResult(id, {}), 200, headers);

    default:
      // Notifications we don't handle — accept silently
      if (!id) return new Response(null, { status: 202, headers: { ...cors(), ...headers } });
      return jsonResp(rpcError(id, -32601, `Method not found: ${method}`), 200, headers);
  }
}

function handleMcpGet(request) {
  // We don't support SSE streaming — return 405
  return new Response(null, { status: 405, headers: cors() });
}

// ── OAuth Routes (unchanged) ──

function handleAuthStart(url, env) {
  const state = url.searchParams.get('state');
  if (!state) return new Response('Missing state', { status: 400 });

  const params = new URLSearchParams({
    client_id: env.STRAVA_CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: SCOPES,
    state,
  });

  return Response.redirect(`${STRAVA_AUTH_URL}?${params}`, 302);
}

async function handleCallback(url, env) {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const error = url.searchParams.get('error');

  if (error || !code || !state) {
    return renderCallbackPage({ error: error || 'Missing code or state' });
  }

  const resp = await fetch(STRAVA_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.STRAVA_CLIENT_ID,
      client_secret: env.STRAVA_CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
    }),
  });

  const data = await resp.json();
  if (!resp.ok) return renderCallbackPage({ error: data.message || 'Token exchange failed' });

  const tokens = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at,
    athlete: data.athlete,
  };

  // Store by session key (30 day TTL)
  await env.TOKENS.put(`session:${state}`, JSON.stringify(tokens), { expirationTtl: 86400 * 30 });
  // Clean up pending marker
  await env.TOKENS.delete(`pending:${state}`);

  return renderCallbackPage({ ok: true, name: data.athlete?.firstname });
}

function renderCallbackPage(result) {
  const ok = !result.error;
  return new Response(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Strava Auth</title>
<style>
  body{font-family:-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;
       min-height:100vh;margin:0;background:#1a1a2e;color:#e2e8f0}
  .card{text-align:center;padding:2.5rem;background:#16213e;border-radius:16px;
        box-shadow:0 4px 24px rgba(0,0,0,0.3);max-width:380px}
  .icon{font-size:3rem;margin-bottom:1rem}
  h2{margin:0 0 0.5rem;color:${ok ? '#FC4C02' : '#ef4444'}}
  p{color:#94a3b8;margin:0.5rem 0}
</style></head>
<body><div class="card">
  <div class="icon">${ok ? '✅' : '❌'}</div>
  <h2>${ok ? `Connected${result.name ? ', ' + result.name : ''}!` : 'Authorization Failed'}</h2>
  <p>${ok ? 'You can close this tab and return to Claude.' : result.error}</p>
</div></body></html>`, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

async function handleRefresh(request, env) {
  const { refresh_token } = await request.json();
  if (!refresh_token) return jsonResp({ error: 'Missing refresh_token' }, 400);

  const resp = await fetch(STRAVA_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.STRAVA_CLIENT_ID,
      client_secret: env.STRAVA_CLIENT_SECRET,
      refresh_token,
      grant_type: 'refresh_token',
    }),
  });

  return jsonResp(await resp.json(), resp.ok ? 200 : resp.status);
}

// ── Router ──

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors() });
    }

    const url = new URL(request.url);

    // MCP endpoint
    if (url.pathname === '/mcp') {
      if (request.method === 'POST') return handleMcpPost(request, env, url);
      if (request.method === 'GET') return handleMcpGet(request);
      if (request.method === 'DELETE') return new Response(null, { status: 200, headers: cors() });
      return jsonResp({ error: 'Method not allowed' }, 405);
    }

    // OAuth routes
    if (url.pathname === '/auth/start') return handleAuthStart(url, env);
    if (url.pathname === '/auth/callback') return handleCallback(url, env);
    if (url.pathname === '/auth/refresh') {
      if (request.method !== 'POST') return jsonResp({ error: 'POST required' }, 405);
      return handleRefresh(request, env);
    }

    // Health
    if (url.pathname === '/health') return jsonResp({ ok: true, ts: Date.now() });

    return jsonResp({ error: 'Not found' }, 404);
  },
};
