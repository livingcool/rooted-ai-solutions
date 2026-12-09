export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover_image?: string;
  coverImage?: string;
  published_at?: string;
  date?: string;
  read_time?: string;
  readTime?: string;
  author: string;
  author_role?: string;
  author_linkedin?: string;
  category: string;
  content: string;
  cta_title?: string;
  cta_description?: string;
  cta_button_text?: string;
  cta_link?: string;
}

export const blogPosts: BlogPost[] = [
  {
    id: "visual-inspection-manual-vs-ai",
    slug: "manual-visual-inspection-vs-ai-camera-inspection-in-manufacturing",
    title: "Manual Visual Inspection vs. AI Camera Inspection in Manufacturing",
    excerpt:
      "Why factories are pairing quality inspectors with camera-based AI screening to spot scratches, dents, and missing parts more consistently across shifts.",
    cover_image: "/og-image.png",
    published_at: "2026-12-01T09:00:00.000Z",
    date: "2026-12-01",
    read_time: "5 min read",
    readTime: "5 min read",
    author: "RootedAI Engineering",
    author_role: "Computer Vision Team",
    category: "Visual Inspection",
    content: `
      <p class="text-lg leading-relaxed mb-6">In many manufacturing plants, finished or semi-finished parts are still checked one by one by human inspectors. While experienced operators know their products deeply, long shifts, repetitive checks, and changing factory lighting make it hard to catch every small defect consistently.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Where Manual Checking Struggles</h2>
      <p class="mb-5">Fine scratches on machined steel, small dents on stamped brackets, or a missing screw on an assembly can easily slip past when hundreds or thousands of parts pass a station each shift. Even when defects are caught, paper tally sheets rarely show photos or clear patterns over time.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">How Cameras and AI Assist Quality Teams</h2>
      <p class="mb-5">An AI visual inspection system does not replace quality managers or experienced inspectors. Instead, a camera takes a clear photo of each part, highlights suspected problem areas on screen, and lets your team verify or override flagged parts quickly.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Starting Practically with a Pilot</h2>
      <p class="mb-5">The safest way to evaluate camera inspection is to start with one part family and clearly defined defect types, test real samples under proper lighting, and review results with your quality team before scaling.</p>
    `,
    cta_title: "Have a Visual Inspection Bottleneck?",
    cta_description:
      "Tell us what components you make and what defects your team checks today.",
    cta_button_text: "Discuss Your Inspection Needs",
    cta_link: "/contact",
  },
  {
    id: "suitability-ai-defect-detection",
    slug: "how-to-know-if-your-product-is-suitable-for-ai-defect-detection",
    title: "How to Know If Your Product Is Suitable for AI Defect Detection",
    excerpt:
      "A plain-English checklist of what determines whether a camera and AI model can reliably spot defects on your machined, molded, or assembled parts.",
    cover_image: "/og-image.png",
    published_at: "2026-12-03T09:00:00.000Z",
    date: "2026-12-03",
    read_time: "4 min read",
    readTime: "4 min read",
    author: "RootedAI Engineering",
    author_role: "Computer Vision Team",
    category: "Feasibility Guide",
    content: `
      <p class="text-lg leading-relaxed mb-6">Not every manufacturing defect can be detected using the same camera or AI model. Before building any software, checking feasibility saves time and prevents unrealistic expectations.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">1. Can the Defect Be Seen Clearly in a Photo?</h2>
      <p class="mb-5">If a defect is clearly visible under proper camera resolution and lighting without physically touching or cutting the part, computer vision is usually a good candidate.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">2. Lighting and Surface Reflections</h2>
      <p class="mb-5">Shiny CNC-machined steel and dark plastic moldings behave very differently under factory lights. Proper camera angles and controlled LED lighting often matter just as much as the AI model itself.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">3. Sample Availability and Review Rules</h2>
      <p class="mb-5">Having real examples of both acceptable parts and defective parts lets engineering teams test detection behavior honestly and tune when a part should be marked Pass, Review, or Defect.</p>
    `,
    cta_title: "Check Sample Feasibility",
    cta_description:
      "Share your part type and inspection challenge with our team in Hosur or remotely.",
    cta_button_text: "Request Feasibility Discussion",
    cta_link: "/contact",
  },
  {
    id: "spotting-scratches-dents-missing-parts",
    slug: "using-cameras-and-ai-to-spot-scratches-dents-and-missing-parts",
    title: "Using Cameras and AI to Spot Scratches, Dents, and Missing Parts",
    excerpt:
      "How automotive, CNC machining, plastic moulding, and metal fabrication plants apply task-specific visual checks at the inspection station.",
    cover_image: "/og-image.png",
    published_at: "2026-12-05T09:00:00.000Z",
    date: "2026-12-05",
    read_time: "5 min read",
    readTime: "5 min read",
    author: "RootedAI Engineering",
    author_role: "Computer Vision Team",
    category: "Applications",
    content: `
      <p class="text-lg leading-relaxed mb-6">Manufacturers rarely face just one type of quality issue. Depending on the process, inspection stations typically look for surface damage, missing components, or assembly alignment errors.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Surface Scratches, Dents &amp; Cracks</h2>
      <p class="mb-5">On machined metal parts and stamped brackets, directional lighting brings out scratches, edge burrs, and dents so visual inspection software can highlight the exact defect location.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Missing Components &amp; Assembly Verification</h2>
      <p class="mb-5">For multi-part assemblies, overhead cameras verify that every required screw, clip, seal, or fastener is present and fitted properly before the unit moves to packing.</p>
      <h2 class="text-2xl font-bold mt-8 mb-4">Turning Checks Into Quality Records</h2>
      <p class="mb-5">Storing flagged images alongside pass/defect logs gives plant and quality managers clear visibility into recurring defect patterns across batches.</p>
    `,
    cta_title: "Explore Rooted Inspect",
    cta_description:
      "See how Rooted Inspect organizes camera capture, defect highlights, and human review.",
    cta_button_text: "Explore Rooted Inspect",
    cta_link: "/rooted-inspect",
  },
];
