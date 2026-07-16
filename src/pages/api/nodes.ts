import type { APIRoute } from 'astro';

const SITE_ID = '9310dd23-df67-4b9d-8bc2-b4a2d743c1c8';

export const POST: APIRoute = async ({ request, cookies }) => {
  if (!cookies.get('_wixAT')?.value) {
    return new Response(JSON.stringify({ error: 'Sign in to add memories' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  let body: any;
  try { body = await request.json(); }
  catch { return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400, headers: { 'Content-Type': 'application/json' } }); }

  const { label, lat, lng, year, title, description, persona, nodeType } = body;
  if (!label || lat == null || lng == null || !year || !title) {
    return new Response(JSON.stringify({ error: 'Missing required fields: label, lat, lng, year, title' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const CLIENT_ID = import.meta.env.WIX_CLIENT_ID ?? 'a81fd3ba-3cdb-4ed8-bc62-5118da1e2f69';
  const CLIENT_SECRET = import.meta.env.WIX_CLIENT_SECRET ?? '';

  // Get an app-level admin token via client credentials
  let adminToken = '';
  if (CLIENT_SECRET) {
    try {
      const tokenRes = await fetch('https://www.wixapis.com/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: CLIENT_ID, clientSecret: CLIENT_SECRET, grantType: 'client_credentials' }),
      });
      const td = await tokenRes.json() as any;
      adminToken = td.access_token ?? '';
    } catch { /* fall through to member token */ }
  }

  // Fallback: try the member's own token (works if collection allows SITE_MEMBER insert)
  const authToken = adminToken || cookies.get('_wixAT')!.value;

  const insertRes = await fetch('https://www.wixapis.com/wix-data/v2/items', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`,
      'wix-site-id': SITE_ID,
    },
    body: JSON.stringify({
      dataCollectionId: 'FamilyNodes',
      dataItem: {
        data: {
          label: String(label),
          lat: Number(lat),
          lng: Number(lng),
          year: Number(year),
          title: String(title),
          description: String(description ?? ''),
          persona: String(persona ?? 'historian'),
          nodeType: String(nodeType ?? 'milestone'),
          color: nodeType === 'ancestor' ? '#c9a96e' : nodeType === 'family' ? '#8b6914' : '#6b8dd6',
          memberEmail: cookies.get('_wixEmail')?.value ?? '',
          locked: false,
        },
      },
    }),
  });

  const result = await insertRes.json() as any;
  if (!insertRes.ok) {
    return new Response(JSON.stringify({ error: 'Insert failed', details: result }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ ok: true, id: result.dataItem?.id ?? '' }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
};
