import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import {
  FileText, Shield, Scale, HelpCircle, Phone, Save, Plus, Trash2,
  Loader2, Eye, EyeOff, Calendar, Tag, Globe, Clock, Mail,
  CheckCircle, AlertCircle, RefreshCw, ExternalLink,
} from "lucide-react";
import ReactQuill, { Quill } from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import { ADMIN_API_BASE_URL } from "../../lib/baseUrl";

/* ── Register numeric pixel font sizes with Quill ── */
const SizeStyle = Quill.import("attributors/style/size");
const FONT_SIZES = ["8px","9px","10px","11px","12px","13px","14px","16px","18px","20px","22px","24px","28px","32px","36px","48px","64px","72px"];
SizeStyle.whitelist = FONT_SIZES;
Quill.register(SizeStyle, true);

const TABS = [
  { id: "privacy",  label: "Privacy Policy",        icon: Shield,      color: "#6366f1", bg: "#eef2ff" },
  { id: "terms",    label: "Terms & Conditions",     icon: Scale,       color: "#0ea5e9", bg: "#e0f2fe" },
  { id: "refund",   label: "Cancellation & Refund",  icon: FileText,    color: "#f59e0b", bg: "#fef3c7" },
  { id: "faq",      label: "FAQ Hub",                icon: HelpCircle,  color: "#10b981", bg: "#d1fae5" },
  { id: "contact",  label: "Contact Page",           icon: Phone,       color: "#ef4444", bg: "#fee2e2" },
];

const quillModules = {
  toolbar: [
    [{ header: [1, 2, 3, 4, false] }],
    [{ size: FONT_SIZES }],           /* numeric sizes: 8px → 72px */
    ["bold", "italic", "underline", "strike"],
    [{ color: [] }, { background: [] }],
    [{ align: [] }],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link", "blockquote"],
    ["clean"],
  ],
};

const STATUS_OPTIONS = [
  { value: "published", label: "Published", color: "#10b981" },
  { value: "draft",     label: "Draft",     color: "#f59e0b" },
  { value: "archived",  label: "Archived",  color: "#94a3b8" },
];

function MetaField({ label, icon: Icon, children }) {
  return (
    <div>
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.06em" }}>
        <Icon size={12} /> {label}
      </label>
      {children}
    </div>
  );
}

function inputStyle(extra = {}) {
  return {
    width: "100%", padding: "9px 12px",
    border: "1px solid #e2e8f0", borderRadius: 10,
    fontSize: 13, fontWeight: 500, color: "#1e293b",
    background: "#f8fafc", outline: "none",
    transition: "border 0.2s, box-shadow 0.2s",
    ...extra,
  };
}

