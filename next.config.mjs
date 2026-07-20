import nextPWA, { runtimeCaching as defaultRuntimeCaching } from '@ducanh2912/next-pwa';

const withPWA = nextPWA({
  dest: 'public',
  disable: process.env.NODE_ENV !== 'production',
  register: true,
  workboxOptions: {
    runtimeCaching: [
      { urlPattern: ({ sameOrigin, url }) => sameOrigin && (url.pathname.startsWith('/api/v1/') || url.pathname.startsWith('/api/auth/')), handler: 'NetworkOnly', method: 'GET' },
      ...defaultRuntimeCaching,
    ],
    skipWaiting: true,
  },
});

export default withPWA({
  output: process.env.DOCKER === 'true' ? 'standalone' : undefined,
  reactStrictMode: true,
});
