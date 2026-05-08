"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Smartphone, Download, ShieldCheck, Zap } from "lucide-react";

export default function AppDownloadPage() {
  const playStoreUrl = "https://play.google.com/store/apps/details?id=com.kuremedi.app"; // Default fallback
  const appStoreUrl = "https://apps.apple.com/app/kuremedi";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-slate-900">
      <div className="max-w-4xl w-full bg-white rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-100 flex flex-col md:flex-row">
        
        {/* Left Side: Visuals */}
        <div className="md:w-1/2 bg-teal-600 p-12 flex flex-col justify-center items-center text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -mr-32 -mt-32 blur-3xl"></div>
          <div className="absolute bottom-0 left-0 w-64 h-64 bg-black/10 rounded-full -ml-32 -mb-32 blur-3xl"></div>
          
          <div className="relative z-10 text-center">
            <div className="bg-white/20 p-4 rounded-3xl backdrop-blur-md mb-8 inline-block">
              <Smartphone size={80} className="text-white" />
            </div>
            <h1 className="text-4xl font-black mb-4 leading-tight">
              Get the <br/>KureMedi App
            </h1>
            <p className="text-teal-100 text-lg font-medium max-w-xs mx-auto">
              Your pharmaceutical supply chain, now in your pocket.
            </p>
          </div>
          
          <div className="mt-12 w-full max-w-[200px] aspect-[9/19] bg-slate-900 rounded-[2.5rem] border-[6px] border-slate-800 shadow-2xl relative overflow-hidden">
             <Image 
                src="/Kure.png" 
                alt="App Interface" 
                layout="fill" 
                objectFit="contain" 
                className="p-4 opacity-50"
             />
             <div className="absolute inset-0 bg-gradient-to-t from-teal-600/20 to-transparent"></div>
          </div>
        </div>

        {/* Right Side: Actions */}
        <div className="md:w-1/2 p-12 flex flex-col justify-center">
          <div className="mb-10">
             <Image src="/Kure.png" width={180} height={50} alt="KureMedi Logo" className="mb-6" />
             <h2 className="text-2xl font-bold text-slate-800 mb-2">Empowering Pharmacies</h2>
             <p className="text-slate-500">Fast, reliable and transparent bulk ordering at your fingertips.</p>
          </div>

          <div className="space-y-6">
            <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400">Download for Mobile</h3>
            
            <div className="grid gap-4">
              <Link 
                href={playStoreUrl}
                target="_blank"
                className="group flex items-center justify-between bg-slate-900 text-white p-5 rounded-2xl transition-all hover:bg-slate-800 hover:scale-[1.02] active:scale-95 shadow-lg"
              >
                <div className="flex items-center gap-4">
                  <Image src="/playstore.png" width={32} height={32} alt="Play Store" />
                  <div>
                    <p className="text-[10px] text-slate-400 uppercase font-bold tracking-tighter">Get it on</p>
                    <p className="text-lg font-bold">Google Play</p>
                  </div>
                </div>
                <Download size={20} className="text-slate-400 group-hover:text-white transition-colors" />
              </Link>

              <Link 
                href={appStoreUrl}
                target="_blank"
                className="group flex items-center justify-between bg-white border-2 border-slate-100 p-5 rounded-2xl transition-all hover:border-slate-200 hover:bg-slate-50 hover:scale-[1.02] active:scale-95"
              >
                <div className="flex items-center gap-4">
                  <Image src="/appstore.png" width={32} height={32} alt="App Store" />
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase font-bold tracking-tighter">Download on the</p>
                    <p className="text-lg font-bold text-slate-800">App Store</p>
                  </div>
                </div>
                <Download size={20} className="text-slate-300 group-hover:text-slate-500 transition-colors" />
              </Link>
            </div>
          </div>

          <div className="mt-12 grid grid-cols-2 gap-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-teal-50 flex items-center justify-center text-teal-600">
                <ShieldCheck size={20} />
              </div>
              <p className="text-xs font-bold text-slate-600">Secure B2B<br/>Payments</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-teal-50 flex items-center justify-center text-teal-600">
                <Zap size={20} />
              </div>
              <p className="text-xs font-bold text-slate-600">Instant Order<br/>Tracking</p>
            </div>
          </div>
        </div>

      </div>
      
      <p className="mt-8 text-slate-400 text-sm font-medium">
        &copy; {new Date().getFullYear()} KureMedi Lucent Bio. All rights reserved.
      </p>
    </div>
  );
}
