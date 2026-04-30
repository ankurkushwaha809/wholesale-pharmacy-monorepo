"use client";

import React, { useState, useEffect } from "react";
import { Search, ChevronDown, HelpCircle, Loader2 } from "lucide-react";
import * as api from "@/api";

export default function FAQPage() {
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [openIndex, setOpenIndex] = useState(null);

  useEffect(() => {
    api.getPolicies()
      .then((data) => {
        setFaqs(data.faq || []);
      })
      .catch((err) => {
        console.error("Failed to load FAQs", err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const filteredFaqs = faqs.filter(
    (item) =>
      item.q.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.a.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/50 py-16 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-12">
          <div className="inline-flex p-3 bg-teal-50 rounded-2xl mb-4">
            <HelpCircle className="w-8 h-8 text-teal-600" />
          </div>
          <h1 className="text-4xl font-black text-slate-900 mb-4 tracking-tight">How can we help?</h1>
          <p className="text-lg text-slate-600 max-w-lg mx-auto">
            Search our frequently asked questions for instant answers.
          </p>
        </div>

        {/* Search Bar */}
        <div className="relative mb-12">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder="Search for answers..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-12 pr-6 py-4 bg-white border border-slate-200 rounded-2xl shadow-sm focus:ring-4 focus:ring-teal-500/10 focus:border-teal-500 outline-none transition-all text-lg font-medium"
          />
        </div>

        {/* FAQ List */}
        <div className="space-y-4">
          {filteredFaqs.length > 0 ? (
            filteredFaqs.map((item, index) => (
              <div
                key={index}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden transition-all hover:shadow-md"
              >
                <button
                  onClick={() => setOpenIndex(openIndex === index ? null : index)}
                  className="w-full flex items-center justify-between p-6 text-left"
                >
                  <span className="text-lg font-bold text-slate-900">{item.q}</span>
                  <ChevronDown
                    className={`w-5 h-5 text-slate-400 transition-transform duration-300 ${
                      openIndex === index ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <div
                  className={`overflow-hidden transition-all duration-300 ease-in-out ${
                    openIndex === index ? "max-h-[500px] opacity-100" : "max-h-0 opacity-0"
                  }`}
                >
                  <div className="p-6 pt-0 text-slate-600 leading-relaxed">
                    {item.a}
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-12 bg-white rounded-3xl border border-slate-100">
              <p className="text-slate-400 font-bold">No questions found matching "{searchQuery}"</p>
            </div>
          )}
        </div>

        {/* Contact CTA */}
        <div className="mt-16 p-8 bg-gradient-to-br from-teal-700 to-emerald-800 rounded-[2.5rem] text-white text-center shadow-xl">
          <h2 className="text-2xl font-black mb-2">Still have questions?</h2>
          <p className="text-teal-50/80 mb-6 font-medium">We're here to help you every step of the way.</p>
          <a
            href="/contact"
            className="inline-flex items-center justify-center px-8 py-3 bg-white text-teal-900 font-black rounded-xl hover:bg-teal-50 transition-all shadow-lg active:scale-95"
          >
            Get in Touch
          </a>
        </div>
      </div>
    </div>
  );
}
