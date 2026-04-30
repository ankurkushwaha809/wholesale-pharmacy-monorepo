"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { ChevronLeft, Printer, ArrowUp, Loader2, ShieldCheck } from "lucide-react";
import * as api from "@/api";

export default function PrivacyPolicyPage() {
  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState("");
  const [showTop, setShowTop] = useState(false);
  const contentRef = useRef(null);

  useEffect(() => {
    api.getPolicies()
      .then((d) => setPolicy(d?.privacy || null))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  /* ── scroll-spy ── */
  useEffect(() => {
    const onScroll = () => {
      setShowTop(window.scrollY > 300);
      const els = document.querySelectorAll(".pp-h2");
      let cur = "";
      els.forEach((el) => {
        if (el.getBoundingClientRect().top < 140) cur = el.id;
      });
      setActiveId(cur);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollTo = useCallback((id) => {
    const el = document.getElementById(id);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 100, behavior: "smooth" });
  }, []);

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", background: "#111", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Loader2 style={{ width: 32, height: 32, color: "#ef4444", animation: "spin 1s linear infinite" }} />
      </div>
    );
  }

  const title = policy?.title || "Privacy Policy";
  const rawContent = policy?.content || "<p>Privacy policy content is being updated. Please check back later.</p>";

  /* inject IDs into h2 tags */
  let idx = 0;
  const processed = rawContent.replace(/<h2([^>]*)>(.*?)<\/h2>/gi, (_, attrs, inner) => {
    const id = `pp-s${idx++}`;
    return `<h2${attrs} id="${id}" class="pp-h2">${inner}</h2>`;
  });

  /* build TOC from h2 matches */
  const toc = [...rawContent.matchAll(/<h2[^>]*>(.*?)<\/h2>/gi)].map((m, i) => ({
    id: `pp-s${i}`,
    label: m[1].replace(/<[^>]+>/g, "").trim(),
  }));

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');

        .pp-root {
          min-height: 100vh;
          background: #111111;
          color: #e2e8f0;
          font-family: 'Inter', sans-serif;
        }

        /* ── top nav ── */
        .pp-nav {
          position: sticky; top: 0; z-index: 50;
          background: rgba(17,17,17,0.92);
          backdrop-filter: blur(12px);
          border-bottom: 1px solid #2a2a2a;
          display: flex; align-items: center; justify-content: space-between;
          padding: 12px 32px;
        }
        .pp-nav-back {
          display: flex; align-items: center; gap: 6px;
          color: #94a3b8; font-size: 13px; font-weight: 500;
          text-decoration: none; transition: color 0.2s;
        }
        .pp-nav-back:hover { color: #e2e8f0; }
        .pp-nav-actions { display: flex; align-items: center; gap: 10px; }
        .pp-btn-print {
          display: flex; align-items: center; gap-6px; gap: 6px;
          padding: 7px 16px; border-radius: 20px;
          border: 1px solid #3a3a3a; background: transparent;
          color: #cbd5e1; font-size: 12px; font-weight: 600;
          cursor: pointer; transition: all 0.2s;
        }
        .pp-btn-print:hover { border-color: #ef4444; color: #ef4444; background: rgba(239,68,68,0.06); }
        .pp-btn-zen {
          display: flex; align-items: center; gap: 6px;
          padding: 7px 16px; border-radius: 20px;
          background: #ef4444; border: none;
          color: #fff; font-size: 12px; font-weight: 700;
          cursor: pointer; transition: background 0.2s;
        }
        .pp-btn-zen:hover { background: #dc2626; }

        /* ── layout ── */
        .pp-layout {
          max-width: 1200px; margin: 0 auto;
          padding: 0 24px 80px;
          display: grid;
          grid-template-columns: 1fr 220px;
          gap: 48px;
          align-items: start;
        }
        @media (max-width: 900px) {
          .pp-layout { grid-template-columns: 1fr; }
          .pp-toc-col { display: none; }
        }

        /* ── hero ── */
        .pp-hero {
          text-align: center; padding: 56px 24px 48px;
          border-bottom: 1px solid #1e1e1e;
        }
        .pp-hero-tag {
          display: inline-flex; align-items: center; gap: 6px;
          background: rgba(239,68,68,0.12); border: 1px solid rgba(239,68,68,0.3);
          color: #f87171; font-size: 11px; font-weight: 700;
          letter-spacing: 0.08em; text-transform: uppercase;
          padding: 4px 12px; border-radius: 99px; margin-bottom: 20px;
        }
        .pp-hero h1 {
          font-size: clamp(28px, 5vw, 48px);
          font-weight: 900; color: #ffffff;
          letter-spacing: -0.02em; margin: 0 0 10px;
          text-transform: uppercase;
        }
        .pp-hero-date {
          font-size: 13px; color: #64748b; font-weight: 500; margin-bottom: 24px;
        }
        .pp-hero-banner {
          display: flex; align-items: center; justify-content: center;
          gap: 8px; max-width: 720px; margin: 0 auto;
          background: rgba(239,68,68,0.15);
          border: 1px solid rgba(239,68,68,0.35);
          border-radius: 10px; padding: 14px 20px;
          color: #fca5a5; font-size: 14px; font-weight: 500;
          line-height: 1.5;
        }
        .pp-hero-banner svg { flex-shrink: 0; color: #ef4444; }

        /* ── main content ── */
        .pp-content-col { padding: 40px 0; min-width: 0; }

        /* rich content styles */
        .pp-rich { color: #cbd5e1; line-height: 1.85; word-break: break-word; overflow-wrap: anywhere; }
        .pp-rich h1 { display: none; } /* hide duplicate H1 from CMS */
        .pp-rich .pp-h2 {
          font-size: 22px; font-weight: 800; color: #ffffff;
          margin: 48px 0 14px; padding-bottom: 10px;
          border-bottom: 1px solid #2a2a2a;
          scroll-margin-top: 100px;
        }
        .pp-rich h3 { font-size: 16px; font-weight: 700; color: #e2e8f0; margin: 24px 0 8px; }
        .pp-rich p { margin-bottom: 14px; color: #94a3b8; font-size: 15px; }
        .pp-rich ul { list-style: none; padding: 0; margin: 0 0 16px; }
        .pp-rich ul li {
          position: relative; padding: 5px 0 5px 20px;
          color: #94a3b8; font-size: 15px;
        }
        .pp-rich ul li::before {
          content: ''; position: absolute; left: 0; top: 14px;
          width: 6px; height: 6px; border-radius: 50%; background: #ef4444;
        }
        .pp-rich ol { padding-left: 20px; margin-bottom: 16px; }
        .pp-rich ol li { color: #94a3b8; font-size: 15px; margin-bottom: 6px; }
        .pp-rich strong { color: #e2e8f0; font-weight: 700; }
        .pp-rich a { color: #f87171; text-decoration: underline; }
        .pp-rich a:hover { color: #fca5a5; }
        .pp-rich blockquote {
          border-left: 3px solid #ef4444; margin: 16px 0;
          padding: 10px 16px; background: rgba(239,68,68,0.06);
          border-radius: 0 8px 8px 0; color: #fca5a5; font-style: italic;
        }

        /* ── TOC sidebar ── */
        .pp-toc-col { padding-top: 40px; }
        .pp-toc-inner {
          position: sticky; top: 90px;
          max-height: calc(100vh - 120px); overflow-y: auto;
        }
        .pp-toc-inner::-webkit-scrollbar { width: 3px; }
        .pp-toc-inner::-webkit-scrollbar-thumb { background: #3a3a3a; border-radius: 99px; }
        .pp-toc-title {
          font-size: 10px; font-weight: 800; letter-spacing: 0.14em;
          text-transform: uppercase; color: #ef4444; margin-bottom: 16px;
        }
        .pp-toc-list { list-style: none; padding: 0; margin: 0; }
        .pp-toc-item { margin-bottom: 2px; }
        .pp-toc-btn {
          display: flex; align-items: flex-start; gap: 8px;
          width: 100%; background: none; border: none;
          text-align: left; cursor: pointer; padding: 6px 8px;
          border-radius: 6px; transition: background 0.15s;
        }
        .pp-toc-btn:hover { background: rgba(255,255,255,0.04); }
        .pp-toc-btn.active { background: rgba(239,68,68,0.1); }
        .pp-toc-num {
          font-size: 10px; font-weight: 700; color: #ef4444;
          min-width: 18px; margin-top: 2px; flex-shrink: 0;
        }
        .pp-toc-label {
          font-size: 12px; font-weight: 500; color: #64748b;
          line-height: 1.4; transition: color 0.15s;
        }
        .pp-toc-btn:hover .pp-toc-label,
        .pp-toc-btn.active .pp-toc-label { color: #e2e8f0; }
        .pp-toc-back {
          margin-top: 20px; padding-top: 16px; border-top: 1px solid #2a2a2a;
          display: flex; align-items: center; justify-content: space-between;
        }
        .pp-toc-back-btn {
          background: none; border: none; cursor: pointer;
          font-size: 11px; font-weight: 600; color: #64748b;
          display: flex; align-items: center; gap: 4px; transition: color 0.2s;
        }
        .pp-toc-back-btn:hover { color: #ef4444; }

        /* ── contact footer ── */
        .pp-footer-card {
          margin-top: 48px; padding: 32px;
          background: #1a1a1a; border: 1px solid #2a2a2a;
          border-radius: 16px;
        }
        .pp-footer-card h3 { font-size: 18px; font-weight: 800; color: #fff; margin: 0 0 8px; }
        .pp-footer-card p { font-size: 14px; color: #64748b; margin: 0 0 20px; }
        .pp-footer-grid {
          display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 12px; margin-bottom: 20px;
        }
        .pp-footer-item {
          background: #111; border: 1px solid #2a2a2a;
          border-radius: 10px; padding: 12px 14px;
        }
        .pp-footer-item-label {
          font-size: 10px; font-weight: 700; letter-spacing: 0.1em;
          text-transform: uppercase; color: #ef4444; margin-bottom: 4px;
        }
        .pp-footer-item-val {
          font-size: 13px; font-weight: 600; color: #e2e8f0;
          word-break: break-all;
        }
        .pp-footer-item-val a { color: #f87171; text-decoration: none; }
        .pp-footer-item-val a:hover { text-decoration: underline; }
        .pp-footer-actions { display: flex; gap: 10px; flex-wrap: wrap; }
        .pp-footer-btn-primary {
          padding: 10px 24px; background: #ef4444; color: #fff;
          font-size: 13px; font-weight: 700; border-radius: 10px;
          text-decoration: none; transition: background 0.2s;
        }
        .pp-footer-btn-primary:hover { background: #dc2626; }
        .pp-footer-btn-sec {
          padding: 10px 24px; background: transparent; color: #94a3b8;
          font-size: 13px; font-weight: 600; border-radius: 10px;
          text-decoration: none; border: 1px solid #3a3a3a;
          transition: all 0.2s;
        }
        .pp-footer-btn-sec:hover { border-color: #ef4444; color: #f87171; }

        /* ── bottom links ── */
        .pp-bottom {
          display: flex; flex-wrap: wrap; justify-content: space-between;
          align-items: center; padding: 20px 0 0;
          border-top: 1px solid #1e1e1e;
          margin-top: 24px;
          font-size: 12px; color: #475569; gap: 12px;
        }
        .pp-bottom a { color: #475569; text-decoration: none; font-weight: 600; transition: color 0.2s; }
        .pp-bottom a:hover { color: #f87171; }

        /* ── scroll top btn ── */
        .pp-scroll-top {
          position: fixed; bottom: 24px; right: 24px; z-index: 99;
          width: 40px; height: 40px; border-radius: 50%;
          background: #ef4444; color: #fff; border: none; cursor: pointer;
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 4px 20px rgba(239,68,68,0.4);
          transition: all 0.3s; opacity: 0; pointer-events: none;
        }
        .pp-scroll-top.visible { opacity: 1; pointer-events: auto; }
        .pp-scroll-top:hover { background: #dc2626; transform: translateY(-2px); }

        @keyframes spin { to { transform: rotate(360deg); } }
        @media print {
          .pp-nav, .pp-toc-col, .pp-scroll-top, .pp-footer-actions { display: none !important; }
          .pp-root { background: #fff !important; color: #000 !important; }
          .pp-layout { grid-template-columns: 1fr !important; }
          .pp-rich p, .pp-rich li, .pp-rich ul li { color: #333 !important; }
          .pp-rich .pp-h2 { color: #000 !important; }
        }
      `}</style>

      <div className="pp-root">
        {/* ── NAV ── */}
        <nav className="pp-nav">
          <Link href="/" className="pp-nav-back">
            <ChevronLeft size={16} />
            Return to home page
          </Link>
          <div className="pp-nav-actions">
            <button className="pp-btn-print" onClick={() => window.print()}>
              <Printer size={14} />
              Print
            </button>
            <button
              className="pp-btn-zen"
              onClick={() => {
                const el = document.querySelector(".pp-content-col");
                if (el?.requestFullscreen) el.requestFullscreen();
              }}
            >
              Read in Zen Mode
            </button>
          </div>
        </nav>

        {/* ── HERO ── */}
        <div className="pp-hero">
          <div className="pp-hero-tag">
            <ShieldCheck size={12} />
            Legal Document
          </div>
          <h1>{title}</h1>
          <p className="pp-hero-date">Last Updated: April 30, 2026</p>
          <div className="pp-hero-banner">
            <ShieldCheck size={18} />
            This Privacy Policy will help you better understand how KureMedi Lucent Bio collects,
            uses, and protects your personal and business information as a licensed pharmaceutical partner.
          </div>
        </div>

        {/* ── MAIN LAYOUT ── */}
        <div className="pp-layout">
          {/* Content */}
          <div className="pp-content-col">
            <div
              className="pp-rich"
              dangerouslySetInnerHTML={{ __html: processed }}
            />

            {/* Contact Card */}
            <div className="pp-footer-card">
              <h3>Questions about this Policy?</h3>
              <p>Reach out to our compliance team for any privacy-related queries or data requests.</p>
              <div className="pp-footer-grid">
                {[
                  { label: "Email", val: <a href="mailto:support@kuremedi.com">support@kuremedi.com</a> },
                  { label: "Phone", val: <a href="tel:+918527846863">+91 85278 46863</a> },
                  { label: "Address", val: "Sector 62, Noida, UP 201309" },
                  { label: "Hours", val: "Mon–Sat, 10AM–7PM IST" },
                ].map(({ label, val }) => (
                  <div className="pp-footer-item" key={label}>
                    <div className="pp-footer-item-label">{label}</div>
                    <div className="pp-footer-item-val">{val}</div>
                  </div>
                ))}
              </div>
              <div className="pp-footer-actions">
                <Link href="/contact" className="pp-footer-btn-primary">Contact Support</Link>
                <Link href="/support" className="pp-footer-btn-sec">Live Chat</Link>
              </div>
            </div>

            {/* Bottom links */}
            <div className="pp-bottom">
              <span>© 2026 KureMedi Lucent Bio. All rights reserved.</span>
              <div style={{ display: "flex", gap: 16 }}>
                <Link href="/terms-and-conditions">Terms & Conditions</Link>
                <Link href="/cancellation-and-refund">Refund Policy</Link>
                <Link href="/policy">Policy Center</Link>
              </div>
            </div>
          </div>

          {/* ── TOC SIDEBAR ── */}
          <div className="pp-toc-col">
            <div className="pp-toc-inner">
              {toc.length > 0 && (
                <>
                  <p className="pp-toc-title">Table of Contents</p>
                  <ul className="pp-toc-list">
                    {toc.map((item, i) => (
                      <li className="pp-toc-item" key={item.id}>
                        <button
                          className={`pp-toc-btn ${activeId === item.id ? "active" : ""}`}
                          onClick={() => scrollTo(item.id)}
                        >
                          <span className="pp-toc-num">{i + 1}.</span>
                          <span className="pp-toc-label">{item.label.toUpperCase()}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="pp-toc-back">
                    <button
                      className="pp-toc-back-btn"
                      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                    >
                      Back to the top <ArrowUp size={12} />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Scroll-to-top FAB */}
        <button
          className={`pp-scroll-top ${showTop ? "visible" : ""}`}
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to top"
        >
          <ArrowUp size={18} />
        </button>
      </div>
    </>
  );
}
