"use client";
import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { ChevronLeft, Printer, ArrowUp, ShieldCheck, X, Maximize2, Mail, Phone, MapPin, Clock, BookOpen } from "lucide-react";
import { useRouter } from "next/navigation";
import * as api from "@/api";

export default function PrivacyPolicyPage() {
  const router = useRouter();
  const [policy, setPolicy] = useState(null);
  const [activeId, setActiveId] = useState("");
  const [showTop, setShowTop] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getPolicies()
      .then((d) => setPolicy(d?.privacy || null))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    document.body.style.overflow = zenMode ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [zenMode]);

  useEffect(() => {
    const fn = () => {
      setShowTop(window.scrollY > 400);
      let cur = "";
      document.querySelectorAll(".pp-h1, .pp-h2").forEach((el) => {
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

  const title = policy?.title || "Privacy Policy";
  const raw = policy?.content || "<p>Content is being updated. Please check back soon.</p>";

  /* Helper: strip tags and decode HTML entities for clean TOC labels */
  const decodeLabel = (html) =>
    html
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/\s+/g, " ")
      .trim();

  /* Normalised title for comparison — strip trailing digits added by Quill */
  const cleanTitle = title.replace(/\d+$/, "").replace(/\s+/g, " ").trim().toLowerCase();

  /* Skip a heading only if it genuinely looks like the policy title (20-char prefix match) */
  const isTitleHeading = (html) => {
    if (!cleanTitle || cleanTitle.length < 5) return false;
    const text = decodeLabel(html).toLowerCase();
    const checkLen = Math.min(20, cleanTitle.length, text.length);
    if (checkLen < 5) return false;
    return text.slice(0, checkLen) === cleanTitle.slice(0, checkLen);
  };

  /* Build TOC items while processing — collect h1 and h2 only (h3/h4 excluded from TOC) */
  const tocItems = [];
  let si = 0;
  let firstChecked = false;

  const processed = raw.replace(/<h([1234])([^>]*)>([\s\S]*?)<\/h\1>/gi, (_, level, attrs, inner) => {
    /* Check first heading — skip only if it matches the title */
    if (!firstChecked) {
      firstChecked = true;
      if (isTitleHeading(inner)) return ""; /* skip title duplicate */
    }
    const id = `pp-s${si++}`;
    const lvl = parseInt(level);
    /* h1 and h2 get IDs and go into TOC; h3/h4 just get class */
    if (lvl <= 2) {
      const label = decodeLabel(inner);
      if (label.length > 0 && label.length <= 100) {
        tocItems.push({ id, label, level: lvl });
      }
      return `<h${level}${attrs} id="${id}" class="pp-h pp-h${level}" style="scroll-margin-top:110px">${inner}</h${level}>`;
    }
    return `<h${level}${attrs} class="pp-h pp-h${level}">${inner}</h${level}>`;
  });

  /* Build hierarchical TOC: h1 = parent, h2 = indented children */
  const toc = [];
  let lastH1 = null;
  tocItems.forEach((item) => {
    if (item.level === 1) {
      const entry = { ...item, children: [] };
      toc.push(entry);
      lastH1 = entry;
    } else {
      if (lastH1) {
        lastH1.children.push(item);
      } else {
        toc.push({ ...item, children: [] }); /* orphan h2 */
      }
    }
  });

  /* ── Skeleton loading ── */
  if (loading) return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
        .sk-wrap { background: #f8fafc; min-height: 100vh; font-family: 'Inter', sans-serif; }
        .sk-bar { background: #fff; border-bottom: 1px solid #e2e8f0; padding: 10px 28px; display: flex; align-items: center; justify-content: space-between; }
        .sk-hero { background: linear-gradient(135deg, #0f172a, #1e293b); padding: 48px 28px 40px; }
        .sk-hero-inner { max-width: 900px; margin: 0 auto; }
        .sk-body { max-width: 1200px; margin: 0 auto; padding: 40px 24px 80px; display: grid; grid-template-columns: 240px 1fr; gap: 32px; }
        @media (max-width: 900px) { .sk-body { grid-template-columns: 1fr; } .sk-toc { display: none; } }
        .sk-toc-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; }
        .sk-content-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 20px; padding: 36px 40px; }

        /* shimmer */
        @keyframes sk-shimmer {
          0% { background-position: -600px 0; }
          100% { background-position: 600px 0; }
        }
        .sk {
          background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%);
          background-size: 600px 100%;
          animation: sk-shimmer 1.4s ease-in-out infinite;
          border-radius: 6px;
        }
        .sk-dark {
          background: linear-gradient(90deg, rgba(255,255,255,0.06) 25%, rgba(255,255,255,0.12) 50%, rgba(255,255,255,0.06) 75%);
          background-size: 600px 100%;
          animation: sk-shimmer 1.4s ease-in-out infinite;
          border-radius: 6px;
        }
      `}</style>

      <div className="sk-wrap">
        {/* Bar */}
        <div className="sk-bar">
          <div className="sk" style={{ width: 60, height: 20 }} />
          <div style={{ display: "flex", gap: 8 }}>
            <div className="sk" style={{ width: 72, height: 32, borderRadius: 8 }} />
            <div className="sk" style={{ width: 110, height: 32, borderRadius: 8 }} />
          </div>
        </div>

        {/* Hero */}
        <div className="sk-hero">
          <div className="sk-hero-inner">
            <div className="sk-dark" style={{ width: 120, height: 22, marginBottom: 16 }} />
            <div className="sk-dark" style={{ width: "55%", height: 40, marginBottom: 12 }} />
            <div className="sk-dark" style={{ width: "40%", height: 16, marginBottom: 6 }} />
            <div className="sk-dark" style={{ width: "30%", height: 16, marginBottom: 28 }} />
            <div style={{ display: "flex", gap: 10 }}>
              {[140, 110, 110, 130].map((w, i) => (
                <div key={i} className="sk-dark" style={{ width: w, height: 54, borderRadius: 12 }} />
              ))}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="sk-body">
          {/* TOC sidebar */}
          <div className="sk-toc">
            <div className="sk-toc-card">
              <div className="sk" style={{ width: 130, height: 14, marginBottom: 18 }} />
              {[100, 130, 90, 115, 75, 120, 80, 100, 95, 110].map((w, i) => (
                <div key={i} className="sk" style={{ width: w, height: 12, marginBottom: 14 }} />
              ))}
            </div>
          </div>

          {/* Content */}
          <div className="sk-content-card">
            {/* chips */}
            <div style={{ display: "flex", gap: 8, marginBottom: 28, paddingBottom: 20, borderBottom: "1px solid #f1f5f9" }}>
              {[140, 130, 110].map((w, i) => (
                <div key={i} className="sk" style={{ width: w, height: 24, borderRadius: 99 }} />
              ))}
            </div>
            {/* Repeated section blocks */}
            {[1, 2, 3].map((s) => (
              <div key={s} style={{ marginBottom: 36 }}>
                <div className="sk" style={{ width: "45%", height: 22, marginBottom: 16 }} />
                {[100, 95, 88, 92, 100, 78].map((p, i) => (
                  <div key={i} className="sk" style={{ width: `${p}%`, height: 13, marginBottom: 10 }} />
                ))}
                <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                  <div className="sk" style={{ width: 8, height: 8, borderRadius: "50%", marginTop: 3, flexShrink: 0 }} />
                  <div className="sk" style={{ width: "80%", height: 13 }} />
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  <div className="sk" style={{ width: 8, height: 8, borderRadius: "50%", marginTop: 3, flexShrink: 0 }} />
                  <div className="sk" style={{ width: "65%", height: 13 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');

        .pp-wrap { background: #f8fafc; min-height: 100vh; font-family: 'Inter', sans-serif; }

        /* ── Top bar ── */
        .pp-bar {
          background: #fff; border-bottom: 1px solid #e2e8f0;
          display: flex; align-items: center; justify-content: space-between;
          padding: 10px 28px; gap: 12px;
        }
        .pp-back-btn {
          display: flex; align-items: center; gap: 5px;
          background: none; border: none; cursor: pointer;
          font-size: 13px; font-weight: 600; color: #64748b;
          padding: 0; transition: color 0.2s;
        }
        .pp-back-btn:hover { color: #0f172a; }
        .pp-bar-right { display: flex; align-items: center; gap: 8px; }
        .pp-bar-btn {
          display: flex; align-items: center; gap: 5px;
          padding: 7px 14px; border-radius: 8px; font-size: 12px;
          font-weight: 600; cursor: pointer; transition: all 0.2s; border: none;
        }
        .pp-bar-btn-outline {
          background: #f1f5f9; color: #475569; border: 1px solid #e2e8f0;
        }
        .pp-bar-btn-outline:hover { background: #e2e8f0; color: #0f172a; }
        .pp-bar-btn-red { background: #ef4444; color: #fff; }
        .pp-bar-btn-red:hover { background: #dc2626; }

        /* ── Hero ── */
        .pp-hero {
          background: linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%);
          padding: 48px 28px 40px;
          position: relative; overflow: hidden;
        }
        .pp-hero::before {
          content: ''; position: absolute; inset: 0;
          background: radial-gradient(ellipse at 70% 50%, rgba(99,102,241,0.15), transparent 60%);
        }
        .pp-hero-inner { max-width: 900px; margin: 0 auto; position: relative; z-index: 1; }
        .pp-hero-chip {
          display: inline-flex; align-items: center; gap: 6px;
          background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15);
          color: #94a3b8; font-size: 11px; font-weight: 700;
          padding: 4px 12px; border-radius: 99px; margin-bottom: 16px;
          letter-spacing: 0.06em; text-transform: uppercase;
        }
        .pp-hero h1 {
          font-size: clamp(24px,4vw,40px); font-weight: 900; color: #fff;
          margin: 0 0 12px; letter-spacing: -0.02em; line-height: 1.15;
        }
        .pp-hero-sub { font-size: 14px; color: #94a3b8; margin: 0 0 24px; line-height: 1.6; max-width: 560px; }
        .pp-cards {
          display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
          gap: 10px; max-width: 600px;
        }
        .pp-card {
          background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1);
          border-radius: 12px; padding: 12px 14px;
        }
        .pp-card-label { font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 4px; }
        .pp-card-val { font-size: 13px; font-weight: 700; color: #e2e8f0; }

        /* ── Main layout ── */
        .pp-body { max-width: 1200px; margin: 0 auto; padding: 40px 24px 80px; display: grid; grid-template-columns: 240px 1fr; gap: 32px; align-items: start; }
        @media (max-width: 900px) { .pp-body { grid-template-columns: 1fr; } .pp-sidebar { display: none; } }

        /* ── TOC sidebar ── */
        .pp-sidebar { position: sticky; top: 24px; }
        .pp-toc-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; box-shadow: 0 1px 8px rgba(0,0,0,0.04); }
        .pp-toc-head { font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 14px; display: flex; align-items: center; gap: 6px; }
        .pp-toc-btn {
          display: flex; align-items: flex-start; gap: 8px; width: 100%;
          background: none; border: none; cursor: pointer; padding: 6px 8px;
          border-radius: 8px; text-align: left; transition: all 0.15s;
        }
        .pp-toc-btn:hover { background: #f8fafc; }
        .pp-toc-btn.active { background: #eff6ff; }
        .pp-toc-num { font-size: 10px; font-weight: 800; color: #3b82f6; min-width: 18px; margin-top: 2px; flex-shrink: 0; }
        .pp-toc-btn.active .pp-toc-num { color: #2563eb; }
        .pp-toc-lbl { font-size: 12px; font-weight: 500; color: #64748b; line-height: 1.4; transition: color 0.15s; }
        .pp-toc-btn:hover .pp-toc-lbl, .pp-toc-btn.active .pp-toc-lbl { color: #1e293b; font-weight: 600; }
        .pp-toc-divider { height: 1px; background: #f1f5f9; margin: 12px 0; }
        .pp-toc-foot { font-size: 11px; font-weight: 600; color: #94a3b8; display: flex; align-items: center; gap: 5px; background: none; border: none; cursor: pointer; padding: 0; transition: color 0.2s; }
        /* ── TOC sub-items (h2 under h1) ── */
        .pp-toc-sub {
          display: flex; align-items: flex-start; gap: 6px; width: 100%;
          background: none; border: none; cursor: pointer;
          padding: 4px 8px 4px 24px; border-radius: 6px;
          text-align: left; transition: all 0.15s;
        }
        .pp-toc-sub:hover { background: #f8fafc; }
        .pp-toc-sub.active { background: #eff6ff; }
        .pp-toc-sub-dot { font-size: 10px; color: #cbd5e1; flex-shrink: 0; margin-top: 2px; }
        .pp-toc-sub .pp-toc-lbl { font-size: 11px; color: #94a3b8; }
        .pp-toc-sub:hover .pp-toc-lbl, .pp-toc-sub.active .pp-toc-lbl { color: #3b82f6; font-weight: 600; }

        /* ── Content ── */
        .pp-content-wrap { background: #fff; border: 1px solid #e2e8f0; border-radius: 20px; padding: 36px 40px; box-shadow: 0 1px 8px rgba(0,0,0,0.04); }

        /* rich content */
        .pp-rich { color: #475569; line-height: 1.85; word-break: break-word; overflow-wrap: anywhere; font-size: 15px; }
        /* ── Heading sizes (h1 largest → h4 smallest) ── */
        .pp-rich .pp-h1 {
          font-size: 24px; font-weight: 900; color: #0f172a;
          margin: 48px 0 16px; padding: 0 0 12px;
          border-bottom: 2px solid #f1f5f9;
          display: flex; align-items: center; gap: 10px;
        }
        .pp-rich .pp-h1::before {
          content: ''; display: inline-block; width: 5px; height: 24px;
          background: linear-gradient(to bottom, #3b82f6, #6366f1);
          border-radius: 4px; flex-shrink: 0;
        }
        .pp-rich .pp-h2 {
          font-size: 19px; font-weight: 800; color: #1e293b;
          margin: 32px 0 12px; padding: 0 0 10px;
          border-bottom: 1px solid #f1f5f9;
          display: flex; align-items: center; gap: 10px;
        }
        .pp-rich .pp-h2::before {
          content: ''; display: inline-block; width: 3px; height: 18px;
          background: linear-gradient(to bottom, #3b82f6, #6366f1);
          border-radius: 4px; flex-shrink: 0;
        }
        .pp-rich .pp-h3 { font-size: 16px; font-weight: 700; color: #334155; margin: 22px 0 8px; padding-left: 12px; border-left: 3px solid #e2e8f0; }
        .pp-rich .pp-h4 { font-size: 14px; font-weight: 700; color: #475569; margin: 16px 0 6px; font-style: italic; }
        .pp-rich h1 { font-size: 22px; font-weight: 800; color: #0f172a; margin: 40px 0 14px; } /* fallback */
        .pp-rich p { margin-bottom: 14px; }
        .pp-rich ul { list-style: none; padding: 0; margin: 0 0 16px; }
        .pp-rich ul li { position: relative; padding: 4px 0 4px 22px; color: #475569; }
        .pp-rich ul li::before { content: ''; position: absolute; left: 2px; top: 12px; width: 7px; height: 7px; border-radius: 50%; background: #3b82f6; }
        .pp-rich ol { padding-left: 20px; margin-bottom: 16px; }
        .pp-rich ol li { color: #475569; margin-bottom: 6px; }
        .pp-rich strong { color: #0f172a; font-weight: 700; }
        .pp-rich a { color: #3b82f6; text-decoration: underline; }
        .pp-rich a:hover { color: #2563eb; }
        .pp-rich blockquote { border-left: 3px solid #3b82f6; margin: 16px 0; padding: 10px 16px; background: #eff6ff; border-radius: 0 8px 8px 0; color: #1d4ed8; font-style: italic; }

        /* ── contact card ── */
        .pp-contact { margin-top: 40px; background: #0f172a; border-radius: 16px; padding: 32px; }
        .pp-contact h3 { font-size: 18px; font-weight: 800; color: #fff; margin: 0 0 6px; }
        .pp-contact p { font-size: 13px; color: #64748b; margin: 0 0 20px; }
        .pp-contact-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px,1fr)); gap: 10px; margin-bottom: 20px; }
        .pp-ci { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px 14px; }
        .pp-ci-lbl { font-size: 10px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 4px; }
        .pp-ci-val { font-size: 13px; font-weight: 600; color: #e2e8f0; word-break: break-all; }
        .pp-ci-val a { color: #93c5fd; text-decoration: none; }
        .pp-ci-val a:hover { text-decoration: underline; }
        .pp-contact-btns { display: flex; gap: 10px; flex-wrap: wrap; }
        .pp-cbtn-p { padding: 10px 22px; background: #3b82f6; color: #fff; font-size: 13px; font-weight: 700; border-radius: 10px; text-decoration: none; transition: background 0.2s; }
        .pp-cbtn-p:hover { background: #2563eb; }
        .pp-cbtn-s { padding: 10px 22px; background: rgba(255,255,255,0.08); color: #94a3b8; font-size: 13px; font-weight: 600; border-radius: 10px; text-decoration: none; border: 1px solid rgba(255,255,255,0.1); transition: all 0.2s; }
        .pp-cbtn-s:hover { background: rgba(255,255,255,0.12); color: #e2e8f0; }

        /* ── footer links ── */
        .pp-foot { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; padding: 18px 0 0; border-top: 1px solid #f1f5f9; margin-top: 20px; font-size: 12px; color: #94a3b8; gap: 12px; }
        .pp-foot a { color: #94a3b8; text-decoration: none; font-weight: 600; transition: color 0.2s; }
        .pp-foot a:hover { color: #3b82f6; }

        /* ── FAB ── */
        .pp-fab { position: fixed; bottom: 24px; right: 24px; z-index: 99; width: 42px; height: 42px; border-radius: 50%; background: #3b82f6; color: #fff; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 20px rgba(59,130,246,0.4); transition: all 0.3s; opacity: 0; pointer-events: none; }
        .pp-fab.show { opacity: 1; pointer-events: auto; }
        .pp-fab:hover { background: #2563eb; transform: translateY(-2px); }

        /* ── Zen mode ── */
        .pp-zen { position: fixed; inset: 0; z-index: 999; background: #fff; overflow-y: auto; animation: zenIn 0.2s ease; }
        @keyframes zenIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        .pp-zen-bar { position: sticky; top: 0; background: rgba(255,255,255,0.96); backdrop-filter: blur(8px); border-bottom: 1px solid #f1f5f9; padding: 10px 28px; display: flex; align-items: center; justify-content: space-between; z-index: 10; }
        .pp-zen-label { font-size: 12px; font-weight: 700; color: #94a3b8; display: flex; align-items: center; gap: 6px; letter-spacing: 0.04em; }
        .pp-zen-actions { display: flex; gap: 8px; }
        .pp-zen-body { max-width: 700px; margin: 0 auto; padding: 40px 24px 80px; }
        .pp-zen-title { font-size: clamp(22px,4vw,34px); font-weight: 900; color: #0f172a; margin: 0 0 6px; letter-spacing: -0.02em; }
        .pp-zen-date { font-size: 13px; color: #94a3b8; margin: 0 0 24px; }
        .pp-zen-line { height: 3px; background: linear-gradient(to right, #3b82f6, #6366f1, transparent); border-radius: 99px; margin-bottom: 32px; }

        @media print {
          .pp-bar, .pp-hero, .pp-sidebar, .pp-fab, .pp-contact-btns, .pp-foot { display: none !important; }
          .pp-body { grid-template-columns: 1fr !important; padding: 0 !important; }
          .pp-content-wrap { border: none !important; box-shadow: none !important; padding: 0 !important; }
          .pp-wrap { background: #fff !important; }
          .pp-rich { color: #000 !important; }
          .pp-rich .pp-h2 { color: #000 !important; border-color: #ccc !important; }
          .pp-rich .pp-h2::before { display: none !important; }
          .pp-rich p, .pp-rich li { color: #333 !important; }
          .pp-rich strong { color: #000 !important; }
          .pp-contact { display: none !important; }
        }
      `}</style>

      <div className="pp-wrap">

        {/* ── TOP BAR ── */}
        <div className="pp-bar">
          <button className="pp-back-btn" onClick={() => router.back()}>
            <ChevronLeft size={15} /> Back
          </button>
          <div className="pp-bar-right">
            <button className="pp-bar-btn pp-bar-btn-outline" onClick={() => window.print()}>
              <Printer size={13} /> Print
            </button>
            <button className="pp-bar-btn pp-bar-btn-red" onClick={() => setZenMode(true)}>
              <Maximize2 size={13} /> Zen Mode
            </button>
          </div>
        </div>

        {/* ── HERO ── */}
        <div className="pp-hero">
          <div className="pp-hero-inner">
            <div className="pp-hero-chip">
              <ShieldCheck size={11} /> Privacy & Legal
            </div>
            <h1>{title}</h1>
            <p className="pp-hero-sub">
              KureMedi Lucent Bio is committed to protecting your data.
              This document explains exactly how we collect, use, and safeguard your information.
            </p>
            <div className="pp-cards">
              {[
                { label: "Effective", val: "Apr 30, 2026" },
                { label: "Sections",  val: `${toc.length || 12}+` },
                { label: "Platform",  val: "B2B Only" },
                { label: "Jurisdiction", val: "India" },
              ].map(({ label, val }) => (
                <div className="pp-card" key={label}>
                  <div className="pp-card-label">{label}</div>
                  <div className="pp-card-val">{val}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── BODY ── */}
        <div className="pp-body">

          {/* TOC */}
          <aside className="pp-sidebar">
            <div className="pp-toc-card">
              <div className="pp-toc-head">
                <BookOpen size={12} /> Table of Contents
              </div>
              {toc.length > 0 ? (
                <nav>
                  {toc.map((item, si) => (
                    <div key={item.id}>
                      {/* H1 — main TOC entry */}
                      <button
                        onClick={() => scrollTo(item.id)}
                        className={`pp-toc-btn ${activeId === item.id ? "active" : ""}`}
                      >
                        <span className="pp-toc-num">{si + 1}.</span>
                        <span className="pp-toc-lbl">{item.label}</span>
                      </button>
                      {/* H2 — indented sub-entries */}
                      {item.children?.map((child) => (
                        <button
                          key={child.id}
                          onClick={() => scrollTo(child.id)}
                          className={`pp-toc-sub ${activeId === child.id ? "active" : ""}`}
                        >
                          <span className="pp-toc-sub-dot">›</span>
                          <span className="pp-toc-lbl">{child.label}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </nav>
              ) : (
                <p style={{ fontSize: 12, color: "#94a3b8", padding: "8px 0" }}>Content loading…</p>
              )}
              <div className="pp-toc-divider" />
              <button className="pp-toc-foot" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
                <ArrowUp size={12} /> Back to top
              </button>
            </div>
          </aside>

          {/* Main content */}
          <div>
            <div className="pp-content-wrap">
              {/* Last updated banner */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 28, paddingBottom: 20, borderBottom: "1px solid #f1f5f9" }}>
                {[
                  { color: "#10b981", bg: "#d1fae5", dot: true, label: "Last Updated: April 30, 2026" },
                  { color: "#3b82f6", bg: "#eff6ff", label: "🇮🇳 Applicable in India" },
                  { color: "#6366f1", bg: "#eef2ff", label: "B2B Platform Only" },
                ].map(({ color, bg, label, dot }) => (
                  <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 12px", borderRadius: 99, background: bg, color, fontSize: 12, fontWeight: 700 }}>
                    {dot && <span style={{ width: 7, height: 7, borderRadius: "50%", background: color, display: "inline-block" }} />}
                    {label}
                  </span>
                ))}
              </div>

              <div className="pp-rich" dangerouslySetInnerHTML={{ __html: processed }} />
            </div>

            {/* Contact card */}
            <div className="pp-contact">
              <h3>Questions about this Policy?</h3>
              <p>Our compliance team is ready to help with any data-related queries.</p>
              <div className="pp-contact-grid">
                {[
                  { label: "Email",   val: <a href="mailto:support@kuremedi.com">support@kuremedi.com</a> },
                  { label: "Phone",   val: <a href="tel:+918527846863">+91 85278 46863</a> },
                  { label: "Address", val: "Sector 62, Noida, UP 201309" },
                  { label: "Hours",   val: "Mon–Sat, 10AM–7PM IST" },
                ].map(({ label, val }) => (
                  <div className="pp-ci" key={label}>
                    <div className="pp-ci-lbl">{label}</div>
                    <div className="pp-ci-val">{val}</div>
                  </div>
                ))}
              </div>
              <div className="pp-contact-btns">
                <Link href="/contact" className="pp-cbtn-p">Contact Support</Link>
                <Link href="/support" className="pp-cbtn-s">Live Chat</Link>
              </div>
            </div>

            <div className="pp-foot">
              <span>© 2026 KureMedi Lucent Bio. All rights reserved.</span>
              <div style={{ display: "flex", gap: 16 }}>
                <Link href="/terms-and-conditions">Terms & Conditions</Link>
                <Link href="/cancellation-and-refund">Refund Policy</Link>
                <Link href="/policy">Policy Center</Link>
              </div>
            </div>
          </div>
        </div>

        {/* FAB */}
        <button className={`pp-fab ${showTop ? "show" : ""}`} onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label="Back to top">
          <ArrowUp size={18} />
        </button>
      </div>

      {/* ── ZEN MODE ── */}
      {zenMode && (
        <div className="pp-zen">
          <div className="pp-zen-bar">
            <span className="pp-zen-label">
              <ShieldCheck size={13} /> Zen Reading Mode
            </span>
            <div className="pp-zen-actions">
              <button className="pp-bar-btn pp-bar-btn-outline" onClick={() => window.print()}>
                <Printer size={13} /> Print
              </button>
              <button className="pp-bar-btn pp-bar-btn-outline" onClick={() => setZenMode(false)}>
                <X size={13} /> Exit
              </button>
            </div>
          </div>
          <div className="pp-zen-body">
            <h1 className="pp-zen-title">{title}</h1>
            <p className="pp-zen-date">Last Updated: April 30, 2026 · KureMedi Lucent Bio</p>
            <div className="pp-zen-line" />
            <div className="pp-rich" dangerouslySetInnerHTML={{ __html: processed }} />
          </div>
        </div>
      )}
    </>
  );
}
