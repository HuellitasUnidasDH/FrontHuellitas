// Serverless Function en Vercel para generar sitemap.xml dinámico
// Incluye las rutas públicas estáticas y las fichas públicas de adopciones y reportes.

const BACKEND_API_URL = (
  process.env.BACKEND_API_URL || 'https://backhuellitas-8w42.onrender.com/api/v1'
).replace(/\/+$/, '');
const DEFAULT_PUBLIC_ORIGIN = (
  process.env.PUBLIC_SITE_URL || 'https://huellitas-sand.vercel.app'
).replace(/\/+$/, '');
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_PUBLIC_HOSTS = new Set([
  'huellitas-unidas-dh.vercel.app',
  'huellitas-sand.vercel.app',
  'localhost',
  '127.0.0.1',
]);

try {
  const defaultHost = new URL(DEFAULT_PUBLIC_ORIGIN).hostname.toLowerCase();
  if (defaultHost) {
    ALLOWED_PUBLIC_HOSTS.add(defaultHost);
  }
} catch {
  // Keep built-in allowlist if DEFAULT_PUBLIC_ORIGIN is malformed.
}

const STATIC_ROUTES = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/adopciones', changefreq: 'daily', priority: '0.9' },
  { path: '/perdidas', changefreq: 'daily', priority: '0.9' },
  { path: '/mapa', changefreq: 'daily', priority: '0.8' },
  { path: '/aliados', changefreq: 'weekly', priority: '0.7' },
  { path: '/nosotros', changefreq: 'monthly', priority: '0.6' },
];

function resolveSafeOrigin(req) {
  const rawHostHeader = String(
    (req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || '',
  )
    .split(',')[0]
    .trim();
  const hostWithoutPort = rawHostHeader.split(':')[0].toLowerCase();
  const isTrustedHost = ALLOWED_PUBLIC_HOSTS.has(hostWithoutPort);

  if (isTrustedHost && /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHostHeader)) {
    const protocol =
      hostWithoutPort === 'localhost' || hostWithoutPort === '127.0.0.1'
        ? 'http'
        : 'https';
    return `${protocol}://${rawHostHeader}`;
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toValidLastmod(rawDate) {
  if (!rawDate) return null;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function extractItems(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.data)) return payload.data;
  return [];
}

async function fetchJsonWithTimeout(url) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

function buildUrlXml(entry) {
  const parts = [
    '  <url>',
    `    <loc>${escapeXml(entry.loc)}</loc>`,
  ];
  if (entry.lastmod) {
    parts.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
  }
  if (entry.changefreq) {
    parts.push(`    <changefreq>${escapeXml(entry.changefreq)}</changefreq>`);
  }
  if (entry.priority) {
    parts.push(`    <priority>${escapeXml(entry.priority)}</priority>`);
  }
  parts.push('  </url>');
  return parts.join('\n');
}

module.exports = async function handler(req, res) {
  res.setHeader('Vary', 'Host, X-Forwarded-Host');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader(
    'Cache-Control',
    'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400',
  );

  const origin = resolveSafeOrigin(req);
  const urlMap = new Map();

  for (const route of STATIC_ROUTES) {
    const loc = `${origin}${route.path}`;
    urlMap.set(loc, {
      loc,
      lastmod: null,
      changefreq: route.changefreq,
      priority: route.priority,
    });
  }

  try {
    const [petsResult, lostResult] = await Promise.allSettled([
      fetchJsonWithTimeout(`${BACKEND_API_URL}/pets/public/catalog?limit=150`),
      fetchJsonWithTimeout(`${BACKEND_API_URL}/lost-pets?limit=150`),
    ]);

    if (petsResult.status === 'fulfilled') {
      const pets = extractItems(petsResult.value);
      for (const pet of pets) {
        if (!pet || typeof pet.id !== 'string' || !UUID_REGEX.test(pet.id)) continue;
        if (pet.status === 'NO_EN_ADOPCION') continue;
        const loc = `${origin}/adopciones/${pet.id}`;
        if (!urlMap.has(loc)) {
          const isResolved =
            pet.status === 'ADOPTADA' || pet.status === 'EN_SEGUIMIENTO';
          urlMap.set(loc, {
            loc,
            lastmod: toValidLastmod(pet.updatedAt || pet.createdAt),
            changefreq: 'daily',
            priority: isResolved ? '0.5' : '0.8',
          });
        }
      }
    }

    if (lostResult.status === 'fulfilled') {
      const reports = extractItems(lostResult.value);
      for (const report of reports) {
        if (!report || typeof report.id !== 'string' || !UUID_REGEX.test(report.id)) {
          continue;
        }
        const loc = `${origin}/publicacion/${report.id}`;
        if (!urlMap.has(loc)) {
          const isResolved =
            report.status === 'REENCONTRADA' || report.status === 'CERRADO';
          urlMap.set(loc, {
            loc,
            lastmod: toValidLastmod(report.updatedAt || report.createdAt),
            changefreq: 'daily',
            priority: isResolved ? '0.5' : '0.8',
          });
        }
      }
    }
  } catch {
    // Si el backend no responde o está en cold start, devolvemos igualmente las rutas estáticas.
  }

  const urlsXml = Array.from(urlMap.values()).map(buildUrlXml).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlsXml}
</urlset>
`;

  return res.status(200).send(xml);
};
