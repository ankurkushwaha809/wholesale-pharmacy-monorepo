"use client";
import React, { useEffect, useState, useCallback } from "react";
import { ChevronLeft, Printer, ArrowUp, FileText, X, Maximize2, Mail, Phone, MapPin, Clock, BookOpen } from "lucide-react";
import { useRouter } from "next/navigation";
import * as api from "@/api";

export default function CancellationAndRefundPage() {
  const router = useRouter();
  const [policy, setPolicy] = useState(null);
  const [activeId, setActiveId] = useState("");
  const [zenMode, setZenMode] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getPolicies()
      .then((d) => setPolicy(d?.refund || null))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    document.body.style.overflow = zenMode ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [zenMode]);

  useEffect(() => {
    const fn = () => {
      let cur = "";
      document.querySelectorAll(".cr-h1, .cr-h2").forEach((el) => {
        if (el.getBoundingClientRect().top < 160) cur = el.id;
      });
      setActiveId(cur);
    };
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);

  const scrollTo = useCallback((id) => {
    const el = document.getElementById(id);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 100, behavior: "smooth" });
  }, []);

  const decodeLabel = (html) =>
    html.replace(/<[^>]+>/g, "").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/\s+/g, " ").trim();

  const title = (policy?.title || "Cancellation & Refund").replace(/\d+$/, "").trim();
  const raw = policy?.content || "<p>Cancellation & Refund policy is being updated. Please check back soon.</p>";
  const effectiveDate = policy?.effectiveDate
    ? new Date(policy.effectiveDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "Apr 30, 2026";
  const version = policy?.version || "1.0";
  const lastUpdated = policy?.lastUpdated
    ? new Date(policy.lastUpdated).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "Apr 30, 2026";

  const cleanTitle = title.replace(/\d+$/, "").replace(/\s+/g, " ").trim().toLowerCase();
  const isTitleHeading = (html) => {
    if (!cleanTitle || cleanTitle.length < 5) return false;
    const text = decodeLabel(html).toLowerCase();
    const n = Math.min(20, cleanTitle.length, text.length);
    return n >= 5 && text.slice(0, n) === cleanTitle.slice(0, n);
  };

  const tocItems = [];
  let si = 0, firstChecked = false;
  const processed = raw.replace(/<h([1234])([^>]*)>([\s\S]*?)<\/h\1>/gi, (_, level, attrs, inner) => {
    if (!firstChecked) { firstChecked = true; if (isTitleHeading(inner)) return ""; }
    const id = `cr-s${si++}`;
    const lvl = parseInt(level);
    if (lvl <= 2) {
      const label = decodeLabel(inner);
      if (label.length > 0 && label.length <= 100) tocItems.push({ id, label, level: lvl });
      return `<h${level}${attrs} id="${id}" class="cr-h cr-h${level}" style="scroll-margin-top:110px">${inner}</h${level}>`;
    }
    return `<h${level}${attrs} class="cr-h cr-h${level}">${inner}</h${level}>`;
  });

  const toc = [];
  let lastH1 = null;
  tocItems.forEach((item) => {
    if (item.level === 1) { const e = { ...item, children: [] }; toc.push(e); lastH1 = e; }
    else { if (lastH1) lastH1.children.push(item); else toc.push({ ...item, children: [] }); }
  });

  const CSS = `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
    .cr-wrap{background:#f8fafc;min-height:100vh;font-family:'Inter',sans-serif}
    .cr-bar{background:#fff;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;padding:10px 28px;gap:12px;position:sticky;top:0;z-index:50}
    .cr-back{display:flex;align-items:center;gap:5px;background:none;border:none;cursor:pointer;font-size:13px;font-weight:600;color:#64748b;padding:0;transition:color .2s}
    .cr-back:hover{color:#0f172a}
    .cr-bar-right{display:flex;align-items:center;gap:8px}
    .cr-btn{display:flex;align-items:center;gap:5px;padding:6px 14px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:none;transition:all .2s}
    .cr-btn-out{background:#f8fafc;border:1px solid #e2e8f0;color:#475569}
    .cr-btn-out:hover{background:#f1f5f9}
    .cr-btn-amber{background:linear-gradient(135deg,#f59e0b,#ef4444);color:#fff}
    .cr-btn-amber:hover{opacity:.9}
    .cr-hero{background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);padding:48px 28px 40px}
    .cr-hero-inner{max-width:900px;margin:0 auto}
    .cr-chip{display:inline-flex;align-items:center;gap:5px;background:rgba(245,158,11,.15);border:1px solid rgba(245,158,11,.3);color:#fcd34d;font-size:11px;font-weight:700;padding:4px 12px;border-radius:99px;margin-bottom:16px;letter-spacing:.06em;text-transform:uppercase}
    .cr-hero h1{font-size:clamp(22px,4vw,38px);font-weight:900;color:#fff;margin:0 0 12px;letter-spacing:-.02em;line-height:1.15}
    .cr-hero-sub{font-size:14px;color:#94a3b8;margin:0 0 24px;line-height:1.6;max-width:540px}
    .cr-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;max-width:580px}
    .cr-card{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:12px 14px}
    .cr-card-lbl{font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.08em;margin-bottom:4px}
    .cr-card-val{font-size:13px;font-weight:700;color:#e2e8f0}
    .cr-body{max-width:1200px;margin:0 auto;padding:40px 24px 80px;display:grid;grid-template-columns:240px 1fr;gap:32px;align-items:start}
    @media(max-width:900px){.cr-body{grid-template-columns:1fr}.cr-sidebar{display:none}}
    .cr-sidebar{position:sticky;top:24px}
    .cr-toc-card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:20px;box-shadow:0 1px 8px rgba(0,0,0,.04)}
    .cr-toc-head{font-size:10px;font-weight:800;color:#94a3b8;text-transform:uppercase;letter-spacing:.1em;margin-bottom:14px;display:flex;align-items:center;gap:6px}
    .cr-toc-btn{display:flex;align-items:flex-start;gap:8px;width:100%;background:none;border:none;cursor:pointer;padding:6px 8px;border-radius:8px;text-align:left;transition:all .15s}
    .cr-toc-btn:hover{background:#f8fafc}
    .cr-toc-btn.active{background:#fff7ed}
    .cr-toc-num{font-size:10px;font-weight:800;color:#f59e0b;min-width:18px;margin-top:2px;flex-shrink:0}
    .cr-toc-lbl{font-size:12px;font-weight:500;color:#64748b;line-height:1.4;transition:color .15s}
    .cr-toc-btn:hover .cr-toc-lbl,.cr-toc-btn.active .cr-toc-lbl{color:#1e293b;font-weight:600}
    .cr-toc-sub{display:flex;align-items:flex-start;gap:6px;width:100%;background:none;border:none;cursor:pointer;padding:4px 8px 4px 24px;border-radius:6px;text-align:left;transition:all .15s}
    .cr-toc-sub:hover{background:#f8fafc}
    .cr-toc-sub.active{background:#fff7ed}
    .cr-toc-sub-dot{font-size:10px;color:#cbd5e1;flex-shrink:0;margin-top:2px}
    .cr-toc-sub .cr-toc-lbl{font-size:11px;color:#94a3b8}
    .cr-toc-sub:hover .cr-toc-lbl,.cr-toc-sub.active .cr-toc-lbl{color:#f59e0b;font-weight:600}
    .cr-toc-div{height:1px;background:#f1f5f9;margin:12px 0}
    .cr-toc-foot{font-size:11px;font-weight:600;color:#94a3b8;display:flex;align-items:center;gap:5px;background:none;border:none;cursor:pointer;padding:0;transition:color .2s}
    .cr-toc-foot:hover{color:#f59e0b}
    .cr-content-wrap{background:#fff;border:1px solid #e2e8f0;border-radius:20px;padding:36px 40px;box-shadow:0 1px 8px rgba(0,0,0,.04)}
    .cr-rich{color:#475569;line-height:1.85;word-break:break-word;overflow-wrap:anywhere;font-size:15px}
    .cr-rich .cr-h1{font-size:24px;font-weight:900;color:#0f172a;margin:48px 0 16px;padding:0 0 12px;border-bottom:2px solid #f1f5f9;display:flex;align-items:center;gap:10px}
    .cr-rich .cr-h1::before{content:'';display:inline-block;width:5px;height:24px;background:linear-gradient(to bottom,#f59e0b,#ef4444);border-radius:4px;flex-shrink:0}
    .cr-rich .cr-h2{font-size:19px;font-weight:800;color:#1e293b;margin:32px 0 12px;padding:0 0 10px;border-bottom:1px solid #f1f5f9;display:flex;align-items:center;gap:10px}
    .cr-rich .cr-h2::before{content:'';display:inline-block;width:3px;height:18px;background:linear-gradient(to bottom,#f59e0b,#ef4444);border-radius:4px;flex-shrink:0}
    .cr-rich .cr-h3{font-size:16px;font-weight:700;color:#334155;margin:22px 0 8px;padding-left:12px;border-left:3px solid #e2e8f0}
    .cr-rich .cr-h4{font-size:14px;font-weight:700;color:#475569;margin:16px 0 6px;font-style:italic}
    .cr-rich h1{font-size:22px;font-weight:800;color:#0f172a;margin:40px 0 14px}
    .cr-rich p{margin-bottom:14px}
    .cr-rich ul{list-style:none;padding:0;margin:0 0 16px}
    .cr-rich ul li{position:relative;padding:4px 0 4px 22px;color:#475569}
    .cr-rich ul li::before{content:'';position:absolute;left:2px;top:12px;width:7px;height:7px;border-radius:50%;background:#f59e0b}
    .cr-rich ol{padding-left:20px;margin-bottom:16px}
    .cr-rich ol li{color:#475569;margin-bottom:6px}
    .cr-rich strong{color:#0f172a;font-weight:700}
    .cr-rich a{color:#f59e0b;text-decoration:underline}
    .cr-rich blockquote{border-left:3px solid #f59e0b;margin:16px 0;padding:10px 16px;background:#fff7ed;border-radius:0 8px 8px 0;color:#92400e;font-style:italic}
    .cr-contact{margin-top:40px;background:#0f172a;border-radius:16px;padding:32px}
    .cr-contact h3{font-size:18px;font-weight:800;color:#fff;margin:0 0 6px}
    .cr-contact p{font-size:13px;color:#64748b;margin:0 0 20px}
    .cr-ci-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}
    .cr-ci{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:12px 14px}
    .cr-ci-lbl{font-size:10px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:.08em;margin-bottom:4px}
    .cr-ci-val{font-size:13px;font-weight:600;color:#e2e8f0}
    .cr-zen{position:fixed;inset:0;background:#fff;z-index:999;overflow-y:auto;padding:48px}
    .cr-zen-close{position:fixed;top:20px;right:20px;display:flex;align-items:center;gap:8px;background:#0f172a;color:#fff;border:none;border-radius:10px;padding:8px 16px;font-size:13px;font-weight:700;cursor:pointer}
    .cr-zen-body{max-width:760px;margin:0 auto}
    .cr-zen-title{font-size:clamp(22px,4vw,36px);font-weight:900;color:#0f172a;margin-bottom:8px}
    .cr-zen-meta{font-size:13px;color:#94a3b8;margin-bottom:32px}
    .cr-zen-rich{color:#374151;line-height:2;font-size:16px}
    @media print{.cr-bar,.cr-hero,.cr-sidebar,.cr-contact{display:none!important}.cr-body{display:block!important;padding:0!important}.cr-content-wrap{box-shadow:none!important;border:none!important;padding:0!important}.cr-rich{font-size:12pt;line-height:1.6}}
    @keyframes sk-shim{0%{background-position:-600px 0}100%{background-position:600px 0}}
    .sk{background:linear-gradient(90deg,#e2e8f0 25%,#f1f5f9 50%,#e2e8f0 75%);background-size:600px 100%;animation:sk-shim 1.4s ease-in-out infinite;border-radius:6px}
    .sk-d{background:linear-gradient(90deg,rgba(255,255,255,.06) 25%,rgba(255,255,255,.12) 50%,rgba(255,255,255,.06) 75%);background-size:600px 100%;animation:sk-shim 1.4s ease-in-out infinite;border-radius:6px}
  `;

  if (loading) return (
    <>
      <style>{CSS}</style>
      <div className="cr-wrap">
        <div className="cr-bar">
          <div className="sk" style={{width:60,height:20}} />
          <div style={{display:"flex",gap:8}}>
            <div className="sk" style={{width:72,height:32,borderRadius:8}} />
            <div className="sk" style={{width:110,height:32,borderRadius:8}} />
          </div>
        </div>
        <div className="cr-hero"><div className="cr-hero-inner">
          <div className="sk-d" style={{width:120,height:22,marginBottom:16}} />
          <div className="sk-d" style={{width:"55%",height:40,marginBottom:12}} />
          <div className="sk-d" style={{width:"40%",height:16,marginBottom:28}} />
          <div style={{display:"flex",gap:10}}>{[140,110,110,130].map((w,i)=><div key={i} className="sk-d" style={{width:w,height:54,borderRadius:12}} />)}</div>
        </div></div>
        <div style={{maxWidth:1200,margin:"0 auto",padding:"40px 24px",display:"grid",gridTemplateColumns:"240px 1fr",gap:32}}>
          <div style={{background:"#fff",border:"1px solid #e2e8f0",borderRadius:16,padding:20}}>
            <div className="sk" style={{width:130,height:14,marginBottom:18}} />
            {[100,130,90,115,75].map((w,i)=><div key={i} className="sk" style={{width:w,height:12,marginBottom:14}} />)}
          </div>
          <div style={{background:"#fff",border:"1px solid #e2e8f0",borderRadius:20,padding:"36px 40px"}}>
            {[1,2,3].map(s=>(
              <div key={s} style={{marginBottom:36}}>
                <div className="sk" style={{width:"45%",height:22,marginBottom:16}} />
                {[100,95,88,92,100].map((p,i)=><div key={i} className="sk" style={{width:`${p}%`,height:13,marginBottom:10}} />)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );

  const contactInfo = [
    { icon: Mail, label: "Email", val: "support@kuremedi.com" },
    { icon: Phone, label: "Phone", val: "+91 85278 46863" },
    { icon: MapPin, label: "Address", val: "Sector 62, Noida, UP" },
    { icon: Clock, label: "Hours", val: "Mon–Sat 10AM–7PM" },
  ];

  return (
    <>
      <style>{CSS}</style>

      {zenMode && (
        <div className="cr-zen">
          <button className="cr-zen-close" onClick={() => setZenMode(false)}><X size={14} /> Exit Zen Mode</button>
          <button onClick={() => window.print()} style={{position:"fixed",top:20,right:160,display:"flex",alignItems:"center",gap:6,background:"#f1f5f9",border:"none",borderRadius:8,padding:"8px 14px",fontSize:12,fontWeight:700,cursor:"pointer",color:"#475569"}}>
            <Printer size={13} /> Print
          </button>
          <div className="cr-zen-body">
            <div className="cr-zen-title">{title}</div>
            <div className="cr-zen-meta">Effective: {effectiveDate} · v{version} · Updated: {lastUpdated}</div>
            <div className="cr-zen-rich" dangerouslySetInnerHTML={{ __html: processed }} />
          </div>
        </div>
      )}

      <div className="cr-wrap">
        <div className="cr-bar">
          <button className="cr-back" onClick={() => router.back()}><ChevronLeft size={15} /> Back</button>
          <div className="cr-bar-right">
            <button className="cr-btn cr-btn-out" onClick={() => window.print()}><Printer size={13} /> Print</button>
            <button className="cr-btn cr-btn-amber" onClick={() => setZenMode(true)}><Maximize2 size={13} /> Zen Mode</button>
          </div>
        </div>

        <div className="cr-hero">
          <div className="cr-hero-inner">
            <div className="cr-chip"><FileText size={11} /> Refund · Cancellation</div>
            <h1>{title}</h1>
            <p className="cr-hero-sub">
              KureMedi Lucent Bio is committed to fair order resolutions.
              This document explains our cancellation, return, and refund procedures.
            </p>
            <div className="cr-cards">
              {[
                { label: "Effective", val: effectiveDate },
                { label: "Version",   val: `v${version}` },
                { label: "Sections",  val: toc.length > 0 ? `${toc.length}` : "8+" },
                { label: "Platform",  val: "B2B Only" },
              ].map(({ label, val }) => (
                <div className="cr-card" key={label}>
                  <div className="cr-card-lbl">{label}</div>
                  <div className="cr-card-val">{val}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="cr-body">
          <aside className="cr-sidebar">
            <div className="cr-toc-card">
              <div className="cr-toc-head"><BookOpen size={12} /> Table of Contents</div>
              {toc.length > 0 ? (
                <nav>
                  {toc.map((item, i) => (
                    <div key={item.id}>
                      <button onClick={() => scrollTo(item.id)} className={`cr-toc-btn ${activeId === item.id ? "active" : ""}`}>
                        <span className="cr-toc-num">{i + 1}.</span>
                        <span className="cr-toc-lbl">{item.label}</span>
                      </button>
                      {item.children?.map((child) => (
                        <button key={child.id} onClick={() => scrollTo(child.id)} className={`cr-toc-sub ${activeId === child.id ? "active" : ""}`}>
                          <span className="cr-toc-sub-dot">›</span>
                          <span className="cr-toc-lbl">{child.label}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </nav>
              ) : (
                <p style={{fontSize:12,color:"#94a3b8",padding:"8px 0",lineHeight:1.5}}>
                  Use <strong>Heading 1/2</strong> in the admin editor to create TOC sections.
                </p>
              )}
              <div className="cr-toc-div" />
              <button className="cr-toc-foot" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}><ArrowUp size={12} /> Back to top</button>
            </div>
          </aside>

          <div>
            <div className="cr-content-wrap">
              <div style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:28,paddingBottom:20,borderBottom:"1px solid #f1f5f9"}}>
                <span style={{display:"inline-flex",alignItems:"center",gap:5,padding:"4px 12px",borderRadius:99,background:"#d1fae5",color:"#10b981",fontSize:12,fontWeight:700}}>
                  <span style={{width:7,height:7,borderRadius:"50%",background:"#10b981",display:"inline-block"}} /> Last Updated: {lastUpdated}
                </span>
                <span style={{display:"inline-flex",alignItems:"center",gap:5,padding:"4px 12px",borderRadius:99,background:"#fff7ed",color:"#f59e0b",fontSize:12,fontWeight:700}}>🇮🇳 Applicable in India</span>
                <span style={{display:"inline-flex",alignItems:"center",gap:5,padding:"4px 12px",borderRadius:99,background:"#fef2f2",color:"#ef4444",fontSize:12,fontWeight:700}}>B2B Orders Only</span>
              </div>
              <div className="cr-rich" dangerouslySetInnerHTML={{ __html: processed }} />
            </div>
            <div className="cr-contact">
              <h3>Need to raise a refund?</h3>
              <p>Our support team handles all cancellation and refund requests within 3–5 business days.</p>
              <div className="cr-ci-grid">
                {contactInfo.map(({ icon: Icon, label, val }) => (
                  <div className="cr-ci" key={label}>
                    <div className="cr-ci-lbl"><Icon size={10} style={{display:"inline",marginRight:4}} />{label}</div>
                    <div className="cr-ci-val">{val}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
