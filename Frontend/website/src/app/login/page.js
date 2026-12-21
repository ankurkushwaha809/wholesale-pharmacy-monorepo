'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, Phone } from 'lucide-react';
import { useAppContext } from '@/context/context';
import { showToast } from '@/utils/toast';

function LoginField({ icon: Icon, error, className = '', ...props }) {
    return (
        <div>
            <div className="relative">
                {Icon ? <Icon className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" /> : null}
                <input
                    {...props}
                    className={`w-full rounded-2xl border bg-white px-11 py-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100 ${error ? 'border-rose-400' : 'border-slate-200'} ${className}`}
                />
            </div>
            {error ? <p className="mt-2 text-sm text-rose-600">{error}</p> : null}
        </div>
    );
}


export default function LoginPage() {
    const router = useRouter();
    const { token, login, loginWithPassword, sendOtp, verifyOtp, authLoading } = useAppContext();

    const [form, setForm] = useState({ identifier: '', secret: '' });
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [isOtpSent, setIsOtpSent] = useState(false);
    const [devOtp, setDevOtp] = useState('');
    const [timer, setTimer] = useState(0);
    const [otpCount, setOtpCount] = useState({ current: 0, total: 3 });
    const [blockedMessage, setBlockedMessage] = useState('');
    const [isBlocked, setIsBlocked] = useState(false);

    useEffect(() => {
        if (token) {
            router.replace('/');
        }
    }, [router, token]);

    const handleBlockedCheck = () => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        if (params.get('blocked') !== '1') {
            setBlockedMessage('');
            setIsBlocked(false);
            return;
        }
        setIsBlocked(true);
        let msg = 'Your account is blocked. Please contact support.';
        const stored = sessionStorage.getItem('blocked_message');
        if (stored) {
            msg = stored;
            sessionStorage.removeItem('blocked_message');
        }
        setBlockedMessage(msg);
    };

    useEffect(() => {
        handleBlockedCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        let interval;
        if (timer > 0) {
            interval = setInterval(() => {
                setTimer((prev) => prev - 1);
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [timer]);

    // Prevent showing the login form if we are already logged in or still checking
    // Must be after all hooks to follow Rules of Hooks
    if (authLoading || token) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50">
                <Loader2 className="h-10 w-10 animate-spin text-cyan-600" />
            </div>
        );
    }

    const normalizeEmail = (value) => String(value || '').trim().toLowerCase();
    const normalizePhone = (value) => String(value || '').replace(/\D/g, '').slice(0, 10);

    const isPhone = (val) => /^\d{10}$/.test(normalizePhone(val));

    const handleSendOtp = async () => {
        const phone = normalizePhone(form.identifier);
        if (phone.length !== 10) {
            setErrors({ identifier: 'Enter a valid 10-digit mobile number to get OTP' });
            return;
        }

        try {
            setLoading(true);
            setErrors({});
            const data = await sendOtp(phone, { purpose: 'login' });
            setIsOtpSent(true);
            setDevOtp(data?.devOtp ? String(data.devOtp) : '');
            setTimer(30); // 30 seconds cooldown
            if (data?.resendCount !== undefined) {
                setOtpCount({ current: data.resendCount + 1, total: 3 });
            }
            showToast(data?.message || 'OTP sent successfully. Enter it below.', 'success');
        } catch (error) {
            const msg = error?.data?.message || error?.message || 'Failed to send OTP';
            setErrors({ identifier: msg });
            if (error?.status !== 404) {
                showToast(msg, 'error');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleLogin = async () => {
        const identifier = String(form.identifier || '').trim();
        const secret = String(form.secret || '').trim();
        const nextErrors = {};

        if (!identifier) nextErrors.identifier = 'Email or Phone is required';
        if (!secret) nextErrors.secret = isOtpSent ? 'OTP is required' : 'Password is required';

        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors);
            return;
        }

        try {
            setLoading(true);
            setErrors({});

            if (isOtpSent && /^\d{6}$/.test(secret) && isPhone(identifier)) {
                // Verify OTP
                const data = await verifyOtp(normalizePhone(identifier), secret);
                if (data?.token && data?.user) {
                    login(data.token, data.user);
                    showToast('Logged in successfully', 'success');
                    router.replace(data.user?.kyc !== 'APPROVED' ? '/kyc' : '/');
                    router.refresh();
                    return;
                }
                throw new Error(data?.message || 'OTP verification failed');
            } else {
                // Password Login
                const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
                const payload = isEmail ? { email: normalizeEmail(identifier), password: secret } : { phone: normalizePhone(identifier), password: secret };

                const data = await loginWithPassword(payload.email || undefined, payload.password, payload.phone || undefined);

                if (data?.token && data?.user) {
                    login(data.token, data.user);
                    showToast('Logged in successfully', 'success');
                    router.replace(data.user?.kyc !== 'APPROVED' ? '/kyc' : '/');
                    router.refresh();
                    return;
                }
                throw new Error(data?.message || 'Login failed');
            }
        } catch (error) {
            setErrors({ secret: error.message || 'Invalid credentials' });
            showToast(error.message || 'Invalid credentials', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(34,211,238,0.16),transparent_40%),linear-gradient(180deg,#f8fafc_0%,#ecfeff_100%)] px-4 py-8 sm:px-6 lg:px-8">
            <div className="mx-auto grid max-w-6xl items-center gap-8 lg:grid-cols-2">
                <section className="order-2 lg:order-1">
                    <div className="max-w-xl rounded-4xl border border-white/80 bg-white/80 p-8 shadow-[0_25px_80px_rgba(15,23,42,0.12)] backdrop-blur">
                        <p className="text-xs font-bold uppercase tracking-[0.28em] text-cyan-700">Login</p>
                        <h1 className="mt-2 text-4xl font-black tracking-tight text-slate-950">Welcome back</h1>
                        <p className="mt-3 text-sm leading-6 text-slate-600">
                            Login with your email and password. If you forget either, use recovery to reset on a separate page.
                        </p>

                        {isBlocked ? (
                            <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                                <p className="font-semibold">{blockedMessage || 'Your account is blocked. Please contact support.'}</p>
                                <Link href="/support" className="mt-1 inline-block text-xs font-semibold underline underline-offset-2 text-red-900">
                                    Contact Customer Support
                                </Link>
                            </div>
                        ) : null}

                        <div className="mt-8 space-y-5">
                            <div className="relative">
                                <LoginField
                                    icon={Mail}
                                    type="text"
                                    placeholder="Email or Phone Number"
                                    value={form.identifier}
                                    error={errors.identifier}
                                    onChange={(event) => {
                                        setForm((prev) => ({ ...prev, identifier: event.target.value }));
                                        setIsOtpSent(false); // Reset OTP state if identifier changes
                                        setDevOtp('');
                                    }}
                                />
                                {isPhone(form.identifier) && (
                                    <button
                                        type="button"
                                        onClick={handleSendOtp}
                                        disabled={loading || timer > 0}
                                        className="absolute right-3 top-[10px] rounded-xl bg-cyan-50 px-3 py-1.5 text-xs font-bold text-cyan-700 hover:bg-cyan-100 disabled:opacity-50"
                                    >
                                        {timer > 0 ? `Resend in ${timer}s` : (isOtpSent ? 'Resend OTP' : 'Get OTP')}
                                        {otpCount.current > 0 && ` (${otpCount.current}/${otpCount.total})`}
                                    </button>
                                )}
                            </div>

                            <div>
                                <div className="relative">
                                    <Lock className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        placeholder={isOtpSent ? 'Enter 6-digit OTP' : 'Enter Password or OTP'}
                                        value={form.secret}
                                        onChange={(event) => setForm((prev) => ({ ...prev, secret: event.target.value }))}
                                        className={`w-full rounded-2xl border bg-white px-11 py-3.5 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100 ${errors.secret ? 'border-rose-400' : 'border-slate-200'}`}
                                    />
                                    {!isOtpSent && (
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword((prev) => !prev)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                                        >
                                            {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                                        </button>
                                    )}
                                </div>
                                {errors.secret ? <p className="mt-2 text-sm text-rose-600">{errors.secret}</p> : null}
                            </div>

                            {isOtpSent && (
                                <div className="space-y-2">
                                    <div className="rounded-2xl border border-cyan-100 bg-cyan-50/50 px-4 py-2.5 text-xs text-cyan-800">
                                        OTP has been sent to your phone. Please enter it in the field above.
                                    </div>
                                    {devOtp ? (
                                        <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
                                            <span>
                                                Dev OTP: <strong className="font-mono text-sm tracking-widest">{devOtp}</strong>
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setForm((prev) => ({ ...prev, secret: devOtp }))}
                                                className="rounded-lg bg-amber-200/80 px-2.5 py-1 font-bold text-amber-950 hover:bg-amber-300"
                                            >
                                                Auto-fill
                                            </button>
                                        </div>
                                    ) : null}
                                </div>
                            )}

                            <div className="flex items-center justify-between text-sm font-semibold">
                                <Link href="/forgot-password" className="text-amber-700 hover:text-amber-800">
                                    Forgot password?
                                </Link>
                                <Link href="/signup" className="text-cyan-700 hover:text-cyan-800">
                                    Create account
                                </Link>
                            </div>

                            <button
                                type="button"
                                disabled={loading}
                                onClick={handleLogin}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-slate-950/15 transition hover:-translate-y-0.5 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-70"
                            >
                                {loading ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : null}
                                {isOtpSent ? 'Verify & Login' : 'Login'}
                                <ArrowRight className="h-4.5 w-4.5" />
                            </button>
                        </div>
                    </div>
                </section>

                <section className="order-1 rounded-4xl border border-white/70 bg-white/70 p-8 shadow-[0_20px_70px_rgba(8,47,73,0.12)] backdrop-blur lg:order-2">
                    <h2 className="text-3xl font-black tracking-tight text-slate-950">Secure sign-in for returning users</h2>
                    <p className="mt-3 text-sm leading-7 text-slate-600">
                        Access your account quickly with email and password. If you need help, you can create a new account from the signup page or recover access from the forgot-password page.
                    </p>
                    <div className="mt-6 grid gap-3 text-sm text-slate-700">
                        <div className="rounded-2xl border border-cyan-100 bg-cyan-50/70 px-4 py-3">Fast login with email and password</div>
                        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3">Clear navigation to signup for new users</div>
                        <div className="rounded-2xl border border-amber-100 bg-amber-50/70 px-4 py-3">Recovery page for forgotten email or password</div>
                    </div>
                </section>
            </div>
        </div>
    );
}
