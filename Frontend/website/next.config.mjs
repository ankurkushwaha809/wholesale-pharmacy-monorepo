import path from 'path';
import { fileURLToPath } from 'url';

/** @type {import('next').NextConfig} */
function toBaseWithoutApi(urlString) {
  if (!urlString || typeof urlString !== 'string') return null;
  try {
    const url = new URL(urlString.trim());
    url.pathname = url.pathname.replace(/\/api\/?$/, '/');
    return url;
  } catch {
    return null;
  }
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(__dirname, '../..');

function buildRemotePatterns() {
  const candidates = [
    process.env.NEXT_PUBLIC_UPLOAD_BASE,
    process.env.NEXT_PUBLIC_API_URL,
    'https://kuremediakbackend.duckdns.org',
    'http://localhost:5000',
  ];

  const seen = new Set();
  const patterns = [];

  for (const item of candidates) {
    const url = toBaseWithoutApi(item);
    if (!url) continue;

    const protocol = url.protocol.replace(':', '');
    const hostname = url.hostname;
    const port = url.port || undefined;
    const key = `${protocol}://${hostname}:${port || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);

    patterns.push({
      protocol,
      hostname,
      ...(port ? { port } : {}),
      pathname: '/uploads/**',
    });
  }

  return patterns;
}

const nextConfig = {
  turbopack: {
    root: workspaceRoot,
  },
  images: {
    remotePatterns: buildRemotePatterns(),
  },
  async redirects() {
    return [
      {
        source: '/app',
        destination: 'https://play.google.com/store/apps/details?id=com.digimese.kuremedi',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