export default function PolicyManagement() {
  const [activeTab, setActiveTab] = useState("privacy");
  const [loading, setLoading]     = useState(true);
  const [saving, setSaving]       = useState(false);
  const [preview, setPreview]     = useState(false);
  const [policies, setPolicies]   = useState({
    privacy: { title: "Privacy Policy", content: "", effectiveDate: "", version: "1.0", status: "published", lastUpdated: "" },
    terms:   { title: "Terms & Conditions", content: "", effectiveDate: "", version: "1.0", status: "published", lastUpdated: "" },
    refund:  { title: "Cancellation & Refund Policy", content: "", effectiveDate: "", version: "1.0", status: "published", lastUpdated: "" },
    faq:     [],
    contact: { email: "", phone: "", address: "", hours: "", whatsapp: "", supportUrl: "" },
  });

  /* Fix Quill size dropdown: inject CSS so each option shows its px number */
  useEffect(() => {
    const style = document.createElement("style");
    style.id = "ql-size-fix";
    style.textContent = `
      .ql-snow .ql-picker.ql-size .ql-picker-label::before,
      .ql-snow .ql-picker.ql-size .ql-picker-item::before {
        content: attr(data-value) !important;
      }
      .ql-snow .ql-picker.ql-size .ql-picker-label:not([data-value])::before,
      .ql-snow .ql-picker.ql-size .ql-picker-item:not([data-value])::before {
        content: "Normal" !important;
      }
      .ql-snow .ql-picker.ql-size { min-width: 72px; }
    `;
    if (!document.getElementById("ql-size-fix")) {
      document.head.appendChild(style);
    }
    return () => { const el = document.getElementById("ql-size-fix"); if (el) el.remove(); };
  }, []);

  useEffect(() => { fetchPolicies(); }, []);

  const fetchPolicies = async () => {
    try {
      const res = await axios.get(`${ADMIN_API_BASE_URL}/config/policies`);
      if (res.data && Object.keys(res.data).length > 0) {
        setPolicies((prev) => ({
          ...prev,
          ...res.data,
          privacy: { ...prev.privacy, ...(res.data.privacy || {}) },
          terms:   { ...prev.terms,   ...(res.data.terms   || {}) },
          refund:  { ...prev.refund,  ...(res.data.refund  || {}) },
        }));
      }
    } catch {
      toast.error("Failed to load policies");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        ...policies,
        [activeTab]: activeTab !== "faq" && activeTab !== "contact"
          ? { ...policies[activeTab], lastUpdated: new Date().toISOString().split("T")[0] }
          : policies[activeTab],
      };
      await axios.put(`${ADMIN_API_BASE_URL}/config/policies`, payload);
      toast.success("Policy saved successfully!");
      setPolicies(payload);
    } catch {
      toast.error("Failed to save policy");
    } finally {
      setSaving(false);
    }
  };

  const update = (tab, field, val) =>
    setPolicies((p) => ({ ...p, [tab]: { ...p[tab], [field]: val } }));

  const updateContact = (field, val) =>
    setPolicies((p) => ({ ...p, contact: { ...p.contact, [field]: val } }));

  const addFaq    = () => setPolicies((p) => ({ ...p, faq: [...p.faq, { q: "", a: "", category: "" }] }));
  const removeFaq = (i) => setPolicies((p) => ({ ...p, faq: p.faq.filter((_, idx) => idx !== i) }));
  const updateFaq = (i, f, v) => {
    const arr = [...policies.faq];
    arr[i][f] = v;
    setPolicies((p) => ({ ...p, faq: arr }));
  };

  const curTab = TABS.find((t) => t.id === activeTab);
  const isDraft = activeTab !== "faq" && activeTab !== "contact" && policies[activeTab]?.status === "draft";

  if (loading) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 400 }}>
      <Loader2 style={{ width: 32, height: 32, color: "#6366f1", animation: "spin 1s linear infinite" }} />
    </div>
  );

  return (
    <div style={{ padding: "24px 24px 48px", maxWidth: 1280, margin: "0 auto", fontFamily: "'Inter', sans-serif" }}>

      {/* ── Header ── */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 28, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 900, color: "#0f172a", margin: 0, letterSpacing: "-0.02em" }}>
            Policy Management
          </h1>
          <p style={{ fontSize: 13, color: "#64748b", margin: "4px 0 0" }}>
            Edit, version, and publish all legal pages from one place.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button
            onClick={() => setPreview(!preview)}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "9px 18px", borderRadius: 10,
              border: `1.5px solid ${preview ? curTab.color : "#e2e8f0"}`,
              background: preview ? curTab.bg : "#fff",
              color: preview ? curTab.color : "#475569",
              fontSize: 13, fontWeight: 700, cursor: "pointer", transition: "all 0.2s",
            }}
          >
            {preview ? <EyeOff size={15} /> : <Eye size={15} />}
            {preview ? "Exit Preview" : "Live Preview"}
          </button>
          <a
            href="https://www.kuremedi.com/privacy-policy"
            target="_blank"
            rel="noreferrer"
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "9px 18px", borderRadius: 10, border: "1.5px solid #e2e8f0",
              background: "#fff", color: "#475569", fontSize: 13, fontWeight: 700,
              textDecoration: "none", transition: "all 0.2s",
            }}
          >
            <ExternalLink size={14} /> View Live
          </a>
          <button
            onClick={fetchPolicies}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "9px 14px", borderRadius: 10,
              border: "1.5px solid #e2e8f0", background: "#fff",
              color: "#475569", fontSize: 13, fontWeight: 700, cursor: "pointer",
            }}
          >
            <RefreshCw size={14} />
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
              display: "flex", alignItems: "center", gap: 8,
              padding: "9px 22px", borderRadius: 10,
              background: saving ? "#94a3b8" : curTab.color,
              border: "none", color: "#fff",
              fontSize: 13, fontWeight: 700, cursor: saving ? "not-allowed" : "pointer",
              boxShadow: saving ? "none" : `0 4px 14px ${curTab.color}40`,
              transition: "all 0.2s",
            }}
          >
            {saving ? <Loader2 size={15} style={{ animation: "spin 1s linear infinite" }} /> : <Save size={15} />}
            {saving ? "Saving..." : `Save ${curTab.label}`}
          </button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "220px 1fr", gap: 20, alignItems: "start" }}>

        {/* ── Sidebar ── */}
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => { setActiveTab(tab.id); setPreview(false); }}
                style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "11px 14px", borderRadius: 12, border: "none",
                  background: active ? tab.bg : "transparent",
                  color: active ? tab.color : "#64748b",
                  fontSize: 13, fontWeight: active ? 700 : 500,
                  cursor: "pointer", transition: "all 0.15s", textAlign: "left",
                  borderLeft: active ? `3px solid ${tab.color}` : "3px solid transparent",
                }}
              >
                <tab.icon size={17} />
                <span style={{ flex: 1 }}>{tab.label}</span>
                {active && <div style={{ width: 7, height: 7, borderRadius: "50%", background: tab.color }} />}
              </button>
            );
          })}

          {/* Quick stats */}
          <div style={{ marginTop: 20, padding: "16px", background: "#f8fafc", borderRadius: 14, border: "1px solid #f1f5f9" }}>
            <p style={{ fontSize: 10, fontWeight: 800, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12 }}>
              Policy Status
            </p>
            {["privacy", "terms", "refund"].map((key) => {
              const status = policies[key]?.status || "published";
              const col = STATUS_OPTIONS.find((s) => s.value === status)?.color || "#10b981";
              return (
                <div key={key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <span style={{ fontSize: 12, color: "#64748b", fontWeight: 500, textTransform: "capitalize" }}>{key}</span>
                  <span style={{ fontSize: 10, fontWeight: 700, color: col, background: col + "18", padding: "2px 8px", borderRadius: 99, textTransform: "capitalize" }}>
                    {status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Content Panel ── */}
        <div style={{ background: "#fff", borderRadius: 18, border: "1px solid #e2e8f0", overflow: "hidden", boxShadow: "0 1px 12px rgba(0,0,0,0.04)" }}>

          {/* Tab header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 24px", borderBottom: "1px solid #f1f5f9", background: `linear-gradient(135deg, ${curTab.bg}, #fff)` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: curTab.color + "20", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <curTab.icon size={18} style={{ color: curTab.color }} />
              </div>
              <div>
                <p style={{ fontSize: 15, fontWeight: 800, color: "#0f172a", margin: 0 }}>{curTab.label}</p>
                <p style={{ fontSize: 11, color: "#94a3b8", margin: 0 }}>
                  {activeTab !== "faq" && activeTab !== "contact"
                    ? `Version ${policies[activeTab]?.version || "1.0"} · Last saved: ${policies[activeTab]?.lastUpdated || "Never"}`
                    : "Manage your " + curTab.label.toLowerCase()}
                </p>
              </div>
            </div>
            {isDraft && (
              <div style={{ display: "flex", alignItems: "center", gap: 5, padding: "4px 10px", background: "#fef3c7", border: "1px solid #fde68a", borderRadius: 99, fontSize: 11, fontWeight: 700, color: "#d97706" }}>
                <AlertCircle size={12} /> Draft — not live
              </div>
            )}
            {!isDraft && activeTab !== "faq" && activeTab !== "contact" && (
              <div style={{ display: "flex", alignItems: "center", gap: 5, padding: "4px 10px", background: "#d1fae5", border: "1px solid #6ee7b7", borderRadius: 99, fontSize: 11, fontWeight: 700, color: "#059669" }}>
                <CheckCircle size={12} /> Published
              </div>
            )}
          </div>

          <div style={{ padding: 24 }}>

            {/* ── POLICY TABS (privacy/terms/refund) ── */}
            {["privacy", "terms", "refund"].includes(activeTab) && (
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

                {/* Metadata row */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 16, padding: 20, background: "#f8fafc", borderRadius: 14, border: "1px solid #f1f5f9" }}>
                  <MetaField label="Page Title" icon={Tag}>
                    <input
                      style={inputStyle()}
                      value={policies[activeTab].title}
                      onChange={(e) => update(activeTab, "title", e.target.value)}
                      placeholder="e.g. Privacy Policy"
                    />
                  </MetaField>
                  <MetaField label="Effective Date" icon={Calendar}>
                    <input
                      type="date"
                      style={inputStyle()}
                      value={policies[activeTab].effectiveDate || ""}
                      onChange={(e) => update(activeTab, "effectiveDate", e.target.value)}
                    />
                  </MetaField>
                  <MetaField label="Version" icon={Tag}>
                    <input
                      style={inputStyle()}
                      value={policies[activeTab].version || "1.0"}
                      onChange={(e) => update(activeTab, "version", e.target.value)}
                      placeholder="e.g. 1.0"
                    />
                  </MetaField>
                  <MetaField label="Status" icon={Globe}>
                    <select
                      style={inputStyle({ cursor: "pointer" })}
                      value={policies[activeTab].status || "published"}
                      onChange={(e) => update(activeTab, "status", e.target.value)}
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>{s.label}</option>
                      ))}
                    </select>
                  </MetaField>
                </div>

                {/* Preview / Editor toggle */}
                {preview ? (
                  <div style={{ border: "1px solid #e2e8f0", borderRadius: 14, overflow: "hidden" }}>
                    <div style={{ padding: "10px 16px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0", display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 700, color: "#64748b" }}>
                      <Eye size={13} /> Preview — how it looks on the website
                    </div>
                    <div
                      style={{ padding: "24px 32px", minHeight: 400, lineHeight: 1.8, color: "#334155", fontSize: 15 }}
                      dangerouslySetInnerHTML={{ __html: policies[activeTab].content }}
                    />
                  </div>
                ) : (
                  <div>
                    <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      Policy Content (Rich Text Editor)
                    </label>
                    <div style={{ height: 460, marginBottom: 48 }}>
                      <ReactQuill
                        theme="snow"
                        value={policies[activeTab].content}
                        onChange={(val) => update(activeTab, "content", val)}
                        modules={quillModules}
                        style={{ height: "100%" }}
                      />
                    </div>
                    <p style={{ fontSize: 11, color: "#94a3b8", marginTop: 4 }}>
                      💡 Use Heading 2 for section titles — they become TOC items on the website automatically.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* ── FAQ TAB ── */}
            {activeTab === "faq" && (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                  <div>
                    <p style={{ fontSize: 15, fontWeight: 800, color: "#0f172a", margin: 0 }}>
                      Frequently Asked Questions
                    </p>
                    <p style={{ fontSize: 12, color: "#94a3b8", margin: "2px 0 0" }}>
                      {policies.faq.length} items · shown on the FAQ page
                    </p>
                  </div>
                  <button
                    onClick={addFaq}
                    style={{
                      display: "flex", alignItems: "center", gap: 7,
                      padding: "9px 18px", borderRadius: 10,
                      background: "#d1fae5", border: "1px solid #6ee7b7",
                      color: "#059669", fontSize: 13, fontWeight: 700, cursor: "pointer",
                    }}
                  >
                    <Plus size={15} /> Add Question
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {policies.faq.map((item, i) => (
                    <div key={i} style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 14, padding: "18px 20px", position: "relative" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                        <span style={{ fontSize: 11, fontWeight: 800, color: "#10b981", background: "#d1fae5", padding: "2px 10px", borderRadius: 99 }}>
                          Q{i + 1}
                        </span>
                        <button
                          onClick={() => removeFaq(i)}
                          style={{ background: "none", border: "none", cursor: "pointer", color: "#cbd5e1", padding: 4 }}
                          onMouseOver={(e) => e.currentTarget.style.color = "#ef4444"}
                          onMouseOut={(e) => e.currentTarget.style.color = "#cbd5e1"}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 10 }}>
                        <div>
                          <label style={{ fontSize: 10, fontWeight: 800, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 4 }}>Category</label>
                          <input
                            style={inputStyle()}
                            value={item.category || ""}
                            onChange={(e) => updateFaq(i, "category", e.target.value)}
                            placeholder="e.g. General, KYC..."
                            list="faq-categories"
                          />
                          <datalist id="faq-categories">
                            <option value="General Questions" />
                            <option value="KYC & Verification" />
                            <option value="Orders & Payments" />
                            <option value="Account & Privacy" />
                          </datalist>
                        </div>
                        <div>
                          <label style={{ fontSize: 10, fontWeight: 800, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 4 }}>Question</label>
                          <input
                            style={{ ...inputStyle(), fontWeight: 600 }}
                            value={item.q}
                            onChange={(e) => updateFaq(i, "q", e.target.value)}
                            placeholder="Enter question..."
                          />
                        </div>
                      </div>
                      <div>
                        <label style={{ fontSize: 10, fontWeight: 800, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 4 }}>Answer</label>
                        <textarea
                          style={{ ...inputStyle(), resize: "vertical", minHeight: 60, lineHeight: 1.6 }}
                          value={item.a}
                          onChange={(e) => updateFaq(i, "a", e.target.value)}
                          placeholder="Enter answer..."
                        />
                      </div>
                    </div>
                  ))}
                  {policies.faq.length === 0 && (
                    <div style={{ textAlign: "center", padding: "48px 24px", border: "2px dashed #e2e8f0", borderRadius: 16 }}>
                      <HelpCircle size={36} style={{ color: "#cbd5e1", marginBottom: 12 }} />
                      <p style={{ fontSize: 14, color: "#94a3b8", fontWeight: 500 }}>No FAQ items yet. Click "Add Question" to get started.</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── CONTACT TAB ── */}
            {activeTab === "contact" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                  <MetaField label="Support Email" icon={Mail}>
                    <input type="email" style={inputStyle()} value={policies.contact.email} onChange={(e) => updateContact("email", e.target.value)} placeholder="support@kuremedi.com" />
                  </MetaField>
                  <MetaField label="Support Phone" icon={Phone}>
                    <input type="text" style={inputStyle()} value={policies.contact.phone} onChange={(e) => updateContact("phone", e.target.value)} placeholder="+91 85278 46863" />
                  </MetaField>
                  <MetaField label="WhatsApp Number" icon={Phone}>
                    <input type="text" style={inputStyle()} value={policies.contact.whatsapp || ""} onChange={(e) => updateContact("whatsapp", e.target.value)} placeholder="+91 XXXXX XXXXX" />
                  </MetaField>
                  <MetaField label="Support Portal URL" icon={Globe}>
                    <input type="text" style={inputStyle()} value={policies.contact.supportUrl || ""} onChange={(e) => updateContact("supportUrl", e.target.value)} placeholder="https://support.kuremedi.com" />
                  </MetaField>
                </div>
                <MetaField label="Office Address" icon={Globe}>
                  <textarea style={{ ...inputStyle(), resize: "vertical", minHeight: 70 }} value={policies.contact.address} onChange={(e) => updateContact("address", e.target.value)} placeholder="Enter full office address..." />
                </MetaField>
                <MetaField label="Operating Hours" icon={Clock}>
                  <input type="text" style={inputStyle()} value={policies.contact.hours} onChange={(e) => updateContact("hours", e.target.value)} placeholder="Mon–Sat: 10AM–7PM IST" />
                </MetaField>

                {/* Contact preview card */}
                <div style={{ padding: 20, background: "#f8fafc", borderRadius: 14, border: "1px solid #f1f5f9" }}>
                  <p style={{ fontSize: 11, fontWeight: 800, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 14 }}>Preview Card</p>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    {[
                      { label: "Email",   val: policies.contact.email   || "—" },
                      { label: "Phone",   val: policies.contact.phone   || "—" },
                      { label: "Hours",   val: policies.contact.hours   || "—" },
                      { label: "Address", val: policies.contact.address || "—" },
                    ].map(({ label, val }) => (
                      <div key={label} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: "10px 14px" }}>
                        <p style={{ fontSize: 10, fontWeight: 800, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 4px" }}>{label}</p>
                        <p style={{ fontSize: 13, fontWeight: 600, color: "#1e293b", margin: 0, wordBreak: "break-all" }}>{val}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
