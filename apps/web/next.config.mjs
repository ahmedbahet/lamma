export default {
  poweredByHeader: false,
  // Invitation tokens are bearer credentials, including during local testing.
  logging: { incomingRequests: { ignore: [/^\/join(?:\/|$)/i] } },
  async rewrites() {
    const api =
      process.env.API_URL?.replace('://localhost:', '://127.0.0.1:') ?? 'http://127.0.0.1:4000';
    return [
      'auth',
      'profiles',
      'gallery',
      'media',
      'notifications',
      'realtime',
      'rooms',
      'social-rooms',
      'calls',
      'matches',
      'matchmaking',
      'competition',
      'economy',
      'payments',
      'friendships',
      'discover',
      'communities',
      'search',
      'chats',
      'stories',
      'home',
    ].map((name) => ({
      source: '/api/v1/' + name + '/:path*',
      destination: api + '/api/v1/' + name + '/:path*',
    }));
  },
  devIndicators: false,
  agentRules: false,
  experimental: { cpus: 2, agentUpgrade: false },
};
