/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Native renderers for card art: loaded from node_modules at runtime, never bundled.
    serverComponentsExternalPackages: ['@napi-rs/canvas', 'sharp'],
  },
  async redirects() {
    return [
      // The race page moved; old links, shared posts and sent notifications still land.
      { source: '/season', destination: '/cardanathon', permanent: true },
      // The Scoreboard became the Hall of Fame (Jason, 2026-11-27). Filters in the query string carry over.
      { source: '/scoreboard', destination: '/hall-of-fame', permanent: true },
      // Parties were retired (Jason, 2026-12-04); card art colours now come from each DRep's own palette and votes.
      { source: '/parties', destination: '/methodology#card-art', permanent: false },
    ];
  },
};

export default nextConfig;
