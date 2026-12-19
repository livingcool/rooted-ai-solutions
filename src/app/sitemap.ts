import { MetadataRoute } from "next";
import { blogPosts } from "@/data/blogPosts";
import { LOCATION_DETAILS } from "@/data/locations";
import { PROBLEM_SOLUTIONS } from "@/data/problemSolutions";

const BASE_URL = "https://www.rootedai.co.in";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticRoutes = [
    "",
    "/solutions",
    "/services",
    "/services/mlaas",
    "/services/ai-agents",
    "/services/process-automation",
    "/services/web-solutions",
    "/services/nlp-systems",
    "/services/predictive-analytics",
    "/services/enterprise-security",
    "/services/outsourcing",
    "/services/ai-safety",
    "/rooted-inspect",
    "/ai-quality-inspection",
    "/computer-vision-development",
    "/machine-learning-solutions",
    "/ai-integration-deployment",
    "/industries/manufacturing",
    "/demonstrations",
    "/how-we-work",
    "/about",
    "/pricing",
    "/faq",
    "/blog",
    "/locations",
    "/careers",
    "/contact",
    "/privacy",
    "/terms",
  ].map((route) => ({
    url: `${BASE_URL}${route}`,
    lastModified: now,
    changeFrequency: (route === "" || route === "/solutions" || route === "/blog"
      ? "weekly"
      : "monthly") as "weekly" | "monthly",
    priority: route === "" ? 1.0 : route === "/solutions" || route === "/services" ? 0.9 : 0.8,
  }));

  const solutionRoutes = PROBLEM_SOLUTIONS.map((sol) => ({
    url: `${BASE_URL}/solutions/${sol.slug}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.9,
  }));

  const locationRoutes = Object.keys(LOCATION_DETAILS).map((city) => ({
    url: `${BASE_URL}/locations/${city}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: 0.85,
  }));

  const blogRoutes = blogPosts.map((post) => ({
    url: `${BASE_URL}/blog/${post.slug}`,
    lastModified: post.published_at ? new Date(post.published_at) : now,
    changeFrequency: "monthly" as const,
    priority: 0.75,
  }));

  return [...staticRoutes, ...solutionRoutes, ...locationRoutes, ...blogRoutes];
}
