export default {
  poweredByHeader: false,
  async rewrites() {
    const api =
      process.env.API_URL?.replace('://localhost:', '://127.0.0.1:') ?? 'http://127.0.0.1:4000';
    return [{ source: '/api/v1/auth/:path*', destination: api + '/api/v1/auth/:path*' }];
  },
  devIndicators: false,
  agentRules: false,
  experimental: { cpus: 2, agentUpgrade: false },
};
