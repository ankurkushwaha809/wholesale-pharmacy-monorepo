"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Mail, Phone, MessageCircle, MapPin, Clock, ChevronRight, HelpCircle, ArrowRight, Loader2 } from "lucide-react";
import * as api from "@/api";

export default function ContactPage() {
  const [contactInfo, setContactInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getPolicies()
      .then((data) => {
        setContactInfo(data.contact);
      })
      .catch((err) => {
        console.error("Failed to load contact info", err);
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

  const info = contactInfo || {
    email: "info@kuremedi.com",
    phone: "+91 85278 46863",
    address: "Sector 62, Noida, Uttar Pradesh",
    hours: "Mon-Sat: 9 AM - 7 PM"
  };

  const CONTACT_METHODS = [
    {
      icon: <Mail className="w-6 h-6" />,
      title: "Email Us",
      description: "For general inquiries and partnerships.",
      value: info.email,
      href: `mailto:${info.email}`,
      color: "bg-blue-50 text-blue-600",
    },
    {
      icon: <MessageCircle className="w-6 h-6" />,
      title: "Support Ticket",
      description: "For order-related help and KYC issues.",
      value: "Create a Ticket",
      href: "/support",
      color: "bg-teal-50 text-teal-600",
    },
    {
      icon: <Phone className="w-6 h-6" />,
      title: "Call Us",
      description: "Speak with our team directly.",
      value: info.phone,
      href: `tel:${info.phone.replace(/\s+/g, '')}`,
      color: "bg-purple-50 text-purple-600",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50/50">
      {/* Hero Header */}
      <div className="bg-white border-b border-slate-200">
        <div className="container mx-auto px-4 py-16 max-w-6xl text-center">
          <p className="text-xs font-bold text-teal-600 uppercase tracking-[0.3em] mb-4">Contact KureMedi</p>
          <h1 className="text-4xl md:text-5xl font-black text-slate-900 mb-6 tracking-tight">
            How can we help you <span className="text-teal-600">grow?</span>
          </h1>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Whether you have questions about bulk ordering, KYC verification, or need technical assistance, our dedicated team is here to support your pharmacy.
          </p>
        </div>
      </div>

      <div className="container mx-auto px-4 py-12 max-w-6xl -mt-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
          {CONTACT_METHODS.map((method, index) => (
            <a
              key={index}
              href={method.href}
              className="group bg-white rounded-3xl p-8 border border-slate-200 shadow-sm hover:shadow-xl hover:border-teal-200 transition-all duration-300 transform hover:-translate-y-1"
            >
              <div className={`w-12 h-12 ${method.color} rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform`}>
                {method.icon}
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">{method.title}</h3>
              <p className="text-slate-500 text-sm mb-4 leading-relaxed">{method.description}</p>
              <div className="flex items-center text-teal-700 font-bold text-sm">
                {method.value}
                <ChevronRight className="w-4 h-4 ml-1 group-hover:ml-2 transition-all" />
              </div>
            </a>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          {/* Company Information */}
          <div className="space-y-8">
            <div className="bg-white rounded-[2.5rem] p-10 border border-slate-200 shadow-sm">
              <h2 className="text-2xl font-bold text-slate-900 mb-8">Our Presence</h2>
              
              <div className="space-y-8">
                <div className="flex gap-6">
                  <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center shrink-0">
                    <MapPin className="w-6 h-6 text-slate-400" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 mb-1">Corporate Office</h4>
                    <p className="text-slate-500 leading-relaxed text-sm whitespace-pre-line">
                      {info.address}
                    </p>
                  </div>
                </div>

                <div className="flex gap-6">
                  <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center shrink-0">
                    <Clock className="w-6 h-6 text-slate-400" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 mb-1">Operating Hours</h4>
                    <p className="text-slate-500 leading-relaxed text-sm">
                      {info.hours}
                    </p>
                  </div>
                </div>

                <div className="flex gap-6">
                  <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center shrink-0">
                    <HelpCircle className="w-6 h-6 text-slate-400" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 mb-1">Quick Help</h4>
                    <p className="text-slate-500 leading-relaxed text-sm mb-4">
                      Check out our frequently asked questions for instant answers.
                    </p>
                    <Link href="/faq" className="inline-flex items-center text-teal-700 font-bold text-sm hover:underline">
                      Visit FAQ Hub <ArrowRight className="w-4 h-4 ml-2" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Support Ticket Promo */}
          <div className="bg-gradient-to-br from-teal-700 to-emerald-800 rounded-[2.5rem] p-10 text-white shadow-2xl shadow-teal-900/20 relative overflow-hidden h-full flex flex-col justify-center">
            <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -mr-32 -mt-32 blur-3xl"></div>
            <div className="absolute bottom-0 left-0 w-64 h-64 bg-black/5 rounded-full -ml-32 -mb-32 blur-3xl"></div>
            
            <div className="relative z-10">
              <div className="w-16 h-16 bg-white/10 rounded-3xl flex items-center justify-center mb-8 backdrop-blur-xl">
                <MessageCircle className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-3xl font-black mb-6 leading-tight">Need a faster resolution?</h2>
              <p className="text-teal-50/80 text-lg mb-10 leading-relaxed">
                Our ticketing system allows us to track your queries directly with your order history and account data, resulting in 3x faster response times compared to email.
              </p>
              <Link
                href="/support"
                className="inline-flex items-center justify-center w-full sm:w-auto px-10 py-5 bg-white text-teal-900 font-black rounded-2xl hover:bg-teal-50 transition-all transform hover:scale-[1.02] shadow-xl"
              >
                Start Support Ticket
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
