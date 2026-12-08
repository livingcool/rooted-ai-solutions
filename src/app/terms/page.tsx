import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Use | RootedAI",
  description:
    "Terms governing the use of the RootedAI website and product demonstrations.",
  alternates: {
    canonical: "/terms",
  },
};

export default function TermsPage() {
  return (
    <div className="bg-[#FAF7F4] py-16 text-[#1E1926]">
      <div className="mx-auto max-w-3xl space-y-6 px-4 sm:px-6">
        <span className="rooted-eyebrow">Legal</span>
        <h1 className="font-display text-4xl font-extrabold text-[#240747]">
          Terms of Use
        </h1>

        <div className="space-y-4 rounded-[24px] border-2 border-[#240747] bg-white p-6 text-sm leading-relaxed text-[#433A4D] shadow-[5px_5px_0_#240747] sm:p-8">
          <h2 className="font-display text-lg font-bold text-[#240747]">
            1. Demonstration &amp; Informational Content
          </h2>
          <p>
            Visual examples and demonstrations on this website explain how
            RootedAI builds camera-based inspection solutions. Exact features,
            timelines, and outcomes are agreed in writing after checking your
            product samples.
          </p>

          <h2 className="font-display text-lg font-bold text-[#240747]">
            2. Sample Feasibility
          </h2>
          <p>
            Inspection performance depends on your component shape, lighting,
            camera setup, and defect visibility. Submitting an enquiry starts a
            conversation and is not a binding contract.
          </p>

          <h2 className="font-display text-lg font-bold text-[#240747]">
            3. Contact
          </h2>
          <p>
            For questions regarding these terms, write to{" "}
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
