import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { FileText, Shield, Scale, HelpCircle, Phone, Save, Plus, Trash2, Loader2 } from "lucide-react";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import { ADMIN_API_BASE_URL } from "../../lib/baseUrl";

const TABS = [
  { id: "privacy", label: "Privacy Policy", icon: Shield },
  { id: "terms", label: "Terms & Conditions", icon: Scale },
  { id: "refund", label: "Cancellation & Refund", icon: FileText },
  { id: "faq", label: "FAQ Hub", icon: HelpCircle },
  { id: "contact", label: "Contact Page", icon: Phone },
];

const quillModules = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ["bold", "italic", "underline", "strike"],
    [{ color: [] }, { background: [] }],
    [{ align: [] }],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link"],
    ["clean"],
  ],
};

export default function PolicyManagement() {
  const [activeTab, setActiveTab] = useState("privacy");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [policies, setPolicies] = useState({
    privacy: { title: "Privacy Policy", content: "" },
    terms: { title: "Terms & Conditions", content: "" },
    refund: { title: "Cancellation & Refund", content: "" },
    faq: [],
    contact: { email: "", phone: "", address: "", hours: "" },
  });

  useEffect(() => {
    fetchPolicies();
  }, []);

  const fetchPolicies = async () => {
    try {
      const res = await axios.get(`${ADMIN_API_BASE_URL}/config/policies`);
      if (res.data && Object.keys(res.data).length > 0) {
        setPolicies((prev) => ({
          ...prev,
          ...res.data,
        }));
      }
    } catch (err) {
      toast.error("Failed to load policies");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await axios.put(`${ADMIN_API_BASE_URL}/config/policies`, policies);
      toast.success("All policies updated successfully");
    } catch (err) {
      toast.error("Failed to save policies");
    } finally {
      setSaving(false);
    }
  };

  const updatePolicyField = (tab, field, value) => {
    setPolicies((prev) => ({
      ...prev,
      [tab]: { ...prev[tab], [field]: value },
    }));
  };

  const updateContactField = (field, value) => {
    setPolicies((prev) => ({
      ...prev,
      contact: { ...prev.contact, [field]: value },
    }));
  };

  const addFaqItem = () => {
    setPolicies((prev) => ({
      ...prev,
      faq: [...prev.faq, { q: "", a: "" }],
    }));
  };

  const removeFaqItem = (index) => {
    setPolicies((prev) => ({
      ...prev,
      faq: prev.faq.filter((_, i) => i !== index),
    }));
  };

  const updateFaqItem = (index, field, value) => {
    const newFaq = [...policies.faq];
    newFaq[index][field] = value;
    setPolicies((prev) => ({ ...prev, faq: newFaq }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">Policy Management</h1>
          <p className="text-slate-500 text-sm mt-1">Manage all legal and support page content from one place.</p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 disabled:bg-slate-300 transition-all shadow-lg shadow-blue-600/20"
        >
          {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
          {saving ? "Saving Changes..." : "Save All Policies"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[250px_1fr] gap-8">
        {/* Sidebar Tabs */}
        <div className="flex flex-col gap-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${
                activeTab === tab.id
                  ? "bg-blue-600 text-white shadow-md"
                  : "text-slate-600 hover:bg-white hover:text-blue-600 border border-transparent hover:border-blue-100"
              }`}
            >
              <tab.icon className="w-5 h-5" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content Area */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-8">
            {activeTab === "privacy" && (
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Page Title</label>
                  <input
                    type="text"
                    value={policies.privacy.title}
                    onChange={(e) => updatePolicyField("privacy", "title", e.target.value)}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Policy Content</label>
                  <div className="h-[400px] mb-12">
                    <ReactQuill
                      theme="snow"
                      value={policies.privacy.content}
                      onChange={(val) => updatePolicyField("privacy", "content", val)}
                      modules={quillModules}
                      className="h-full"
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === "terms" && (
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Page Title</label>
                  <input
                    type="text"
                    value={policies.terms.title}
                    onChange={(e) => updatePolicyField("terms", "title", e.target.value)}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Policy Content</label>
                  <div className="h-[400px] mb-12">
                    <ReactQuill
                      theme="snow"
                      value={policies.terms.content}
                      onChange={(val) => updatePolicyField("terms", "content", val)}
                      modules={quillModules}
                      className="h-full"
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === "refund" && (
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Page Title</label>
                  <input
                    type="text"
                    value={policies.refund.title}
                    onChange={(e) => updatePolicyField("refund", "title", e.target.value)}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Policy Content</label>
                  <div className="h-[400px] mb-12">
                    <ReactQuill
                      theme="snow"
                      value={policies.refund.content}
                      onChange={(val) => updatePolicyField("refund", "content", val)}
                      modules={quillModules}
                      className="h-full"
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === "faq" && (
              <div className="space-y-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-bold text-slate-900">Frequently Asked Questions</h3>
                  <button
                    onClick={addFaqItem}
                    className="flex items-center gap-2 px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-lg hover:bg-slate-200 transition-all text-sm"
                  >
                    <Plus className="w-4 h-4" /> Add FAQ
                  </button>
                </div>
                <div className="space-y-4">
                  {policies.faq.map((item, index) => (
                    <div key={index} className="p-6 bg-slate-50 rounded-2xl border border-slate-100 relative group">
                      <button
                        onClick={() => removeFaqItem(index)}
                        className="absolute top-4 right-4 p-2 text-slate-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <div className="space-y-4">
                        <div>
                          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Question</label>
                          <input
                            type="text"
                            value={item.q}
                            onChange={(e) => updateFaqItem(index, "q", e.target.value)}
                            className="w-full px-0 bg-transparent border-b border-slate-200 focus:border-blue-500 outline-none transition-all font-bold text-slate-900"
                            placeholder="Enter question..."
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Answer</label>
                          <textarea
                            value={item.a}
                            onChange={(e) => updateFaqItem(index, "a", e.target.value)}
                            className="w-full px-0 bg-transparent border-b border-slate-200 focus:border-blue-500 outline-none transition-all text-slate-600 text-sm resize-none"
                            rows={2}
                            placeholder="Enter answer..."
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                  {policies.faq.length === 0 && (
                    <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-3xl">
                      <HelpCircle className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                      <p className="text-slate-500">No FAQ items added yet.</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === "contact" && (
              <div className="space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Support Email</label>
                    <input
                      type="email"
                      value={policies.contact.email}
                      onChange={(e) => updateContactField("email", e.target.value)}
                      className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                      placeholder="e.g. support@kuremedi.com"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Support Phone</label>
                    <input
                      type="text"
                      value={policies.contact.phone}
                      onChange={(e) => updateContactField("phone", e.target.value)}
                      className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                      placeholder="e.g. +91 85278 46863"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Office Address</label>
                  <textarea
                    value={policies.contact.address}
                    onChange={(e) => updateContactField("address", e.target.value)}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none resize-none"
                    rows={3}
                    placeholder="Enter full office address..."
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Operating Hours</label>
                  <input
                    type="text"
                    value={policies.contact.hours}
                    onChange={(e) => updateContactField("hours", e.target.value)}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                    placeholder="e.g. Mon-Sat: 9 AM - 7 PM"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
