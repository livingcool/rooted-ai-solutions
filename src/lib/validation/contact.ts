import { z } from "zod";

export const INDUSTRY_OPTIONS = [
  "Automotive Components",
  "Metal Fabrication & Machining",
  "Plastic Component Manufacturing",
  "Electronics & Electrical Manufacturing",
  "Industrial Equipment Manufacturing",
  "Precision Engineering",
  "Other Manufacturing",
  "FinTech & Financial Services",
  "SaaS & Technology",
  "Real Estate & PropTech",
  "Healthcare & EdTech",
  "E-Commerce & Retail",
  "Other Business / Startup",
] as const;

export const CURRENT_INSPECTION_METHODS = [
  "Manual Visual Inspection",
  "Sampling / Gauge Checks",
  "Existing Vision / Camera System",
  "No Formal Visual Inspection Process",
  "Manual Workflows / Spreadsheets",
  "New Software / ML Build",
  "Other",
] as const;

export const PROJECT_REQUIREMENTS = [
  "AI Inspection Assessment (Feasibility)",
  "AI Pilot Project",
  "Production Implementation",
  "Custom ML Model / Predictive Analytics",
  "AI Agents & CRM/ERP Automation",
  "Custom AI-Native Software / MVP",
  "Managed AI Support",
  "Exploring Options",
] as const;

export const DEPLOYMENT_PREFERENCES = [
  "Existing inspection station",
  "New AI inspection station",
  "Not sure — need guidance",
] as const;

export const inspectionEnquirySchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name"),
  companyName: z.string().trim().min(2, "Please enter your company name"),
  businessEmail: z.string().trim().email("Please enter a valid business email"),
  phone: z
    .string()
    .trim()
    .min(7, "Please enter a valid phone number")
    .max(25, "Phone number is too long"),
  industry: z.string().trim().min(2, "Please select an industry"),
  componentManufactured: z
    .string()
    .trim()
    .min(2, "Please specify the product, component, or system"),
  currentInspectionMethod: z
    .string()
    .trim()
    .min(2, "Please select your current process or method"),
  inspectionChallenge: z
    .string()
    .trim()
    .min(10, "Please describe your challenge or requirement (at least 10 characters)"),
  expectedRequirement: z
    .string()
    .trim()
    .min(2, "Please select your expected project requirement"),
  deploymentPreference: z.string().trim().optional().default("Not sure — need guidance"),
  consent: z.literal(true, {
    errorMap: () => ({ message: "Please confirm consent before submitting" }),
  }),
  captchaToken: z.string().nullable().optional(),
});

export type InspectionEnquiryInput = z.infer<typeof inspectionEnquirySchema>;
