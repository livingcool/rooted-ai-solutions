"use client";

import React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, X } from "lucide-react";
import InspectionEnquiryForm from "./InspectionEnquiryForm";

interface LeadModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function LeadModal({ isOpen, onClose }: LeadModalProps) {
  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#240747]/45 backdrop-blur-sm"
          />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="inspection-enquiry-modal-title"
            className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] shadow-[8px_8px_0_#240747]"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b-2 border-[#240747] bg-[#240747] px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6851B] text-[#240747]">
                  <Camera className="h-4 w-4" />
                </div>
                <div>
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#F6851B]">
                    RootedAI Enquiry
                  </span>
                  <h2
                    id="inspection-enquiry-modal-title"
                    className="font-display text-base font-bold text-[#F9EFE9]"
                  >
                    Discuss Your Inspection Needs
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#F9EFE9]/25 text-[#F9EFE9] transition hover:border-[#F6851B] hover:text-[#F6851B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6">
              <InspectionEnquiryForm compact />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
