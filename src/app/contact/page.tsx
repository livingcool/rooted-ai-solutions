"use client";

import React from "react";
import { Mail, MapPin, MessageSquare, Phone, ShieldCheck } from "lucide-react";
import InspectionEnquiryForm from "@/components/InspectionEnquiryForm";

export default function ContactPage() {
  return (
    <div className="bg-[#FAF7F4] text-[#1E1926]">
      <section className="border-b-2 border-[#240747] bg-[#F9EFE9] py-14">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-4">
            <span className="rooted-eyebrow">Contact RootedAI</span>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#240747] sm:text-5xl">
              Discuss Your Inspection Needs
            </h1>
            <p className="text-base leading-relaxed text-[#433A4D] sm:text-lg">
              Tell us what your factory manufactures and what inspection
              challenges you face. We&apos;ll explore whether AI visual
              inspection can help.
            </p>
          </div>
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="rounded-[24px] border-2 border-[#240747] bg-white p-6 shadow-[6px_6px_0_#240747] sm:p-8 lg:col-span-8">
              <div className="mb-6 border-b border-[#240747]/15 pb-4">
                <h2 className="font-display text-2xl font-bold text-[#240747]">
                  Send an Inspection Enquiry
                </h2>
                <p className="mt-1 text-sm text-[#5C5266]">
                  Share a few quick details so our team can prepare for your call.
                </p>
              </div>
              <InspectionEnquiryForm />
            </div>

            <div className="space-y-6 lg:col-span-4">
              <div className="rounded-[24px] border-2 border-[#240747] bg-[#F0DCC8] p-6 shadow-[5px_5px_0_#240747]">
                <span className="rooted-eyebrow">Direct Contact</span>
                <h3 className="mt-2 font-display text-xl font-bold text-[#240747]">
                  RootedAI Team
                </h3>

                <div className="mt-5 space-y-4 text-sm">
                  <a
                    href="mailto:info@rootedai.co.in"
                    className="flex items-center gap-3 font-semibold text-[#240747] hover:text-[#F6851B]"
                  >
                    <Mail className="h-4 w-4 text-[#F6851B]" />
                    info@rootedai.co.in
                  </a>
                  <a
                    href="tel:+917904168521"
                    className="flex items-center gap-3 font-semibold text-[#240747] hover:text-[#F6851B]"
                  >
                    <Phone className="h-4 w-4 text-[#F6851B]" />
                    +91 79041 68521
                  </a>
                  <a
                    href="https://wa.me/917904168521"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 font-semibold text-[#240747] hover:text-[#F6851B]"
                  >
                    <MessageSquare className="h-4 w-4 text-[#F6851B]" />
                    WhatsApp Business Chat
                  </a>
                  <div className="flex items-start gap-3 text-[#433A4D]">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F6851B]" />
                    <span>
                      Operating in Hosur, Tamil Nadu &amp; remotely across India.
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-[24px] border-2 border-[#240747] bg-white p-6 shadow-[4px_4px_0_#240747]">
                <div className="flex items-center gap-2 text-[#240747]">
                  <ShieldCheck className="h-5 w-5 text-[#F6851B]" />
                  <h3 className="font-display text-base font-bold">
                    What Happens Next?
                  </h3>
                </div>
                <ol className="mt-4 space-y-3 text-xs leading-relaxed text-[#5C5266]">
                  <li>
                    <strong className="text-[#240747]">1. Quick Review:</strong>{" "}
                    We look over your part type and defect challenges.
                  </li>
                  <li>
                    <strong className="text-[#240747]">2. Short Discussion:</strong>{" "}
                    You can book a call right after submitting this form.
                  </li>
                  <li>
                    <strong className="text-[#240747]">3. Sample Check:</strong>{" "}
                    If it looks promising, we test sample images before any pilot.
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
