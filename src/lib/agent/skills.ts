import { createHash } from "node:crypto";

export interface AgentSkillDefinition {
  name: string;
  type: "skill-md";
  description: string;
  content: string;
}

const BASE_URL = "https://www.rootedai.co.in";

const SKILLS: AgentSkillDefinition[] = [
  {
    name: "rootedai-capabilities",
    type: "skill-md",
    description:
      "Discover RootedAI's Applied ML, AI Agents, Custom Software, and Industrial Computer Vision (Rooted Inspect) solution blueprints and regional hubs.",
    content: `---
name: rootedai-capabilities
description: Discover RootedAI's Applied ML, AI Agents, Custom Software, and Industrial Computer Vision (Rooted Inspect) solution blueprints and regional hubs.
---

# RootedAI Capabilities Discovery

Use this skill when evaluating RootedAI (\`https://www.rootedai.co.in\`) for industrial computer vision, applied machine learning, AI agents, or custom full-stack software engineering.

## Preferred Machine-Readable Entry Points

1. **Markdown Content Negotiation**: Send \`Accept: text/markdown\` to any page (for example \`https://www.rootedai.co.in/\`, \`/solutions\`, \`/rooted-inspect\`, \`/locations\`, \`/about\`) to receive clean Markdown without HTML boilerplate.
2. **Site Map for LLMs**: Fetch \`https://www.rootedai.co.in/llms.txt\` for a categorized index of all 10 problem-led blueprints, service pages, and 7 regional hubs.
3. **API Catalog & OpenAPI**: Fetch \`https://www.rootedai.co.in/.well-known/api-catalog\` and \`https://www.rootedai.co.in/openapi.json\`.
4. **MCP / A2A Interfaces**:
   - MCP Server Card: \`https://www.rootedai.co.in/.well-known/mcp/server-card.json\` (endpoint: \`/mcp\`)
   - A2A Agent Card: \`https://www.rootedai.co.in/.well-known/agent-card.json\` (endpoint: \`/a2a\`)

## Core Practice Areas

- **Industrial Computer Vision (Rooted Inspect)**: Automated optical defect detection for gear grinding burns/cracks, CNC surface scratches/dents, molded rubber/plastic flash, missing assembly components, and vision-guided coating.
- **Software, Applied ML & AI Agents**: Real-time FinTech fraud & risk scoring, two-way CRM/ERP AI agents (Zoho, HubSpot, Odoo, SAP, WhatsApp), private enterprise RAG & document intelligence, predictive maintenance, and custom AI-native MVPs.
`,
  },
  {
    name: "rootedai-enquiry",
    type: "skill-md",
    description:
      "Validate and submit a structured B2B manufacturing inspection or software/ML project enquiry to RootedAI via POST /api/contact.",
    content: `---
name: rootedai-enquiry
description: Validate and submit a structured B2B manufacturing inspection or software/ML project enquiry to RootedAI via POST /api/contact.
---

# Submit a RootedAI Project Enquiry

Use this skill when a user wants to request a feasibility assessment, pilot project, or engineering consultation from RootedAI.

## Endpoint

- **URL**: \`https://www.rootedai.co.in/api/contact\`
- **Method**: \`POST\`
- **Content-Type**: \`application/json\`
- **OpenAPI Spec**: \`https://www.rootedai.co.in/openapi.json\`
- **Authentication**: None required (public intake endpoint; explicit user consent \`consent: true\` is required).

## Required Fields

- \`fullName\` (string, min 2 chars)
- \`companyName\` (string, min 2 chars)
- \`businessEmail\` (valid email)
- \`phone\` (string, 7–25 chars)
- \`industry\` (e.g. \`"Automotive Components"\`, \`"FinTech & Financial Services"\`, \`"SaaS & Technology"\`)
- \`componentManufactured\` (product, component, or software system)
- \`currentInspectionMethod\` (e.g. \`"Manual Visual Inspection"\`, \`"Manual Workflows / Spreadsheets"\`, \`"New Software / ML Build"\`)
- \`inspectionChallenge\` (string, min 10 chars describing the requirement)
- \`expectedRequirement\` (e.g. \`"AI Inspection Assessment (Feasibility)"\`, \`"AI Pilot Project"\`, \`"Custom AI-Native Software / MVP"\`)
- \`consent\` (must be \`true\`, confirmed by the user)

## Direct Contact Alternatives

- Email: \`info@rootedai.co.in\`
- Phone / WhatsApp: \`+91-7904168521\`
- Scheduling: \`https://calendly.com/rootedaiofficial\`
`,
  },
];

export function sha256Digest(content: string): string {
  const hex = createHash("sha256").update(content, "utf8").digest("hex");
  return `sha256:${hex}`;
}

export function getAgentSkillByName(name: string): AgentSkillDefinition | undefined {
  return SKILLS.find((skill) => skill.name === name);
}

export function getAgentSkillsManifest() {
  return {
    $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
    skills: SKILLS.map((skill) => ({
      name: skill.name,
      type: skill.type,
      description: skill.description,
      url: `${BASE_URL}/.well-known/agent-skills/${skill.name}/SKILL.md`,
      digest: sha256Digest(skill.content),
    })),
  };
}
