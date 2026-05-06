
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { 
    Wallet, 
    ArrowUpRight, 
    ArrowDownRight, 
    TrendingUp, 
    RefreshCcw, 
    CreditCard,
    CheckCircle2,
    XCircle,
    Clock
} from 'lucide-react';
import { 
    LineChart, 
    Line, 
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

const PaymentInsights = () => {
    const [loading, setLoading] = useState(true);
    const [summary, setSummary] = useState(null);
    const [stats, setStats] = useState([]);
    const [refreshing, setRefreshing] = useState(false);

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
            toast.error('Failed to load payment insights');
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
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    return (
        <div className="p-6 space-y-6 bg-gray-50 min-h-screen">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Payment Insights</h1>
                    <p className="text-gray-500 text-sm">Real-time monitoring of your Razorpay account</p>
                </div>
                <button 
                    onClick={handleRefresh}
                    disabled={refreshing}
                    className="flex items-center gap-2 bg-white px-4 py-2 rounded-lg shadow-sm border border-gray-200 hover:bg-gray-50 transition-all"
                >
                    <RefreshCcw size={16} className={refreshing ? 'animate-spin' : ''} />
                    {refreshing ? 'Refreshing...' : 'Refresh Data'}
                </button>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <Card 
                    title="Available Balance" 
                    value={summary?.balance === 'N/A' ? 'N/A' : `₹${Number(summary?.balance).toLocaleString('en-IN')}`}
                    icon={<Wallet className="text-blue-600" />}
                    trend="+12% from last week"
                    color="blue"
                />
                <Card 
                    title="Last Settlement" 
                    value={summary?.lastSettlement ? `₹${(summary.lastSettlement.amount / 100).toLocaleString('en-IN')}` : '—'}
                    icon={<ArrowUpRight className="text-green-600" />}
                    trend={summary?.lastSettlement ? new Date(summary.lastSettlement.created_at * 1000).toLocaleDateString() : 'No recent settlements'}
                    color="green"
                />
                <Card 
                    title="Total Revenue (7d)" 
                    value={`₹${stats.reduce((acc, curr) => acc + curr.amount, 0).toLocaleString('en-IN')}`}
                    icon={<TrendingUp className="text-purple-600" />}
                    trend={`${stats.length} successful payments`}
                    color="purple"
                />
                <Card 
                    title="Settlement Status" 
                    value={summary?.lastSettlement?.status?.toUpperCase() || 'STABLE'}
                    icon={<CheckCircle2 className="text-teal-600" />}
                    trend="UTR: Available in details"
                    color="teal"
                />
            </div>

            {/* Analytics Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="font-semibold text-gray-800">Sales Volume (Last 7 Days)</h3>
                        <div className="flex items-center gap-2 text-xs text-gray-500">
                            <span className="w-3 h-3 bg-blue-500 rounded-full"></span> Revenue (INR)
                        </div>
                    </div>
                    <div className="h-[300px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={stats}>
                                <defs>
                                    <linearGradient id="colorAmount" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1}/>
                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#64748b'}} />
                                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#64748b'}} />
                                <Tooltip 
                                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                                />
                                <Area type="monotone" dataKey="amount" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorAmount)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Recent Payments Feed */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                    <h3 className="font-semibold text-gray-800 mb-6">Live Payment Feed</h3>
                    <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                        {summary?.recentPayments.map((payment, idx) => (
                            <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-gray-50 border border-gray-100 hover:border-blue-200 transition-colors">
                                <div className="flex items-center gap-3">
                                    <div className={`p-2 rounded-full ${payment.status === 'captured' ? 'bg-green-100' : 'bg-red-100'}`}>
                                        {payment.status === 'captured' ? <ArrowDownRight size={16} className="text-green-600" /> : <XCircle size={16} className="text-red-600" />}
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-gray-800">₹{(payment.amount / 100).toLocaleString('en-IN')}</p>
                                        <p className="text-xs text-gray-500 uppercase">{payment.method}</p>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <p className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${payment.status === 'captured' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                                        {payment.status.toUpperCase()}
                                    </p>
                                    <p className="text-[10px] text-gray-400 mt-1">
                                        {new Date(payment.created_at * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Settlements Table */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-6 border-b border-gray-50 flex justify-between items-center">
                    <h3 className="font-semibold text-gray-800">Bank Settlements</h3>
                    <span className="text-xs text-blue-600 font-medium">Last 5 cycles</span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider">
                            <tr>
                                <th className="px-6 py-4 font-semibold">Settlement ID</th>
                                <th className="px-6 py-4 font-semibold">Amount</th>
                                <th className="px-6 py-4 font-semibold">UTR Number</th>
                                <th className="px-6 py-4 font-semibold">Date</th>
                                <th className="px-6 py-4 font-semibold">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {summary?.recentSettlements.map((s, idx) => (
                                <tr key={idx} className="hover:bg-gray-50/50 transition-colors text-sm">
                                    <td className="px-6 py-4 font-medium text-gray-700">{s.id}</td>
                                    <td className="px-6 py-4 font-bold text-gray-800">₹{(s.amount / 100).toLocaleString('en-IN')}</td>
                                    <td className="px-6 py-4 font-mono text-xs text-gray-500">{s.utr || 'PENDING'}</td>
                                    <td className="px-6 py-4 text-gray-600">{new Date(s.created_at * 1000).toLocaleDateString()}</td>
                                    <td className="px-6 py-4">
                                        <span className={`px-2 py-1 rounded-md text-[10px] font-bold ${s.status === 'processed' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                                            {s.status.toUpperCase()}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

const Card = ({ title, value, icon, trend, color }) => (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
        <div className="flex justify-between items-start mb-4">
            <div className={`p-3 rounded-xl bg-${color}-50`}>
                {icon}
            </div>
            <span className="text-xs text-gray-400">Razorpay</span>
        </div>
        <h4 className="text-gray-500 text-sm mb-1">{title}</h4>
        <div className="text-2xl font-bold text-gray-800 mb-2">{value}</div>
        <p className="text-xs text-gray-400 flex items-center gap-1">
            <Clock size={12} /> {trend}
        </p>
    </div>
);

export default PaymentInsights;
