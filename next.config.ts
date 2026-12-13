import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  allowedDevOrigins: [
    '*.usercontent.goog',
    '**.usercontent.goog',
    '*.scf.usercontent.goog',
    '**.scf.usercontent.goog',
    '*.googleusercontent.com',
    '**.googleusercontent.com',
    '*.run.app',
    '**.run.app',
    'ais-dev-3vbrz3pibndaxvbq3odgkr-450569887038.asia-northeast1.run.app',
    'ais-pre-3vbrz3pibndaxvbq3odgkr-450569887038.asia-northeast1.run.app',
  ],
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['pg', 'inngest', '@mastra/core'],
};

export default nextConfig;
