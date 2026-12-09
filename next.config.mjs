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
    optimizePackageImports: ['lucide-react', 'recharts'],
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
