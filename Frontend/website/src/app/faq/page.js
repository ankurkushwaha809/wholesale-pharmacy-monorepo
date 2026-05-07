"use client";
import React, { useState, useEffect, useCallback } from "react";
import { Search, ChevronDown, HelpCircle, Mail, Phone, MapPin, Clock, ChevronLeft, ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import * as api from "@/api";

export default function FAQPage() {
  const router = useRouter();
  const [policies, setPolicies] = useState(null);
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [openIndex, setOpenIndex] = useState(null);
  const [activeCategory, setActiveCategory] = useState("All");

  useEffect(() => {
    api.getPolicies()
      .then((d) => {
        setPolicies(d);
        setFaqs(d?.faq || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = faqs.filter(
    (item) =>
      (activeCategory === "All" || item.category === activeCategory) &&
      (item.q?.toLowerCase().includes(searchQuery.toLowerCase()) ||
       item.a?.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const categories = ["All", ...Array.from(new Set(faqs.map((f) => f.category).filter(Boolean)))];

  const CSS = `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
    *{box-sizing:border-box}
    .faq-wrap{background:#f8fafc;min-height:100vh;font-family:'Inter',sans-serif}
    .faq-bar{background:#fff;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;padding:10px 28px;position:sticky;top:0;z-index:50}
    .faq-back{display:flex;align-items:center;gap:5px;background:none;border:none;cursor:pointer;font-size:13px;font-weight:600;color:#64748b;padding:0;transition:color .2s}
    .faq-back:hover{color:#0f172a}
    .faq-hero{background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);padding:56px 28px 48px;text-align:center}
    .faq-hero-inner{max-width:640px;margin:0 auto}
    .faq-icon{display:inline-flex;align-items:center;justify-content:center;width:64px;height:64px;background:rgba(16,185,129,.15);border:1px solid rgba(16,185,129,.25);border-radius:20px;margin-bottom:20px}
    .faq-hero h1{font-size:clamp(26px,4vw,42px);font-weight:900;color:#fff;margin:0 0 12px;letter-spacing:-.02em;line-height:1.15}
    .faq-hero-sub{font-size:15px;color:#94a3b8;margin:0 0 32px;line-height:1.6}
    .faq-search-wrap{position:relative;max-width:520px;margin:0 auto}
    .faq-search-ico{position:absolute;left:16px;top:50%;transform:translateY(-50%);color:#94a3b8;pointer-events:none}
    .faq-search{width:100%;padding:14px 16px 14px 44px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.08);color:#fff;font-size:14px;font-family:'Inter',sans-serif;outline:none;transition:all .2s}
    .faq-search::placeholder{color:#475569}
    .faq-search:focus{background:rgba(255,255,255,.12);border-color:rgba(16,185,129,.5);box-shadow:0 0 0 3px rgba(16,185,129,.1)}

    .faq-body{max-width:820px;margin:0 auto;padding:40px 24px 80px}
    .faq-stats{display:flex;justify-content:center;gap:24px;margin-bottom:32px;flex-wrap:wrap}
    .faq-stat{text-align:center}
    .faq-stat-num{font-size:28px;font-weight:900;color:#0f172a;line-height:1}
    .faq-stat-lbl{font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.08em;margin-top:2px}

    .faq-cats{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:28px}
    .faq-cat{padding:6px 16px;border-radius:99px;font-size:12px;font-weight:700;cursor:pointer;border:none;transition:all .2s}
    .faq-cat-off{background:#f1f5f9;color:#64748b}
    .faq-cat-off:hover{background:#e2e8f0}
    .faq-cat-on{background:linear-gradient(135deg,#10b981,#059669);color:#fff;box-shadow:0 4px 12px rgba(16,185,129,.3)}

    .faq-list{display:flex;flex-direction:column;gap:12px}
    .faq-item{background:#fff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;transition:box-shadow .2s}
    .faq-item:hover{box-shadow:0 4px 16px rgba(0,0,0,.06)}
    .faq-item.open{border-color:#a7f3d0;box-shadow:0 4px 20px rgba(16,185,129,.1)}
    .faq-q{width:100%;display:flex;align-items:center;justify-content:space-between;padding:20px 24px;background:none;border:none;cursor:pointer;text-align:left;gap:12px}
    .faq-q-left{display:flex;align-items:center;gap:14px}
    .faq-q-num{width:28px;height:28px;border-radius:8px;background:#f0fdf4;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#10b981;flex-shrink:0}
    .faq-item.open .faq-q-num{background:#10b981;color:#fff}
    .faq-q-text{font-size:15px;font-weight:700;color:#0f172a;line-height:1.4}
    .faq-chevron{color:#94a3b8;transition:transform .3s;flex-shrink:0}
    .faq-item.open .faq-chevron{transform:rotate(180deg);color:#10b981}
    .faq-a-wrap{max-height:0;overflow:hidden;transition:max-height .35s ease}
    .faq-a-wrap.open{max-height:3000px}
    .faq-a{padding:0 24px 20px 66px;font-size:14px;color:#475569;line-height:1.8;border-top:1px solid #f0fdf4;white-space:pre-wrap}
    .faq-a p{margin:12px 0 0}

    .faq-empty{text-align:center;padding:60px 24px;background:#fff;border-radius:20px;border:1px solid #e2e8f0}
    .faq-empty-icon{font-size:40px;margin-bottom:12px}
    .faq-empty h3{font-size:18px;font-weight:800;color:#0f172a;margin:0 0 8px}
    .faq-empty p{font-size:14px;color:#64748b}

    .faq-cta{margin-top:48px;background:linear-gradient(135deg,#0f172a,#1e293b);border-radius:24px;padding:40px;display:grid;grid-template-columns:1fr auto;gap:24px;align-items:center}
    @media(max-width:640px){.faq-cta{grid-template-columns:1fr}}
    .faq-cta h2{font-size:22px;font-weight:900;color:#fff;margin:0 0 6px}
    .faq-cta p{font-size:13px;color:#64748b;margin:0 0 16px}
    .faq-ci-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
    .faq-ci{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:10px 12px}
    .faq-ci-lbl{font-size:10px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:.06em;margin-bottom:3px}
    .faq-ci-val{font-size:12px;font-weight:600;color:#e2e8f0}
    .faq-cta-btn{display:inline-flex;align-items:center;gap:8px;padding:12px 24px;background:linear-gradient(135deg,#10b981,#059669);color:#fff;font-size:13px;font-weight:800;border-radius:12px;border:none;cursor:pointer;transition:all .2s;white-space:nowrap;text-decoration:none}
    .faq-cta-btn:hover{opacity:.9;transform:translateY(-1px)}

    @keyframes sk-shim{0%{background-position:-600px 0}100%{background-position:600px 0}}
    .sk{background:linear-gradient(90deg,#e2e8f0 25%,#f1f5f9 50%,#e2e8f0 75%);background-size:600px 100%;animation:sk-shim 1.4s ease-in-out infinite;border-radius:8px}
    .sk-d{background:linear-gradient(90deg,rgba(255,255,255,.06) 25%,rgba(255,255,255,.12) 50%,rgba(255,255,255,.06) 75%);background-size:600px 100%;animation:sk-shim 1.4s ease-in-out infinite;border-radius:8px}
  `;

  if (loading) return (
    <>
      <style>{CSS}</style>
      <div className="faq-wrap">
        <div className="faq-bar">
          <div className="sk" style={{width:60,height:20}} />
        </div>
        <div className="faq-hero">
          <div className="faq-hero-inner">
            <div className="sk-d" style={{width:64,height:64,borderRadius:20,margin:"0 auto 20px"}} />
            <div className="sk-d" style={{width:"60%",height:42,margin:"0 auto 12px"}} />
            <div className="sk-d" style={{width:"45%",height:16,margin:"0 auto 32px"}} />
            <div className="sk-d" style={{width:"100%",height:52,borderRadius:14}} />
          </div>
        </div>
        <div className="faq-body">
          {[1,2,3,4,5].map(i => (
            <div key={i} className="sk" style={{height:72,marginBottom:12}} />
          ))}
        </div>
      </div>
    </>
  );

  const contactInfo = [
    { icon: Mail, label: "Email", val: policies?.contact?.email || "support@kuremedi.com" },
    { icon: Phone, label: "Phone", val: policies?.contact?.phone || "+91 85278 46863" },
    { icon: MapPin, label: "Address", val: policies?.contact?.address || "Sector 62, Noida, UP" },
    { icon: Clock, label: "Hours", val: policies?.contact?.hours || "Mon–Sat 10AM–7PM" },
  ];

  return (
    <>
      <style>{CSS}</style>
      <div className="faq-wrap">
        {/* Bar */}
        <div className="faq-bar">
          <button className="faq-back" onClick={() => router.back()}>
            <ChevronLeft size={15} /> Back
          </button>
          {filtered.length > 0 && (
            <span style={{fontSize:12,color:"#94a3b8",fontWeight:600}}>{filtered.length} answer{filtered.length !== 1 ? "s" : ""}</span>
          )}
        </div>

        {/* Hero */}
        <div className="faq-hero">
          <div className="faq-hero-inner">
            <div className="faq-icon"><HelpCircle size={28} color="#10b981" /></div>
            <h1>How can we help?</h1>
            <p className="faq-hero-sub">
              Browse our frequently asked questions or search for a specific topic.
            </p>
            <div className="faq-search-wrap">
              <Search size={18} className="faq-search-ico" />
              <input
                className="faq-search"
                type="text"
                placeholder="Search for answers…"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setOpenIndex(null); }}
              />
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="faq-body">
          {/* Stats */}
          <div className="faq-stats">
            {[
              { num: faqs.length || "0", lbl: "Total Questions" },
              { num: categories.length - 1 || "—", lbl: "Categories" },
              { num: filtered.length, lbl: "Showing" },
            ].map(({ num, lbl }) => (
              <div className="faq-stat" key={lbl}>
                <div className="faq-stat-num">{num}</div>
                <div className="faq-stat-lbl">{lbl}</div>
              </div>
            ))}
          </div>

          {/* Category filters */}
          {categories.length > 1 && (
            <div className="faq-cats">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => { setActiveCategory(cat); setOpenIndex(null); }}
                  className={`faq-cat ${activeCategory === cat ? "faq-cat-on" : "faq-cat-off"}`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {/* FAQ list */}
          {filtered.length > 0 ? (
            <div className="faq-list">
              {filtered.map((item, index) => (
                <div key={index} className={`faq-item ${openIndex === index ? "open" : ""}`}>
                  <button className="faq-q" onClick={() => setOpenIndex(openIndex === index ? null : index)}>
                    <div className="faq-q-left">
                      <span className="faq-q-num">{index + 1}</span>
                      <span className="faq-q-text">{item.q}</span>
                    </div>
                    <ChevronDown size={18} className="faq-chevron" />
                  </button>
                  <div className={`faq-a-wrap ${openIndex === index ? "open" : ""}`}>
                    <div className="faq-a"><p>{item.a}</p></div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="faq-empty">
              <div className="faq-empty-icon">🔍</div>
              <h3>No results found</h3>
              <p>Try a different search term or browse all questions by clearing the filter.</p>
              <button onClick={() => { setSearchQuery(""); setActiveCategory("All"); }} style={{marginTop:16,padding:"8px 20px",background:"#10b981",color:"#fff",border:"none",borderRadius:10,fontWeight:700,fontSize:13,cursor:"pointer"}}>
                Clear Search
              </button>
            </div>
          )}

          {/* CTA */}
          <div className="faq-cta">
            <div>
              <h2>Still have questions?</h2>
              <p>Our support team is available Monday–Saturday 10AM to 7PM.</p>
              <div className="faq-ci-grid">
                {contactInfo.map(({ icon: Icon, label, val }) => (
                  <div className="faq-ci" key={label}>
                    <div className="faq-ci-lbl"><Icon size={9} style={{display:"inline",marginRight:4}} />{label}</div>
                    <div className="faq-ci-val">{val}</div>
                  </div>
                ))}
              </div>
            </div>
            <a href="/contact" className="faq-cta-btn">
              <Mail size={14} /> Get in Touch
            </a>
          </div>

          {/* Back to top */}
          <div style={{textAlign:"center",marginTop:32}}>
            <button onClick={() => window.scrollTo({top:0,behavior:"smooth"})} style={{display:"inline-flex",alignItems:"center",gap:6,background:"none",border:"none",cursor:"pointer",fontSize:12,fontWeight:700,color:"#94a3b8"}}>
              <ArrowUp size={13} /> Back to top
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
