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

function OtpInputs({ value, onChange, error, idPrefix = 'login' }) {
    const digits = String(value || '').padEnd(6, ' ').slice(0, 6).split('');

    const handleChange = (nextValue, index) => {
        const val = nextValue.replace(/\D/g, '').slice(-1);
        const nextDigits = [...digits];
        nextDigits[index] = val || ' ';
        onChange(nextDigits.join('').trim());

        if (val && index < 5) {
            const nextInput = document.getElementById(`${idPrefix}-otp-${index + 1}`);
            if (nextInput) nextInput.focus();
        }
    };

    const handleKeyDown = (e, index) => {
        if (e.key === 'Backspace' && !digits[index].trim() && index > 0) {
            const prevInput = document.getElementById(`${idPrefix}-otp-${index - 1}`);
            if (prevInput) {
                prevInput.focus();
                const nextDigits = [...digits];
                nextDigits[index - 1] = ' ';
                onChange(nextDigits.join('').trim());
            }
        }
    };

    const handlePaste = (e) => {
        e.preventDefault();
        const pasteData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
        if (pasteData) {
            onChange(pasteData);
            const nextIndex = Math.min(pasteData.length, 5);
            const targetInput = document.getElementById(`${idPrefix}-otp-${nextIndex}`);
            if (targetInput) targetInput.focus();
        }
    };

    return (
        <div>
            <div className="flex justify-between gap-2 sm:gap-3" onPaste={handlePaste}>
                {[0, 1, 2, 3, 4, 5].map((index) => (
                    <input
                        key={index}
                        id={`${idPrefix}-otp-${index}`}
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={1}
                        value={digits[index] === ' ' ? '' : digits[index]}
                        onKeyDown={(e) => handleKeyDown(e, index)}
                        onChange={(e) => handleChange(e.target.value, index)}
                        className={`h-14 w-12 rounded-2xl border bg-white text-center text-xl font-black shadow-sm outline-none transition-all focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100 ${
                            error ? 'border-rose-400 bg-rose-50' : 'border-slate-200'
                        } ${digits[index] !== ' ' ? 'border-cyan-500 bg-cyan-50/30' : ''}`}
                    />
                ))}
            </div>
            {error ? <p className="mt-2.5 text-center text-sm font-semibold text-rose-600">{error}</p> : null}
        </div>
    );
}

