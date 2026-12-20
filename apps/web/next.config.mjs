export default {
  poweredByHeader: false,
  // Keep invitation tokens and private dating paths out of development request logs.
  logging: {
    incomingRequests: { ignore: [/^\/join(?:\/|$)/i, /^\/(?:api\/v1\/)?dating(?:\/|$)/i] },
  },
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
      'dating',
      'friendships',
      'discover',
      'communities',
      'search',
      'chats',
      'stories',
      'home',
      'settings',
      'support',
      'moderation',
    ].map((name) => ({
      source: '/api/v1/' + name + '/:path*',
      destination: api + '/api/v1/' + name + '/:path*',
    }));
  },
  devIndicators: false,
  agentRules: false,
  experimental: { cpus: 2, agentUpgrade: false },
};
