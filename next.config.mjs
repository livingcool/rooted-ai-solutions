/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  optimizeFonts: false,
  transpilePackages: ['three', 'gsap', '@gsap/react', 'lenis'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts', 'framer-motion'],
    serverComponentsExternalPackages: ['pdf-parse', 'pdfjs-dist'],
    outputFileTracingIncludes: {
      '/api/admin/hiring/analyze-resume': [
        './node_modules/pdf-parse/dist/pdf-parse/cjs/pdf.worker.mjs',
      ],
    },
  },
  async headers() {
    const cspHeader = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://www.google.com https://www.gstatic.com https://static.cloudflareinsights.com https://assets.calendly.com https://va.vercel-scripts.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://assets.calendly.com",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://stats.g.doubleclick.net https://www.googletagmanager.com https://vitals.vercel-insights.com https://static.cloudflareinsights.com https://calendly.com https://www.google.com",
      "frame-src 'self' https://*.supabase.co https://www.google.com https://calendly.com https://www.googletagmanager.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
      "upgrade-insecure-requests",
    ].join("; ");

    return [
      {
        source: '/',
        headers: [
          {
            key: 'Link',
            value:
              '</.well-known/api-catalog>; rel="api-catalog", </openapi.json>; rel="service-desc", </llms.txt>; rel="service-doc", </ai-actions.json>; rel="describedby"',
          },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Content-Security-Policy',
            value: cspHeader,
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/products',
        destination: '/rooted-inspect',
        permanent: true,
      },
      {
        source: '/pricing',
        destination: '/how-we-work',
        permanent: true,
      },
      {
        source: '/case-studies',
        destination: '/demonstrations',
        permanent: true,
      },
      {
        source: '/impact',
        destination: '/demonstrations',
        permanent: true,
      },
      {
        source: '/company-profile',
        destination: '/about',
        permanent: true,
      },
      {
        source: '/services',
        destination: '/ai-quality-inspection',
        permanent: true,
      },
      {
        source: '/services/mlaas',
        destination: '/machine-learning-solutions',
        permanent: true,
      },
      {
        source: '/services/process-automation',
        destination: '/ai-integration-deployment',
        permanent: true,
      },
      {
        source: '/services/ProcessAutomation',
        destination: '/ai-integration-deployment',
        permanent: true,
      },
      {
        source: '/services/enterprise-security',
        destination: '/ai-integration-deployment',
        permanent: true,
      },
      {
        source: '/services/EnterpriseSecurity',
        destination: '/ai-integration-deployment',
        permanent: true,
      },
      {
        source: '/services/ai-safety',
        destination: '/how-we-work',
        permanent: true,
      },
      {
        source: '/services/custom-software',
        destination: '/ai-quality-inspection',
        permanent: true,
      },
      {
        source: '/services/CustomSoftware',
        destination: '/ai-quality-inspection',
        permanent: true,
      },
      {
        source: '/services/web-solutions',
        destination: '/ai-quality-inspection',
        permanent: true,
      },
      {
        source: '/services/app-development',
        destination: '/ai-integration-deployment',
        permanent: true,
      },
      {
        source: '/services/outsourcing',
        destination: '/ai-integration-deployment',
        permanent: true,
      },
      {
        source: '/services/predictive-analytics',
        destination: '/rooted-inspect',
        permanent: true,
      },
      {
        source: '/services/:slug',
        destination: '/computer-vision-development',
        permanent: true,
      },
      {
        source: '/coimbatore',
        destination: '/locations/hosur',
        permanent: true,
      },
      {
        source: '/bangalore',
        destination: '/locations/hosur',
        permanent: true,
      },
      {
        source: '/chennai',
        destination: '/locations/hosur',
        permanent: true,
      },
      {
        source: '/locations/coimbatore',
        destination: '/locations/hosur',
        permanent: true,
      },
      {
        source: '/locations/bangalore',
        destination: '/locations/hosur',
        permanent: true,
      },
      {
        source: '/locations/chennai',
        destination: '/locations/hosur',
        permanent: true,
      },
      {
        source: '/hosur',
        destination: '/locations/hosur',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