export default function LoginPage() {
    const router = useRouter();
    const { token, login, loginWithPassword, sendOtp, verifyOtp, authLoading } = useAppContext();

    const [loginMethod, setLoginMethod] = useState('password'); // 'password' or 'otp'
    const [otpStep, setOtpStep] = useState(1); // 1: phone, 2: otp
    const [form, setForm] = useState({ email: '', phone: '', password: '', otp: '' });
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [blockedMessage, setBlockedMessage] = useState('');
    const [isBlocked, setIsBlocked] = useState(false);
    const [devOtp, setDevOtp] = useState('');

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

    const handleLoginWithPassword = async () => {
        const identifier = String(form.email || '').trim();
        const password = String(form.password || '').trim();
        const nextErrors = {};

        if (!identifier) nextErrors.email = 'Email or Phone is required';
        if (!password) nextErrors.password = 'Password is required';

        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors);
            return;
        }

        try {
            setLoading(true);
            setErrors({});

            // Determine if identifier is email or phone
            const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
            const payload = isEmail ? { email: normalizeEmail(identifier), password } : { phone: normalizePhone(identifier), password };

            const data = await loginWithPassword(payload.email || undefined, payload.password, payload.phone || undefined);

            if (data?.token && data?.user) {
                login(data.token, data.user);
                showToast('Logged in successfully', 'success');
                router.replace(data.user?.kyc !== 'APPROVED' ? '/kyc' : '/');
                router.refresh();
                return;
            }

            throw new Error(data?.message || 'Login failed');
        } catch (error) {
            setErrors({ password: error.message || 'Invalid credentials' });
            showToast(error.message || 'Invalid credentials', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleSendOtp = async () => {
        const phone = normalizePhone(form.phone);
        if (phone.length !== 10) {
            setErrors({ phone: 'Enter a valid 10-digit mobile number' });
            return;
        }

        try {
            setLoading(true);
            setErrors({});
            const data = await sendOtp(phone, { purpose: 'login' });
            setDevOtp(data?.devOtp || '');
            setOtpStep(2);
            showToast('OTP sent successfully', 'success');
        } catch (error) {
            const msg = error?.data?.message || error?.message || 'Failed to send OTP';
            setErrors({ phone: msg });
            showToast(msg, 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = async () => {
        const phone = normalizePhone(form.phone);
        const otp = String(form.otp || '').trim();

        if (otp.length !== 6) {
            setErrors({ otp: 'Enter 6-digit OTP' });
            return;
        }

        try {
            setLoading(true);
            setErrors({});
            const data = await verifyOtp(phone, otp);

            if (data?.needsRegistration) {
                showToast('Number not registered. Please sign up.', 'info');
                // Could potentially redirect to signup with tempToken
                return;
            }

            if (data?.token && data?.user) {
                login(data.token, data.user);
                showToast('Logged in successfully', 'success');
                router.replace(data.user?.kyc !== 'APPROVED' ? '/kyc' : '/');
                router.refresh();
                return;
            }

            throw new Error(data?.message || 'OTP verification failed');
        } catch (error) {
            const msg = error?.data?.message || error?.message || 'Invalid OTP';
            setErrors({ otp: msg });
            showToast(msg, 'error');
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

                        <div className="mt-6 flex rounded-2xl bg-slate-100 p-1">
                            <button
                                onClick={() => { setLoginMethod('password'); setErrors({}); }}
                                className={`flex-1 rounded-xl py-2 text-sm font-bold transition ${loginMethod === 'password' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                            >
                                Password
                            </button>
                            <button
                                onClick={() => { setLoginMethod('otp'); setErrors({}); }}
                                className={`flex-1 rounded-xl py-2 text-sm font-bold transition ${loginMethod === 'otp' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                            >
                                OTP Login
                            </button>
                        </div>

                        <div className="mt-7 space-y-4">
                            {loginMethod === 'password' ? (
                                <>
                                    <LoginField
                                        icon={Mail}
                                        type="text"
                                        placeholder="Email or Phone Number"
                                        value={form.email}
                                        error={errors.email}
                                        onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                                    />

                                    <div>
                                        <div className="relative">
                                            <Lock className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                                            <input
                                                type={showPassword ? 'text' : 'password'}
                                                autoComplete="current-password"
                                                placeholder="Password"
                                                value={form.password}
                                                onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
                                                className={`w-full rounded-2xl border bg-white px-11 py-3.5 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100 ${errors.password ? 'border-rose-400' : 'border-slate-200'}`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword((prev) => !prev)}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                                            >
                                                {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                                            </button>
                                        </div>
                                        {errors.password ? <p className="mt-2 text-sm text-rose-600">{errors.password}</p> : null}
                                    </div>

                                    <div className="flex items-center justify-between text-sm">
                                        <Link href="/forgot-password" Name="font-semibold text-amber-700 hover:text-amber-800">
                                            Forgot email or password?
                                        </Link>
                                        <Link href="/signup" className="font-semibold text-cyan-700 hover:text-cyan-800">
                                            Create account
                                        </Link>
                                    </div>

                                    <button
                                        type="button"
                                        disabled={loading}
                                        onClick={handleLoginWithPassword}
                                        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-slate-950/15 transition hover:-translate-y-0.5 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-70"
                                    >
                                        {loading ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : null}
                                        Login
                                        <ArrowRight className="h-4.5 w-4.5" />
                                    </button>
                                </>
                            ) : (
                                <div className="space-y-5">
                                    {otpStep === 1 ? (
                                        <>
                                            <LoginField
                                                icon={Phone}
                                                type="tel"
                                                placeholder="10-digit mobile number"
                                                value={form.phone}
                                                error={errors.phone}
                                                onChange={(event) => setForm((prev) => ({ ...prev, phone: normalizePhone(event.target.value) }))}
                                            />
                                            <button
                                                type="button"
                                                disabled={loading}
                                                onClick={handleSendOtp}
                                                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-slate-950/15 transition hover:-translate-y-0.5 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-70"
                                            >
                                                {loading ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : null}
                                                Send OTP
                                                <ArrowRight className="h-4.5 w-4.5" />
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <div className="rounded-2xl border border-cyan-100 bg-cyan-50/70 px-4 py-3 text-sm text-cyan-900">
                                                <p>OTP sent to +91 {form.phone}</p>
                                            </div>
                                            <OtpInputs
                                                value={form.otp}
                                                error={errors.otp}
                                                onChange={(otp) => setForm((prev) => ({ ...prev, otp }))}
                                            />
                                            <div className="flex gap-3">
                                                <button
                                                    onClick={() => setOtpStep(1)}
                                                    className="flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                                                >
                                                    Back
                                                </button>
                                                <button
                                                    onClick={handleVerifyOtp}
                                                    disabled={loading}
                                                    className="flex-[2] rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-900 disabled:opacity-70"
                                                >
                                                    {loading ? <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> : null}
                                                    Verify & Login
                                                </button>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={handleSendOtp}
                                                disabled={loading}
                                                className="w-full text-center text-sm font-semibold text-cyan-700 hover:text-cyan-800"
                                            >
                                                Resend OTP
                                            </button>
                                        </>
                                    )}

                                    <div className="text-center">
                                        <Link href="/signup" className="text-sm font-semibold text-cyan-700 hover:text-cyan-800">
                                            New here? Create an account
                                        </Link>
                                    </div>

                                    {devOtp && (
                                        <div className="rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-center">
                                            <p className="text-xs font-bold uppercase tracking-wider text-amber-800">Development Mode</p>
                                            <p className="mt-1 text-sm font-semibold text-amber-900">
                                                Use OTP: <span className="text-base tracking-[0.2em]">{devOtp}</span>
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}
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
