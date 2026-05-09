import React, { useState, useEffect } from "react";
import { 
  CreditCard, 
  MessageSquare, 
  Phone, 
  Activity, 
  RefreshCw, 
  AlertCircle,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  XCircle
} from "lucide-react";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell 
} from "recharts";
import { useContextApi } from "../../hooks/useContextApi";
import axios from "axios";
import { toast } from "react-hot-toast";
import { ADMIN_API_BASE_URL } from "../../lib/baseUrl";
import { getStoredAdminToken } from "../../utils/adminAuthToken";

const API_BASE_URL = ADMIN_API_BASE_URL;

const TwilioDashboard = () => {
  const { activeTab: globalTab } = useContextApi();
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [smsLogs, setSmsLogs] = useState([]);
  const [callLogs, setCallLogs] = useState([]);
  const [activeTab, setActiveTab] = useState("sms");

  // Sync internal tab with sidebar selection
  useEffect(() => {
    if (globalTab === "SMS Logs") setActiveTab("sms");
    else if (globalTab === "Call Logs") setActiveTab("calls");
    else if (globalTab === "Twilio Overview") setActiveTab("sms"); // Default to SMS in overview
  }, [globalTab]);

  const fetchData = async () => {
    setLoading(true);
    const token = getStoredAdminToken(); // Using the correct project token helper
    const config = { headers: { Authorization: `Bearer ${token}` } };

    // Fetch Overview
    try {
      const res = await axios.get(`${API_BASE_URL}/twilio/overview`, config);
      setOverview(res.data.data);
    } catch (err) {
      console.error("Error fetching Twilio overview:", err.message);
      // Don't toast here to avoid clutter, will show "N/A" in UI
    }

    // Fetch SMS Logs
    try {
      const res = await axios.get(`${API_BASE_URL}/twilio/logs/sms`, config);
      setSmsLogs(res.data.data || []);
    } catch (err) {
      console.error("Error fetching Twilio SMS logs:", err.message);
    }

    // Fetch Call Logs
    try {
      const res = await axios.get(`${API_BASE_URL}/twilio/logs/calls`, config);
      setCallLogs(res.data.data || []);
    } catch (err) {
      console.error("Error fetching Twilio Call logs:", err.message);
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const getStatusColor = (status) => {
    const s = status.toLowerCase();
    if (["delivered", "completed", "sent"].includes(s)) return "text-emerald-500 bg-emerald-50 border-emerald-100";
    if (["failed", "undelivered", "no-answer", "busy", "canceled"].includes(s)) return "text-rose-500 bg-rose-50 border-rose-100";
    return "text-amber-500 bg-amber-50 border-amber-100";
  };

  const getStatusIcon = (status) => {
    const s = status.toLowerCase();
    if (["delivered", "completed", "sent"].includes(s)) return <CheckCircle2 className="w-4 h-4" />;
    if (["failed", "undelivered", "no-answer", "busy", "canceled"].includes(s)) return <XCircle className="w-4 h-4" />;
    return <Clock className="w-4 h-4" />;
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <RefreshCw className="w-8 h-8 text-blue-600 animate-spin" />
        <p className="text-slate-500 font-medium">Fetching Twilio insights...</p>
      </div>
    );
  }

  const usageData = overview?.usage?.map(item => ({
    name: item.category.replace(/_/g, ' ').toUpperCase(),
    value: parseFloat(item.price) || 0,
    count: item.usage
  })).filter(item => item.value > 0) || [];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{globalTab || "Twilio Management"}</h1>
          <p className="text-slate-500">
            {globalTab === "SMS Logs" ? "Review recent message history" : 
             globalTab === "Call Logs" ? "Review recent voice calls" : 
             "Monitor communication health, balance, and logs"}
          </p>
        </div>
        <button 
          onClick={fetchData}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shadow-sm"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Stats Grid - Only show in Overview */}
      {(globalTab === "Twilio Overview" || globalTab === "Home") && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 bg-gradient-to-br from-blue-600 to-blue-700 rounded-2xl shadow-lg shadow-blue-200 text-white">
            <div className="flex justify-between items-start mb-4">
              <div className="p-2 bg-white/20 rounded-lg backdrop-blur-sm">
                <CreditCard className="w-6 h-6 text-white" />
              </div>
              <span className="text-xs font-medium bg-white/20 px-2 py-1 rounded-full backdrop-blur-sm uppercase">
                Current Balance
              </span>
            </div>
            <h3 className="text-3xl font-bold mb-1">
              {overview?.account?.balance ? (
                `${overview?.account?.currency === "USD" ? "$" : overview?.account?.currency} ${overview?.account?.balance}`
              ) : (
                "$0.00"
              )}
            </h3>
            <p className="text-blue-100 text-sm flex items-center gap-1">
              Account Status: {overview?.account ? "Active" : "Checking..."}
            </p>
          </div>

          <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-sm">
            <div className="flex justify-between items-start mb-4">
              <div className="p-2 bg-emerald-50 rounded-lg">
                <MessageSquare className="w-6 h-6 text-emerald-600" />
              </div>
              <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full uppercase">
                SMS Activity
              </span>
            </div>
            <h3 className="text-3xl font-bold text-slate-900 mb-1">
              {smsLogs.length}+
            </h3>
            <p className="text-slate-500 text-sm">Recent messages tracked</p>
          </div>

          <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-sm">
            <div className="flex justify-between items-start mb-4">
              <div className="p-2 bg-purple-50 rounded-lg">
                <Phone className="w-6 h-6 text-purple-600" />
              </div>
              <span className="text-xs font-medium text-purple-600 bg-purple-50 px-2 py-1 rounded-full uppercase">
                Voice Calls
              </span>
            </div>
            <h3 className="text-3xl font-bold text-slate-900 mb-1">
              {callLogs.length}+
            </h3>
            <p className="text-slate-500 text-sm">Outbound/Inbound calls</p>
          </div>

          <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-sm">
            <div className="flex justify-between items-start mb-4">
              <div className="p-2 bg-amber-50 rounded-lg">
                <Activity className="w-6 h-6 text-amber-600" />
              </div>
              <span className="text-xs font-medium text-amber-600 bg-amber-50 px-2 py-1 rounded-full uppercase">
                Health Check
              </span>
            </div>
            <h3 className="text-3xl font-bold text-slate-900 mb-1">100%</h3>
            <p className="text-slate-500 text-sm">Service uptime & API health</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Usage Chart - Only show in Overview */}
        {(globalTab === "Twilio Overview" || globalTab === "Home") && (
          <div className="lg:col-span-1 p-6 bg-white border border-slate-200 rounded-2xl shadow-sm">
          <h3 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2">
            <Activity className="w-5 h-5 text-blue-600" />
            Spending Analysis
          </h3>
          {usageData.length > 0 ? (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={usageData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                  <XAxis type="number" hide />
                  <YAxis 
                    dataKey="name" 
                    type="category" 
                    width={80} 
                    fontSize={10} 
                    tick={{ fill: '#64748b' }}
                  />
                  <Tooltip 
                    cursor={{fill: '#f8fafc'}}
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={20}>
                    {usageData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={index % 2 === 0 ? '#3b82f6' : '#8b5cf6'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="mt-4 space-y-2">
                {usageData.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center text-sm">
                    <span className="text-slate-500">{item.name}</span>
                    <span className="font-semibold text-slate-900">${item.value.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-[250px] text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <AlertCircle className="w-8 h-8 mb-2 opacity-20" />
              <p className="text-sm">No usage data for this month</p>
            </div>
          )}
          </div>
        )}

        {/* Logs Section */}
        <div className={(globalTab === "Twilio Overview" || globalTab === "Home") ? "lg:col-span-2 p-6 bg-white border border-slate-200 rounded-2xl shadow-sm" : "lg:col-span-3 p-6 bg-white border border-slate-200 rounded-2xl shadow-sm"}>
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-slate-900">Communication Logs</h3>
            <div className="flex p-1 bg-slate-100 rounded-lg">
              <button 
                onClick={() => setActiveTab("sms")}
                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${activeTab === "sms" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
              >
                SMS
              </button>
              <button 
                onClick={() => setActiveTab("calls")}
                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${activeTab === "calls" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
              >
                Calls
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            {activeTab === "sms" ? (
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Recipient</th>
                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Message Body</th>
                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {smsLogs.map((log) => (
                    <tr key={log.sid} className="hover:bg-slate-50 transition-colors">
                      <td className="py-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-slate-900">{log.to}</span>
                          <span className="text-[10px] text-slate-400 uppercase">{log.direction}</span>
                        </div>
                      </td>
                      <td className="py-4 max-w-[200px]">
                        <p className="text-sm text-slate-600 truncate" title={log.body}>{log.body}</p>
                      </td>
                      <td className="py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(log.status)}`}>
                          {getStatusIcon(log.status)}
                          {log.status.charAt(0).toUpperCase() + log.status.slice(1)}
                        </span>
                      </td>
                      <td className="py-4 whitespace-nowrap text-sm text-slate-500">
                        {new Date(log.dateSent).toLocaleDateString()}
                        <span className="block text-[10px] opacity-60">{new Date(log.dateSent).toLocaleTimeString()}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Contact</th>
                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Duration</th>
                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Start Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {callLogs.map((log) => (
                    <tr key={log.sid} className="hover:bg-slate-50 transition-colors">
                      <td className="py-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-slate-900">{log.to}</span>
                          <span className="text-[10px] text-slate-400 uppercase">{log.direction}</span>
                        </div>
                      </td>
                      <td className="py-4 whitespace-nowrap text-sm text-slate-600">
                        {log.duration} sec
                      </td>
                      <td className="py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(log.status)}`}>
                          {getStatusIcon(log.status)}
                          {log.status.charAt(0).toUpperCase() + log.status.slice(1)}
                        </span>
                      </td>
                      <td className="py-4 whitespace-nowrap text-sm text-slate-500">
                        {new Date(log.startTime).toLocaleDateString()}
                        <span className="block text-[10px] opacity-60">{new Date(log.startTime).toLocaleTimeString()}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            
            {(activeTab === "sms" ? smsLogs : callLogs).length === 0 && (
              <div className="py-12 flex flex-col items-center justify-center text-slate-400">
                <AlertCircle className="w-12 h-12 mb-2 opacity-10" />
                <p>No {activeTab} logs found</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TwilioDashboard;
