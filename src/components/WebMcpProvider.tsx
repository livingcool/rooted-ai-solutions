"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useModal } from "@/context/ModalContext";
import { PROBLEM_SOLUTIONS } from "@/data/problemSolutions";
import { LOCATION_DETAILS } from "@/data/locations";
import { inspectionEnquirySchema } from "@/lib/validation/contact";

interface WebMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: {
    readOnlyHint?: boolean;
  };
  execute: (
    args: Record<string, unknown>,
    options?: { signal?: AbortSignal }
  ) => Promise<{ content: Array<{ type: "text"; text: string }>; isError?: boolean }>;
}

interface ModelContextLike {
  registerTool?: (
    tool: WebMcpToolDefinition,
    options?: { signal?: AbortSignal }
  ) => void | Promise<void>;
}

const ALLOWED_ROUTES = new Set([
  "/",
  "/rooted-inspect",
  "/ai-quality-inspection",
  "/computer-vision-development",
  "/machine-learning-solutions",
  "/ai-integration-deployment",
  "/industries/manufacturing",
  "/solutions",
  "/services",
  "/locations",
  "/demonstrations",
  "/how-we-work",
  "/about",
  "/blog",
  "/careers",
  "/contact",
  "/decision-making",
]);

function getModelContext(): ModelContextLike | null {
  if (typeof navigator !== "undefined") {
    const nav = navigator as Navigator & { modelContext?: ModelContextLike };
    if (nav.modelContext && typeof nav.modelContext.registerTool === "function") {
      return nav.modelContext;
    }
  }
  if (typeof document !== "undefined") {
    const doc = document as Document & { modelContext?: ModelContextLike };
    if (doc.modelContext && typeof doc.modelContext.registerTool === "function") {
      return doc.modelContext;
    }
  }
  return null;
}

export default function WebMcpProvider() {
  const router = useRouter();
  const { openLeadModal } = useModal();

  useEffect(() => {
    const modelContext = getModelContext();
    if (!modelContext?.registerTool) {
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;

    const tools: WebMcpToolDefinition[] = [
      {
        name: "search_solutions",
        description:
          "Search RootedAI's Software, Applied ML, AI Agents, and Industrial Computer Vision (Rooted Inspect) solution blueprints and regional hubs.",
        inputSchema: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "Keyword to search (e.g. 'fraud', 'CNC', 'RAG', 'Hosur').",
            },
            track: {
              type: "string",
              enum: ["Software & ML", "Industrial Vision"],
              description: "Optional track filter.",
            },
          },
        },
        annotations: { readOnlyHint: true },
        execute: async (args) => {
          const query = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
          const track = typeof args.track === "string" ? args.track : undefined;

          const solutions = PROBLEM_SOLUTIONS.filter((s) => {
            if (track && s.track !== track) return false;
            if (!query) return true;
            return (
              s.title.toLowerCase().includes(query) ||
              s.summary.toLowerCase().includes(query) ||
              s.keywords.some((k) => k.toLowerCase().includes(query))
            );
          }).map((s) => ({
            slug: s.slug,
            track: s.track,
            title: s.title,
            summary: s.summary,
            url: `/solutions/${s.slug}`,
          }));

          const locations = Object.entries(LOCATION_DETAILS)
            .filter(([slug, loc]) => {
              if (!query) return true;
              return (
                slug.includes(query) ||
                loc.city.toLowerCase().includes(query) ||
                loc.state.toLowerCase().includes(query)
              );
            })
            .map(([slug, loc]) => ({
              city: loc.city,
              state: loc.state,
              url: `/locations/${slug}`,
            }));

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify({ solutions, locations }, null, 2),
              },
            ],
          };
        },
      },
      {
        name: "navigate_to_page",
        description: "Navigate the browser to a RootedAI page path (for example /solutions, /rooted-inspect, or /contact).",
        inputSchema: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "Relative site path starting with /",
            },
          },
          required: ["path"],
        },
        execute: async (args) => {
          const rawPath = typeof args.path === "string" ? args.path.trim() : "";
          const isValidDynamic =
            rawPath.startsWith("/solutions/") ||
            rawPath.startsWith("/locations/") ||
            rawPath.startsWith("/blog/") ||
            rawPath.startsWith("/services/");

          if (!ALLOWED_ROUTES.has(rawPath) && !isValidDynamic) {
            return {
              isError: true,
              content: [{ type: "text", text: `Unsupported route path: ${rawPath}` }],
            };
          }

          router.push(rawPath);
          return {
            content: [{ type: "text", text: `Navigated to ${rawPath}` }],
          };
        },
      },
      {
        name: "open_enquiry_modal",
        description: "Open RootedAI's interactive project & visual inspection enquiry modal for the user.",
        inputSchema: {
          type: "object",
          properties: {},
        },
        execute: async () => {
          openLeadModal();
          return {
            content: [{ type: "text", text: "Opened RootedAI enquiry modal." }],
          };
        },
      },
      {
        name: "submit_enquiry",
        description: "Submit a validated B2B project or visual inspection enquiry directly to POST /api/contact (requires consent: true).",
        inputSchema: {
          type: "object",
          required: [
            "fullName",
            "companyName",
            "businessEmail",
            "phone",
            "industry",
            "componentManufactured",
            "currentInspectionMethod",
            "inspectionChallenge",
            "expectedRequirement",
            "consent",
          ],
          properties: {
            fullName: { type: "string" },
            companyName: { type: "string" },
            businessEmail: { type: "string" },
            phone: { type: "string" },
            industry: { type: "string" },
            componentManufactured: { type: "string" },
            currentInspectionMethod: { type: "string" },
            inspectionChallenge: { type: "string" },
            expectedRequirement: { type: "string" },
            deploymentPreference: { type: "string" },
            consent: { type: "boolean" },
          },
        },
        execute: async (args, options) => {
          const parsed = inspectionEnquirySchema.safeParse(args);
          if (!parsed.success) {
            return {
              isError: true,
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    error: "Validation failed",
                    details: parsed.error.flatten().fieldErrors,
                  }),
                },
              ],
            };
          }

          const res = await fetch("/api/contact", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(parsed.data),
            signal: options?.signal,
          });
          const body = await res.text();
          return {
            isError: !res.ok,
            content: [{ type: "text", text: body }],
          };
        },
      },
    ];

    for (const tool of tools) {
      try {
        void Promise.resolve(modelContext.registerTool(tool, { signal })).catch((error) => {
          console.error(`[WebMCP] Failed to register tool ${tool.name}:`, error);
        });
      } catch (error) {
        console.error(`[WebMCP] Error registering tool ${tool.name}:`, error);
      }
    }

    return () => {
      controller.abort();
    };
  }, [router, openLeadModal]);

  return null;
}
