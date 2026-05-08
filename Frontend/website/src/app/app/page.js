"use client";

import React from "react";
import { Smartphone, Download, ShieldCheck, Zap, ArrowRight, Star } from "lucide-react";
import Image from "next/image";

export default function AppDownloadPage() {
  const playStoreUrl = "https://play.google.com/store/apps/details?id=com.digimese.kuremedi";
  const appStoreUrl = "https://apps.apple.com/app/kuremedi"; // Replace with actual if available

  return (
    <div className="min-h-screen bg-[#0f172a] text-white overflow-hidden relative selection:bg-blue-500/30">
      {/* Background Glows */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-600/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-indigo-600/10 rounded-full blur-[120px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-6 pt-12 pb-24 relative z-10">
        {/* Header/Logo */}
        <div className="flex justify-center mb-16 animate-in fade-in slide-in-from-top-4 duration-1000">
          <div className="flex items-center gap-3 bg-white/5 backdrop-blur-xl border border-white/10 px-6 py-3 rounded-2xl shadow-2xl">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-600/20">
              <Smartphone className="w-6 h-6 text-white" />
            </div>
            <span className="text-2xl font-bold tracking-tight text-white/90">KureMedi <span className="text-blue-500">Lucent</span></span>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-16 items-center">
          {/* Left Column: Content */}
          <div className="space-y-10 animate-in fade-in slide-in-from-left-8 duration-1000">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-bold uppercase tracking-wider">
                <Star className="w-3 h-3 fill-current" />
                Trusted by 5000+ Retailers
              </div>
              <h1 className="text-5xl md:text-7xl font-extrabold leading-[1.1] tracking-tight">
                India's Most <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-400">Reliable</span> <br />
                B2B Pharma App
              </h1>
              <p className="text-xl text-slate-400 max-w-xl leading-relaxed">
                Empowering retailers and MRs with a seamless digital platform. Manage inventory, track orders, and grow your business with KureMedi.
              </p>
            </div>

            {/* Download Buttons Card */}
            <div className="bg-white/5 backdrop-blur-2xl border border-white/10 p-8 rounded-[32px] shadow-2xl relative group">
              <div className="absolute inset-0 bg-gradient-to-br from-blue-600/5 to-transparent rounded-[32px] opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
              
              <h3 className="text-xl font-bold mb-8 flex items-center gap-2">
                <Download className="w-5 h-5 text-blue-500" />
                Get started for free
              </h3>

              <div className="flex flex-col sm:flex-row gap-5 relative z-10">
                {/* Play Store */}
                <a 
                  href={playStoreUrl}
                  className="flex-1 flex items-center gap-4 bg-slate-900 border border-white/10 hover:border-blue-500/50 hover:bg-slate-800 transition-all duration-300 p-4 rounded-2xl group/btn"
                >
                  <div className="w-12 h-12 flex items-center justify-center">
                    <svg viewBox="0 0 24 24" className="w-8 h-8 fill-white">
                      <path d="M3,20.5V3.5C3,2.91 3.34,2.39 3.84,2.15L13.69,12L3.84,21.85C3.34,21.61 3,21.09 3,20.5M16.81,15.12L18.66,16.19C20.44,17.21 20.44,18.79 18.66,19.81L5.25,22.56L14.4,12.71L16.81,15.12M14.4,11.29L5.25,1.44L18.66,4.19C20.44,5.21 20.44,6.79 18.66,7.81L16.81,8.88L14.4,11.29M14.4,12L15.12,12.71L16.81,11.29L14.4,12Z" />
                    </svg>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Get it on</div>
                    <div className="text-lg font-bold">Google Play</div>
                  </div>
                </a>

                {/* App Store */}
                <a 
                  href={appStoreUrl}
                  className="flex-1 flex items-center gap-4 bg-slate-900 border border-white/10 hover:border-blue-500/50 hover:bg-slate-800 transition-all duration-300 p-4 rounded-2xl group/btn"
                >
                  <div className="w-12 h-12 flex items-center justify-center">
                    <svg viewBox="0 0 24 24" className="w-8 h-8 fill-white">
                      <path d="M18.71,19.5C17.88,20.74 17,21.95 15.66,21.97C14.32,22 13.89,21.18 12.37,21.18C10.84,21.18 10.37,21.95 9.1,22C7.79,22.05 6.8,20.68 5.96,19.47C4.25,17 2.94,12.45 4.7,9.39C5.57,7.87 7.13,6.91 8.82,6.88C10.1,6.86 11.32,7.75 12.11,7.75C12.89,7.75 14.37,6.68 15.92,6.84C16.57,6.87 18.39,7.1 19.56,8.82C19.47,8.88 17.39,10.1 17.41,12.63C17.44,15.65 20.06,16.66 20.09,16.67C20.06,16.74 19.67,18.11 18.71,19.5M13,3.5C13.73,2.67 14.94,2.04 15.94,2C16.07,3.17 15.6,4.35 14.9,5.19C14.21,6.04 13.07,6.7 11.95,6.61C11.8,5.46 12.36,4.26 13,3.5Z" />
                    </svg>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Download on the</div>
                    <div className="text-lg font-bold">App Store</div>
                  </div>
                </a>
              </div>
            </div>

            {/* Features list */}
            <div className="grid grid-cols-2 gap-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center border border-blue-500/20">
                  <ShieldCheck className="w-5 h-5 text-blue-400" />
                </div>
                <span className="text-sm font-semibold text-slate-300">Secure Payments</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20">
                  <Zap className="w-5 h-5 text-indigo-400" />
                </div>
                <span className="text-sm font-semibold text-slate-300">Instant Updates</span>
              </div>
            </div>
          </div>

          {/* Right Column: App Mockup */}
          <div className="relative flex justify-center lg:justify-end animate-in fade-in zoom-in duration-1000">
            {/* Phone Mockup Frame */}
            <div className="relative w-64 h-[520px] bg-slate-900 rounded-[40px] border-[6px] border-slate-800 shadow-2xl shadow-blue-500/20 overflow-hidden transform rotate-2 hover:rotate-0 transition-transform duration-700">
              {/* Screen Content Simulation */}
              <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-b from-blue-600 to-indigo-700 p-6 flex flex-col gap-4">
                <div className="w-full h-32 bg-white/10 rounded-2xl blur-[1px]" />
                <div className="w-[80%] h-4 bg-white/20 rounded-full" />
                <div className="w-full h-4 bg-white/10 rounded-full" />
                <div className="grid grid-cols-2 gap-3 mt-4">
                  <div className="aspect-square bg-white/10 rounded-xl" />
                  <div className="aspect-square bg-white/10 rounded-xl" />
                  <div className="aspect-square bg-white/10 rounded-xl" />
                  <div className="aspect-square bg-white/10 rounded-xl" />
                </div>
              </div>
              {/* Notch */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-28 h-6 bg-slate-800 rounded-b-2xl z-50" />
            </div>

            {/* Decorative elements */}
            <div className="absolute -top-10 -right-10 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl" />
            <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-indigo-500/10 rounded-full blur-3xl" />
          </div>
        </div>

        {/* Footer info */}
        <div className="mt-24 pt-12 border-t border-white/5 text-center">
          <p className="text-slate-500 text-sm font-medium">
            &copy; {new Date().getFullYear()} KureMedi Lucent Bio. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
