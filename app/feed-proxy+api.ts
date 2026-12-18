const MAX_RESPONSE_CHARS = 2_000_000;

function isPrivateAddress(hostname: string) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (host.includes(':')) return true;

  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [first, second] = parts;
  return first === 0 || first === 10 || first === 127 || first >= 224 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    (first === 198 && (second === 18 || second === 19));
}

export async function GET(request: Request) {
  const target = new URL(request.url).searchParams.get('url');
  if (!target) return Response.json({ error: 'A feed URL is required.' }, { status: 400 });

  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return Response.json({ error: 'The feed URL is invalid.' }, { status: 400 });
  }

  if (url.protocol !== 'https:' || url.username || url.password || isPrivateAddress(url.hostname)) {
    return Response.json({ error: 'Only public HTTPS feed URLs are supported.' }, { status: 400 });
  }

  try {
    const upstream = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!upstream.ok) return Response.json({ error: 'The feed returned an error.' }, { status: 502 });
    const text = await upstream.text();
    if (text.length > MAX_RESPONSE_CHARS) return Response.json({ error: 'The feed response is too large.' }, { status: 413 });
    return new Response(text, {
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch {
    return Response.json({ error: 'The feed could not be reached.' }, { status: 502 });
  }
}
