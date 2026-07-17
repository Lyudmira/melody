import nextPWA from '@ducanh2912/next-pwa';

const withPWA = nextPWA({
  dest: 'public',
  disable: process.env.NODE_ENV !== 'production',
  register: true,
  workboxOptions: { skipWaiting: true },
});

export default withPWA({
  output: process.env.DOCKER === 'true' ? 'standalone' : undefined,
  experimental: { serverComponentsExternalPackages: ['better-sqlite3'] },
  reactStrictMode: true,
});
