"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import ReCAPTCHA from "react-google-recaptcha";
import { InlineWidget } from "react-calendly";
import { Calendar, CheckCircle2, Lock, Send } from "lucide-react";
import { toast } from "sonner";
import {
  CURRENT_INSPECTION_METHODS,
  DEPLOYMENT_PREFERENCES,
  INDUSTRY_OPTIONS,
  PROJECT_REQUIREMENTS,
  inspectionEnquirySchema,
} from "@/lib/validation/contact";

interface InspectionEnquiryFormProps {
  compact?: boolean;
  defaultRequirement?: string;
  defaultIndustry?: string;
}

export default function InspectionEnquiryForm({
  compact = false,
  defaultRequirement = "AI Inspection Assessment (Feasibility)",
  defaultIndustry = "Automotive Components",
}: InspectionEnquiryFormProps) {
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [showCalendly, setShowCalendly] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [submittedUser, setSubmittedUser] = useState({ name: "", email: "" });

  const recaptchaSiteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || "";
  const recaptchaRef = useRef<ReCAPTCHA>(null);

  const [enquiryTrack, setEnquiryTrack] = useState<"vision" | "software">(
    "vision"
  );
  const [formState, setFormState] = useState({
    fullName: "",
    companyName: "",
    businessEmail: "",
    phone: "",
    industry: defaultIndustry,
    componentManufactured: "",
    currentInspectionMethod: "Manual Visual Inspection",
    inspectionChallenge: "",
    expectedRequirement: defaultRequirement,
    deploymentPreference: "Not sure — need guidance",
    consent: false,
  });

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) => {
    const { name, value, type } = e.target;
    const checked =
      type === "checkbox" ? (e.target as HTMLInputElement).checked : undefined;

    setFormState((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? Boolean(checked) : value,
    }));

    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (recaptchaSiteKey && !captchaToken) {
      toast.error("Please complete the verification check before sending.");
      return;
    }

    const validation = inspectionEnquirySchema.safeParse({
      ...formState,
      captchaToken,
    });

    if (!validation.success) {
      const fieldErrors: Record<string, string> = {};
      const flattened = validation.error.flatten().fieldErrors;
      for (const [key, messages] of Object.entries(flattened)) {
        if (messages && messages.length > 0) {
          fieldErrors[key] = messages[0];
        }
      }
      setErrors(fieldErrors);
      toast.error("Please fill in all required fields.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.data),
      });

      const result: {
        error?: string;
        emailSent?: boolean;
        emailError?: string;
      } = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Failed to send enquiry");
      }

      setSubmittedUser({
        name: validation.data.fullName,
        email: validation.data.businessEmail,
      });
      setSubmitted(true);
      if (result.emailSent === false) {
        toast.warning(
          `Enquiry saved, but notification email failed: ${
            result.emailError || "SMTP error"
          }`
        );
      } else {
        toast.success("Thank you! Your enquiry has been received.");
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to send enquiry";
      console.error("Enquiry submission error:", message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border-2 border-[#240747] bg-white p-6 shadow-[4px_4px_0_#240747] sm:p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F6851B] text-[#240747]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <span className="rooted-eyebrow block">Enquiry Received</span>
              <h3 className="font-display text-2xl font-bold text-[#240747]">
                Thank you, {submittedUser.name}.
              </h3>
              <p className="text-sm leading-relaxed text-[#5C5266]">
                We have received your details and will contact you at{" "}
                <span className="font-semibold text-[#240747]">
                  {submittedUser.email}
                </span>{" "}
                to discuss your inspection requirements.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#240747]/15 pt-5">
            <button
              type="button"
              onClick={() => setShowCalendly((prev) => !prev)}
              className="rooted-btn rooted-btn-primary"
            >
              <Calendar className="h-4 w-4" />
              {showCalendly ? "Hide Booking Calendar" : "Book a Quick Call"}
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setShowCalendly(false);
                setCaptchaToken(null);
              }}
              className="rooted-btn rooted-btn-secondary"
            >
              Send Another Message
            </button>
          </div>
        </div>

        {showCalendly && (
          <div className="overflow-hidden rounded-2xl border-2 border-[#240747] bg-white shadow-[4px_4px_0_#240747]">
            <InlineWidget
              url="https://calendly.com/rootedaiofficial"
              prefill={{
                name: submittedUser.name,
                email: submittedUser.email,
              }}
              styles={{ height: compact ? "520px" : "600px" }}
            />
          </div>
        )}
      </div>
    );
  }

  const inputClass =
    "w-full rounded-xl border-2 border-[#240747]/20 bg-white px-3.5 py-2.5 text-sm text-[#240747] placeholder:text-[#8E8499] focus:border-[#240747] focus:outline-none focus:ring-2 focus:ring-[#F6851B]/40 transition";
  const labelClass =
    "block font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#240747]/75 mb-1.5";

  const switchTrack = (track: "vision" | "software") => {
    setEnquiryTrack(track);
    if (track === "software") {
      setFormState((prev) => ({
        ...prev,
        industry: "SaaS & Technology",
        currentInspectionMethod: "New Software / ML Build",
        expectedRequirement: "Custom AI-Native Software / MVP",
      }));
    } else {
      setFormState((prev) => ({
        ...prev,
        industry: defaultIndustry,
        currentInspectionMethod: "Manual Visual Inspection",
        expectedRequirement: defaultRequirement,
      }));
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="flex flex-wrap gap-2 rounded-xl border border-[#240747]/20 bg-[#FAF7F4] p-1.5">
        <button
          type="button"
          onClick={() => switchTrack("vision")}
          className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold transition ${
            enquiryTrack === "vision"
              ? "bg-[#240747] text-[#F9EFE9]"
              : "text-[#240747] hover:bg-[#F0DCC8]"
          }`}
        >
          AI Visual Inspection
        </button>
        <button
          type="button"
          onClick={() => switchTrack("software")}
          className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold transition ${
            enquiryTrack === "software"
              ? "bg-[#F6851B] text-[#1E1926]"
              : "text-[#240747] hover:bg-[#F0DCC8]"
          }`}
        >
          Software, ML &amp; AI Agents
        </button>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="fullName" className={labelClass}>
            Your Name *
          </label>
          <input
            id="fullName"
            name="fullName"
            type="text"
            required
            value={formState.fullName}
            onChange={handleChange}
            placeholder="e.g., Karthik Subramanian"
            className={inputClass}
          />
          {errors.fullName && (
            <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>
          )}
        </div>

        <div>
          <label htmlFor="companyName" className={labelClass}>
            Company Name *
          </label>
          <input
            id="companyName"
            name="companyName"
            type="text"
            required
            value={formState.companyName}
            onChange={handleChange}
            placeholder="e.g., Sri Lakshmi Precision Components"
            className={inputClass}
          />
          {errors.companyName && (
            <p className="mt-1 text-xs text-red-600">{errors.companyName}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="businessEmail" className={labelClass}>
            Work Email *
          </label>
          <input
            id="businessEmail"
            name="businessEmail"
            type="email"
            required
            value={formState.businessEmail}
            onChange={handleChange}
            placeholder="quality@yourcompany.com"
            className={inputClass}
          />
          {errors.businessEmail && (
            <p className="mt-1 text-xs text-red-600">{errors.businessEmail}</p>
          )}
        </div>

        <div>
          <label htmlFor="phone" className={labelClass}>
            Phone Number *
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            value={formState.phone}
            onChange={handleChange}
            placeholder="+91 98XXX XXXXX"
            className={inputClass}
          />
          {errors.phone && (
            <p className="mt-1 text-xs text-red-600">{errors.phone}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="industry" className={labelClass}>
            Industry *
          </label>
          <select
            id="industry"
            name="industry"
            value={formState.industry}
            onChange={handleChange}
            className={inputClass}
          >
            {INDUSTRY_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="componentManufactured" className={labelClass}>
            {enquiryTrack === "software"
              ? "Platform / System You Are Building *"
              : "What Do You Manufacture? *"}
          </label>
          <input
            id="componentManufactured"
            name="componentManufactured"
            type="text"
            required
            value={formState.componentManufactured}
            onChange={handleChange}
            placeholder={
              enquiryTrack === "software"
                ? "e.g., Fraud ML engine, CRM AI chatbot, SaaS MVP"
                : "e.g., Machined shafts, molded plastic caps"
            }
            className={inputClass}
          />
          {errors.componentManufactured && (
            <p className="mt-1 text-xs text-red-600">
              {errors.componentManufactured}
            </p>
          )}
        </div>
      </div>

      {!compact && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="currentInspectionMethod" className={labelClass}>
              How Do You Inspect Today?
            </label>
            <select
              id="currentInspectionMethod"
              name="currentInspectionMethod"
              value={formState.currentInspectionMethod}
              onChange={handleChange}
              className={inputClass}
            >
              {CURRENT_INSPECTION_METHODS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="expectedRequirement" className={labelClass}>
              What Are You Looking For?
            </label>
            <select
              id="expectedRequirement"
              name="expectedRequirement"
              value={formState.expectedRequirement}
              onChange={handleChange}
              className={inputClass}
            >
              {PROJECT_REQUIREMENTS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div>
        <label htmlFor="inspectionChallenge" className={labelClass}>
          {enquiryTrack === "software"
            ? "Project Requirements & Goals *"
            : "Your Inspection Challenge *"}
        </label>
        <textarea
          id="inspectionChallenge"
          name="inspectionChallenge"
          required
          rows={compact ? 3 : 4}
          value={formState.inspectionChallenge}
          onChange={handleChange}
          placeholder={
            enquiryTrack === "software"
              ? "Describe the ML model, AI agent, or custom software workflow you want to build and your target timeline."
              : "Tell us what defects you want to catch (such as scratches, dents, missing parts, or assembly errors)."
          }
          className={`${inputClass} resize-y`}
        />
        {errors.inspectionChallenge && (
          <p className="mt-1 text-xs text-red-600">
            {errors.inspectionChallenge}
          </p>
        )}
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[#240747]/15 bg-[#F0DCC8]/60 p-3 text-xs text-[#240747]/80">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F6851B]" />
        <span>
          Please do not attach confidential drawings or private files here. We
          can arrange secure sample sharing after our initial call.
        </span>
      </div>

      <div>
        <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#240747]/85">
          <input
            type="checkbox"
            name="consent"
            checked={formState.consent}
            onChange={handleChange}
            className="mt-0.5 h-4 w-4 rounded border-[#240747] text-[#F6851B] focus:ring-[#F6851B]"
          />
          <span>
            I agree to RootedAI using these details to reply to my enquiry, as
            described in the{" "}
            <Link
              href="/privacy"
              className="font-bold text-[#240747] underline decoration-[#F6851B] underline-offset-2"
            >
              Privacy Policy
            </Link>
            . *
          </span>
        </label>
        {errors.consent && (
          <p className="mt-1 text-xs text-red-600">{errors.consent}</p>
        )}
      </div>

      <div className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
        {recaptchaSiteKey ? (
          <div className="shrink-0 overflow-x-auto">
            <ReCAPTCHA
              ref={recaptchaRef}
              sitekey={recaptchaSiteKey}
              onChange={(token) => setCaptchaToken(token)}
              theme="light"
            />
          </div>
        ) : (
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#240747]/60">
            Direct Engineering Reply
          </span>
        )}

        <button
          type="submit"
          disabled={loading}
          className="rooted-btn rooted-btn-primary w-full sm:w-auto disabled:cursor-wait disabled:opacity-60"
        >
          {loading ? "Sending..." : "Discuss Your Inspection Needs"}
          <Send className="h-4 w-4" />
        </button>
      </div>
    </form>
  );
}
