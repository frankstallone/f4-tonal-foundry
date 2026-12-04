import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactCompiler: true,
  async headers() {
    return [
      {
        source: '/measurement.html',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'none'",
              'frame-ancestors https://tonal.frankstall.one',
              "style-src 'unsafe-inline'",
              "script-src 'unsafe-inline' https://www.googletagmanager.com",
              'connect-src https://*.google-analytics.com https://*.googletagmanager.com',
              'img-src https://*.google-analytics.com https://*.googletagmanager.com',
              "base-uri 'none'",
              "form-action 'none'",
            ].join('; '),
          },
        ],
      },
    ]
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
  },
}

export default nextConfig
