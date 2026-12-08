import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy | RootedAI",
  description:
    "How RootedAI collects, uses, and protects enquiry and contact information submitted through our website.",
  alternates: {
    canonical: "/privacy",
  },
};

export default function PrivacyPage() {
  return (
    <div className="bg-[#FAF7F4] py-16 text-[#1E1926]">
      <div className="mx-auto max-w-3xl space-y-6 px-4 sm:px-6">
        <span className="rooted-eyebrow">Legal</span>
        <h1 className="font-display text-4xl font-extrabold text-[#240747]">
          Privacy Policy
        </h1>
        <p className="text-sm leading-relaxed text-[#5C5266]">
          RootedAI respects the confidentiality of every business enquiry. This
          policy explains how we handle details submitted through{" "}
          <span className="font-semibold text-[#240747]">rootedai.co.in</span>.
        </p>

        <div className="space-y-4 rounded-[24px] border-2 border-[#240747] bg-white p-6 text-sm leading-relaxed text-[#433A4D] shadow-[5px_5px_0_#240747] sm:p-8">
          <h2 className="font-display text-lg font-bold text-[#240747]">
            1. Information We Collect
          </h2>
          <p>
            When you submit an inspection enquiry, we collect your name, company
            name, work email, phone number, industry, component details, and
            inspection notes solely to respond to your request.
          </p>

          <h2 className="font-display text-lg font-bold text-[#240747]">
            2. Confidential Factory Documents
          </h2>
          <p>
            Please do not attach confidential drawings or proprietary sample
            files through our public web forms. Secure sharing can be arranged
            directly once we speak.
          </p>

          <h2 className="font-display text-lg font-bold text-[#240747]">
            3. Use &amp; Storage
          </h2>
          <p>
            We use your contact details only to communicate about your
            inspection request or pilot project. We never sell your contact
            details to third parties.
          </p>

          <h2 className="font-display text-lg font-bold text-[#240747]">
            4. Contact Us
          </h2>
          <p>
            To update or delete your enquiry details, email{" "}
            <a
              href="mailto:info@rootedai.co.in"
              className="font-bold text-[#240747] underline decoration-[#F6851B]"
            >
              info@rootedai.co.in
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
