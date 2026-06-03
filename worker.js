// ── Roster Proxy Worker ───────────────────────────────────────────────────────
// Deploy this to Cloudflare Workers.
// Set these environment variables in your Worker settings:
//   GH_TOKEN  → your GitHub fine-grained token (Contents: read/write)
//   GH_USER   → alemcanales
//   GH_REPO   → roster-tracker

const CORS = {
  'Access-Control-Allow-Origin':   '*',
  'Access-Control-Allow-Methods':  'GET, PUT, OPTIONS',
  'Access-Control-Allow-Headers':  'Content-Type',
  'Access-Control-Expose-Headers': 'X-File-SHA',
};

export default {
  async fetch(request, env) {

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS });
    }

    const GH_API = `https://api.github.com/repos/${env.GH_USER}/${env.GH_REPO}/contents/data.json`;
    const headers = {
      Authorization: `token ${env.GH_TOKEN}`,
      Accept:        'application/vnd.github.v3+json',
      'User-Agent':  'roster-proxy',
      'Content-Type': 'application/json',
    };

    // ── GET  →  fetch data.json from GitHub ──────────────────────────────────
    if (request.method === 'GET') {
      const res  = await fetch(GH_API, { headers });
      const json = await res.json();

      if (!res.ok) {
        return new Response(JSON.stringify({ error: json.message }), {
          status: res.status, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
      }

      // Decode base64 content and return raw JSON
      const content = atob(json.content.replace(/\n/g, ''));
      return new Response(content, {
        headers: { ...CORS, 'Content-Type': 'application/json', 'X-File-SHA': json.sha }
      });
    }

    // ── PUT  →  save data.json to GitHub ─────────────────────────────────────
    if (request.method === 'PUT') {
      const body = await request.json();

      // Must include sha + data
      if (!body.sha || !body.data) {
        return new Response(JSON.stringify({ error: 'Missing sha or data' }), {
          status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
      }

      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(body.data, null, 2))));
      const payload = {
        message: `📋 Roster update — ${new Date().toISOString()}`,
        content: encoded,
        sha:     body.sha,
      };

      const res  = await fetch(GH_API, { method: 'PUT', headers, body: JSON.stringify(payload) });
      const json = await res.json();

      if (!res.ok) {
        return new Response(JSON.stringify({ error: json.message }), {
          status: res.status, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
      }

      return new Response(JSON.stringify({ sha: json.content.sha }), {
        headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    return new Response('Method not allowed', { status: 405, headers: CORS });
  }
};
