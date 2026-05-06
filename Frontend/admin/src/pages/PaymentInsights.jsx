
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { 
    Wallet, 
    ArrowUpRight, 
    TrendingUp, 
    RefreshCw, 
    CheckCircle2,
    XCircle,
    Clock,
    ArrowRightLeft,
    Banknote,
    HelpCircle,
    Globe
} from 'lucide-react';
import { 
    XAxis, 
    YAxis, 
    CartesianGrid, 
    Tooltip, 
    ResponsiveContainer,
    AreaChart,
    Area
} from 'recharts';
import { ADMIN_API_BASE_URL } from '../lib/baseUrl';
import toast from 'react-hot-toast';
import { useContextApi } from '../hooks/useContextApi';

const PaymentInsights = () => {
    const [loading, setLoading] = useState(true);
    const [summary, setSummary] = useState(null);
    const [stats, setStats] = useState([]);
    const [refreshing, setRefreshing] = useState(false);
    
    const { activeTab } = useContextApi();

    const fetchData = async () => {
        try {
            setLoading(true);
            const token = localStorage.getItem('adminToken');
            const [summaryRes, statsRes] = await Promise.all([
                axios.get(`${ADMIN_API_BASE_URL}/payment-insights/summary`, {
                    headers: { Authorization: `Bearer ${token}` }
                }),
                axios.get(`${ADMIN_API_BASE_URL}/payment-insights/stats`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
            ]);

            setSummary(summaryRes.data.data);
            setStats(statsRes.data.data);
        } catch (error) {
            console.error('Error fetching insights:', error);
            toast.error('Could not load data. Please check your internet.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleRefresh = () => {
        setRefreshing(true);
        fetchData();
    };

    if (loading && !refreshing) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
                <p className="text-gray-500 animate-pulse font-medium">Loading your dashboard...</p>
            </div>
        );
    }

    const renderOverview = () => (
        <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatusCard 
                    title="Money in Wallet" 
                    subtitle="Ready to be sent to bank"
                    value={summary?.balance && summary.balance !== 'N/A' ? `₹${Number(summary.balance).toLocaleString('en-IN')}` : '₹0.00'}
                    icon={<Wallet className="text-blue-600" />}
                    bg="bg-blue-50"
                    footer="Waiting in your account"
                />
                <StatusCard 
                    title="Last Bank Transfer" 
                    subtitle="Money sent to your bank"
                    value={summary?.lastSettlement ? `₹${(summary.lastSettlement.amount / 100).toLocaleString('en-IN')}` : 'N/A'}
                    icon={<Banknote className="text-emerald-600" />}
                    bg="bg-emerald-50"
                    footer={summary?.lastSettlement ? new Date(summary.lastSettlement.created_at * 1000).toLocaleDateString('en-IN') : 'No transfers yet'}
                />
                <StatusCard 
                    title="7-Day Earnings" 
                    subtitle="Total money made this week"
                    value={`₹${stats.reduce((acc, curr) => acc + curr.amount, 0).toLocaleString('en-IN')}`}
                    icon={<TrendingUp className="text-indigo-600" />}
                    bg="bg-indigo-50"
                    footer={`${stats.length} successful payments`}
                />
                <StatusCard 
                    title="Transfer Status" 
                    subtitle="Is the money in bank?"
                    value={summary?.lastSettlement?.status?.toUpperCase() === 'PROCESSED' ? 'Reached Bank ✅' : 'In Progress ⏳'}
                    icon={<CheckCircle2 className="text-teal-600" />}
                    bg="bg-teal-50"
                    footer="Check your bank statement"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                    <div className="flex justify-between items-center mb-6">
                        <div>
                            <h3 className="font-bold text-slate-800 text-lg">Earnings History</h3>
                            <p className="text-xs text-slate-400">Daily sales for the last 7 days</p>
                        </div>
                        <div className="flex items-center gap-2 px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-xs font-bold">
                            Total Rupee (₹)
                        </div>
                    </div>
                    <div className="h-[320px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={stats}>
                                <defs>
                                    <linearGradient id="colorAmount" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2}/>
                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fontSize: 11, fill: '#94a3b8'}} />
                                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 11, fill: '#94a3b8'}} />
                                <Tooltip 
                                    contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)' }}
                                    formatter={(value) => [`₹${value}`, 'Earned']}
                                />
                                <Area type="monotone" dataKey="amount" stroke="#3b82f6" strokeWidth={4} fillOpacity={1} fill="url(#colorAmount)" dot={{ r: 4, fill: '#3b82f6', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="space-y-6">
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                        <h3 className="font-bold text-slate-800 mb-5 flex items-center gap-2">
                            Recent Payments Received 🔔
                        </h3>
                        <div className="space-y-3 overflow-y-auto max-h-[350px] pr-1 custom-scrollbar">
                            {summary?.recentPayments.map((payment, idx) => (
                                <div key={idx} className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors border border-slate-100 group">
                                    <div className="flex items-center gap-3">
                                        <div className={`p-2 rounded-lg ${payment.status === 'captured' ? 'bg-emerald-100' : 'bg-red-100'}`}>
                                            {payment.status === 'captured' ? <ArrowUpRight size={18} className="text-emerald-600" /> : <XCircle size={18} className="text-red-600" />}
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold text-slate-800">₹{(payment.amount / 100).toLocaleString('en-IN')}</p>
                                            <p className="text-[10px] text-slate-500 font-medium tracking-wider">{payment.method} • {new Date(payment.created_at * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                        </div>
                                    </div>
                                    <div className={`text-[9px] font-bold px-2 py-1 rounded-md ${payment.status === 'captured' ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'}`}>
                                        {payment.status.toUpperCase()}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="bg-indigo-600 p-5 rounded-2xl text-white shadow-xl shadow-indigo-100 relative overflow-hidden group">
                        <HelpCircle className="absolute -right-2 -top-2 w-20 h-20 text-indigo-500 opacity-20 group-hover:scale-110 transition-transform" />
                        <h4 className="font-bold mb-2 flex items-center gap-2">How it works 💡</h4>
                        <p className="text-xs text-indigo-100 leading-relaxed">
                            Once you make a sale, the money is usually sent to your bank account within 1-2 days. You can track all transfers here.
                        </p>
                    </div>
                </div>
            </div>
        </>
    );

    const renderSettlements = () => (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-6 border-b border-slate-50 flex justify-between items-center bg-slate-50/30">
                <div>
                    <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
                        <ArrowRightLeft size={20} className="text-blue-500" />
                        All Bank Transfers
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">Complete history of money sent to your bank account</p>
                </div>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full text-left">
                    <thead>
                        <tr className="bg-slate-50/50 text-slate-500 text-[10px] uppercase tracking-[0.1em]">
                            <th className="px-6 py-4 font-bold">Transfer ID</th>
                            <th className="px-6 py-4 font-bold">Amount</th>
                            <th className="px-6 py-4 font-bold">Date</th>
                            <th className="px-6 py-4 font-bold">UTR / Reference</th>
                            <th className="px-6 py-4 font-bold">Status</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {summary?.recentSettlements.map((s, idx) => (
                            <tr key={idx} className="hover:bg-slate-50 transition-colors">
                                <td className="px-6 py-4 text-xs font-mono text-slate-500">{s.id}</td>
                                <td className="px-6 py-4 font-black text-slate-800">₹{(s.amount / 100).toLocaleString('en-IN')}</td>
                                <td className="px-6 py-4 text-xs text-slate-600 font-medium">{new Date(s.created_at * 1000).toLocaleDateString('en-IN')}</td>
                                <td className="px-6 py-4 text-xs font-mono text-slate-400">{s.utr || 'PROCESSED'}</td>
                                <td className="px-6 py-4">
                                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${s.status === 'processed' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                                        {s.status === 'processed' ? 'Sent to Bank ✅' : 'In Progress...'}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );

    const renderRefunds = () => (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-6 border-b border-slate-50 flex justify-between items-center bg-slate-50/30">
                <div>
                    <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
                        <RefreshCw size={20} className="text-red-500" />
                        Refund History
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">List of payments returned to customers</p>
                </div>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full text-left">
                    <thead>
                        <tr className="bg-slate-50/50 text-slate-500 text-[10px] uppercase tracking-[0.1em]">
                            <th className="px-6 py-4 font-bold">Refund ID</th>
                            <th className="px-6 py-4 font-bold">Amount</th>
                            <th className="px-6 py-4 font-bold">Payment ID</th>
                            <th className="px-6 py-4 font-bold">Date</th>
                            <th className="px-6 py-4 font-bold">Status</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {summary?.recentRefunds.map((r, idx) => (
                            <tr key={idx} className="hover:bg-slate-50 transition-colors">
                                <td className="px-6 py-4 text-xs font-mono text-slate-500">{r.id}</td>
                                <td className="px-6 py-4 font-black text-slate-800">₹{(r.amount / 100).toLocaleString('en-IN')}</td>
                                <td className="px-6 py-4 text-xs text-slate-400">{r.payment_id}</td>
                                <td className="px-6 py-4 text-xs text-slate-600 font-medium">{new Date(r.created_at * 1000).toLocaleDateString('en-IN')}</td>
                                <td className="px-6 py-4">
                                    <div className="flex flex-col gap-1">
                                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold w-fit ${r.status === 'processed' ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-amber-100 text-amber-700 border border-amber-200'}`}>
                                            {r.status.toUpperCase()}
                                        </span>
                                        {r.status === 'failed' && (
                                            <span className="text-[9px] text-red-500 font-medium italic max-w-[150px] truncate" title={r.error_description}>
                                                {r.error_description || "Reason unknown"}
                                            </span>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );

    const renderPaymentLinks = () => (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-6 border-b border-slate-50 flex justify-between items-center bg-slate-50/30">
                <div>
                    <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
                        <Globe size={20} className="text-indigo-500" />
                        Created Payment Links
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">Links shared with customers for payment</p>
                </div>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full text-left">
                    <thead>
                        <tr className="bg-slate-50/50 text-slate-500 text-[10px] uppercase tracking-[0.1em]">
                            <th className="px-6 py-4 font-bold">Link ID</th>
                            <th className="px-6 py-4 font-bold">Amount</th>
                            <th className="px-6 py-4 font-bold">Customer</th>
                            <th className="px-6 py-4 font-bold">Status</th>
                            <th className="px-6 py-4 font-bold">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {summary?.recentPaymentLinks.map((l, idx) => (
                            <tr key={idx} className="hover:bg-slate-50 transition-colors">
                                <td className="px-6 py-4 text-xs font-mono text-slate-500">{l.id}</td>
                                <td className="px-6 py-4 font-black text-slate-800">₹{(l.amount / 100).toLocaleString('en-IN')}</td>
                                <td className="px-6 py-4 text-xs text-slate-600">{l.customer?.name || 'Guest'}</td>
                                <td className="px-6 py-4">
                                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${l.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                                        {l.status.toUpperCase()}
                                    </span>
                                </td>
                                <td className="px-6 py-4">
                                    <a href={l.short_url} target="_blank" rel="noreferrer" className="text-xs font-bold text-blue-600 hover:underline">View Link</a>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );

    return (
        <div className="p-4 sm:p-6 space-y-8 bg-[#f8fafc] min-h-screen">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                        {activeTab === "Bank Settlements" ? 'Bank Settlement History 🏦' : 
                         activeTab === "Refunds History" ? 'Refunds Management 🔄' :
                         activeTab === "Payment Links" ? 'Payment Links 🔗' :
                         'Earnings & Payments Dashboard 📈'}
                    </h1>
                    <p className="text-slate-500 text-sm mt-1">
                        {activeTab === "Bank Settlements" ? 'Track all money sent to your bank account' : 
                         activeTab === "Refunds History" ? 'Manage and track customer refunds' :
                         activeTab === "Payment Links" ? 'View and manage active payment links' :
                         'See your Razorpay money and transfers here'}
                    </p>
                </div>
                <button 
                    onClick={handleRefresh}
                    disabled={refreshing}
                    className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-xl shadow-lg hover:bg-blue-700 transition-all active:scale-95 disabled:opacity-50"
                >
                    <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} />
                    <span className="font-semibold">{refreshing ? 'Refreshing...' : 'Refresh Now'}</span>
                </button>
            </div>

            {activeTab === "Bank Settlements" ? renderSettlements() : 
             activeTab === "Refunds History" ? renderRefunds() :
             activeTab === "Payment Links" ? renderPaymentLinks() :
             renderOverview()}
        </div>
    );
};

const StatusCard = ({ title, subtitle, value, icon, bg, footer }) => (
    <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 hover:shadow-lg transition-all group overflow-hidden relative">
        <div className="flex justify-between items-start relative z-10">
            <div className={`p-3 rounded-xl ${bg} group-hover:scale-110 transition-transform`}>
                {icon}
            </div>
            <div className="text-right">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{title}</p>
                <p className="text-[10px] text-slate-300 font-medium">{subtitle}</p>
            </div>
        </div>
        <div className="mt-5 relative z-10">
            <div className="text-2xl font-black text-slate-800 tracking-tight">{value}</div>
            <div className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-slate-400 bg-slate-50 w-fit px-2 py-1 rounded-md">
                <Clock size={10} /> {footer}
            </div>
        </div>
        <div className={`absolute -right-4 -bottom-4 w-24 h-24 ${bg} rounded-full opacity-0 group-hover:opacity-20 transition-opacity blur-2xl`}></div>
    </div>
);

export default PaymentInsights;
