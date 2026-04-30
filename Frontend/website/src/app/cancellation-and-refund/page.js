"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, FileText, Loader2 } from "lucide-react";
import * as api from "@/api";

export default function CancellationAndRefundPage() {
  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getPolicies()
      .then((data) => {
        setPolicy(data.refund);
      })
      .catch((err) => {
        console.error("Failed to load refund policy", err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
      </div>
    );
  }

  const title = policy?.title || "Cancellation & Refund";
  const content = policy?.content || "<p>Cancellation and refund policy content is currently being updated. Please check back later.</p>";

  return (
    <div className="min-h-screen bg-slate-50/50">
      {/* Header Section */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4 max-w-5xl flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              href="/policy"
              className="p-2 hover:bg-slate-100 rounded-full transition-colors"
              title="Back to Policy Center"
            >
              <ChevronLeft className="w-6 h-6 text-slate-600" />
            </Link>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{title}</h1>
              <p className="text-xs text-slate-500 font-medium">Dynamic Content</p>
            </div>
          </div>
          <div className="hidden md:block">
            <Link href="/support" className="text-sm font-semibold text-teal-700 hover:text-teal-800 transition-colors">
              Need Help?
            </Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-12 max-w-4xl">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-8 md:p-12">
            <div className="flex items-center gap-3 mb-8">
              <div className="p-2 bg-teal-50 rounded-lg">
                <FileText className="w-6 h-6 text-teal-600" />
              </div>
              <h2 className="text-3xl font-black text-slate-900 m-0 tracking-tight">
                {title}
              </h2>
            </div>

            <div 
              className="prose prose-slate max-w-none text-slate-600 leading-relaxed space-y-6 rich-content"
              dangerouslySetInnerHTML={{ __html: content }}
            />
          </div>

          {/* Contact Footer */}
          <div className="bg-slate-50 border-t border-slate-200 p-8 text-center">
            <h3 className="text-lg font-bold text-slate-900 mb-2">Need a refund or return?</h3>
            <p className="text-slate-600 mb-6 max-w-md mx-auto text-sm">
              If you have any questions regarding cancellations or refunds, please reach out to our order support team.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link
                href="/contact"
                className="px-8 py-3 bg-teal-700 text-white font-bold rounded-xl hover:bg-teal-800 transition-all shadow-md hover:shadow-lg active:scale-95"
              >
                Contact Support
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-8 flex justify-between items-center text-xs text-slate-400 px-4">
          <p>© 2026 KureMedi Compliance</p>
          <div className="flex gap-4">
            <Link href="/privacy-policy" className="hover:text-teal-600 underline">Privacy Policy</Link>
            <Link href="/policy" className="hover:text-teal-600 underline">Policy Center</Link>
          </div>
        </div>
      </div>

      <style jsx global>{`
        .rich-content h1 { font-size: 1.875rem; font-weight: 900; color: #0f172a; margin-top: 2rem; margin-bottom: 1rem; }
        .rich-content h2 { font-size: 1.5rem; font-weight: 800; color: #1e293b; margin-top: 1.5rem; margin-bottom: 0.75rem; }
        .rich-content h3 { font-size: 1.25rem; font-weight: 700; color: #334155; margin-top: 1.25rem; margin-bottom: 0.5rem; }
        .rich-content p { margin-bottom: 1rem; }
        .rich-content ul { list-style-type: disc; padding-left: 1.5rem; margin-bottom: 1rem; }
        .rich-content ol { list-style-type: decimal; padding-left: 1.5rem; margin-bottom: 1rem; }
        .rich-content li { margin-bottom: 0.5rem; }
        .rich-content strong { color: #0f172a; font-weight: 700; }
        .rich-content a { color: #0d9488; text-decoration: underline; font-weight: 600; }
      `}</style>
    </div>
  );
}
