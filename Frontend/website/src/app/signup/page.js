"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Hash,
  Loader2,
  Lock,
  Mail,
  Phone,
  User,
} from "lucide-react";
import { useAppContext } from "@/context/context";
import { showToast } from "@/utils/toast";

function Field({ icon: Icon, error, className = "", ...props }) {
  return (
    <div>
      <div className="relative">
        {Icon ? (
          <Icon className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
        ) : null}
        <input
          {...props}
          className={`w-full rounded-2xl border bg-white px-11 py-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100 ${error ? "border-rose-400" : "border-slate-200"} ${className}`}
        />
      </div>
      {error ? <p className="mt-2 text-sm text-rose-600">{error}</p> : null}
    </div>
  );
}

function OtpInputs({ value, onChange, error, idPrefix = "signup" }) {
  const digits = String(value || "").padEnd(6, " ").slice(0, 6).split("");

  const handleChange = (nextValue, index) => {
    const val = nextValue.replace(/\D/g, "").slice(-1); 
    const nextDigits = [...digits];
    nextDigits[index] = val || " ";
    onChange(nextDigits.join("").trim());

    if (val && index < 5) {
      const nextInput = document.getElementById(`${idPrefix}-otp-${index + 1}`);
      if (nextInput) nextInput.focus();
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === "Backspace" && !digits[index].trim() && index > 0) {
      const prevInput = document.getElementById(`${idPrefix}-otp-${index - 1}`);
      if (prevInput) {
        prevInput.focus();
        const nextDigits = [...digits];
        nextDigits[index - 1] = " ";
        onChange(nextDigits.join("").trim());
      }
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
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
            value={digits[index] === " " ? "" : digits[index]}
            onKeyDown={(e) => handleKeyDown(e, index)}
            onChange={(e) => handleChange(e.target.value, index)}
            className={`h-14 w-12 rounded-2xl border bg-white text-center text-xl font-black shadow-sm outline-none transition-all focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100 ${
              error ? "border-rose-400 bg-rose-50" : "border-slate-200"
            } ${digits[index] !== " " ? "border-cyan-500 bg-cyan-50/30" : ""}`}
          />
        ))}
      </div>
      {error ? <p className="mt-2.5 text-center text-sm font-semibold text-rose-600">{error}</p> : null}
    </div>
  );
}

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { token, login, sendOtp, verifyOtp, completeRegistration } = useAppContext();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [tempToken, setTempToken] = useState("");
  const [resendCount, setResendCount] = useState(0);
  const [resendRemaining, setResendRemaining] = useState(2);
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState(30);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [otpValidityMinutes, setOtpValidityMinutes] = useState(10);
  const [resendResetAtIst, setResendResetAtIst] = useState("");
  const [errors, setErrors] = useState({});
  const [form, setForm] = useState({
    phone: "",
    otp: "",
    name: "",
    email: "",
    password: "",
    referralCode: "",
  });

  useEffect(() => {
    if (token) router.replace("/");
  }, [router, token]);

  useEffect(() => {
    const ref = searchParams.get("ref");
    if (ref) {
      setForm((prev) => ({ ...prev, referralCode: ref.toUpperCase() }));
    }
  }, [searchParams]);

  useEffect(() => {
    if (cooldownLeft <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldownLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownLeft]);

  const normalizePhone = (value) => String(value || "").replace(/\D/g, "").slice(0, 10);
  const normalizeEmail = (value) => String(value || "").trim().toLowerCase();
  
  const getApiErrorMessage = (error, fallback) => {
    return String(error?.data?.message || error?.response?.data?.message || error?.message || fallback).trim();
  };

  const formatSeconds = (seconds) => {
    const safe = Math.max(0, Number(seconds || 0));
    const mins = String(Math.floor(safe / 60)).padStart(2, "0");
    const secs = String(safe % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  };

  const otpResendStatusMessage = cooldownLeft > 0 
    ? `Please wait ${cooldownLeft}s before resending OTP.` 
    : resendRemaining <= 0 
    ? `Resend limit reached. Try again after ${resendResetAtIst || "12:00 AM IST"}.` 
    : "";

  const applyOtpMeta = (data, { isResend = false } = {}) => {
    setResendCount(Math.max(0, Number(data?.resendCount ?? (isResend ? resendCount + 1 : 0))));
    setResendRemaining(Math.max(0, Number(data?.resendRemaining ?? Math.max(0, 2 - resendCount))));
    setResendCooldownSeconds(Math.max(1, Number(data?.resendCooldownSeconds ?? 30)));
    setResendResetAtIst(String(data?.nextResetAtIst || "").trim());
    setOtpValidityMinutes(Math.max(1, Math.ceil(Math.max(60, Number(data?.otpValiditySeconds ?? 600)) / 60)));
    setCooldownLeft(isResend ? Math.max(0, Number(data?.resendCooldownSeconds ?? 30)) : 0);
  };

  const onSendOtp = async () => {
    const phone = normalizePhone(form.phone);
    if (phone.length !== 10) {
      setErrors({ phone: "Enter a valid 10-digit mobile number" });
      return;
    }
    try {
      setLoading(true);
      setErrors({});
      const data = await sendOtp(phone, { purpose: "signup" });
      setForm((prev) => ({ ...prev, phone, otp: "" }));
      setTempToken("");
      applyOtpMeta(data, { isResend: false });
      setStep(2);
      showToast(data?.message || "OTP sent to your phone", "success");
    } catch (error) {
      const message = getApiErrorMessage(error, "Failed to send OTP");
      setErrors({ phone: message });
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  };

  const onResendOtp = async () => {
    if (loading || cooldownLeft > 0 || resendRemaining <= 0) return;
    try {
      setLoading(true);
      setErrors((prev) => ({ ...prev, otp: "" }));
      const data = await sendOtp(normalizePhone(form.phone), { purpose: "signup" });
      setForm((prev) => ({ ...prev, otp: "" }));
      applyOtpMeta(data, { isResend: true });
      showToast(data?.message || "OTP resent successfully", "success");
    } catch (error) {
      const message = getApiErrorMessage(error, "Failed to resend OTP");
      setErrors((prev) => ({ ...prev, otp: message }));
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  };

  const onVerifyOtp = async () => {
    const otp = String(form.otp || "").replace(/\D/g, "").slice(0, 6);
    if (otp.length !== 6) {
      setErrors({ otp: "Enter the 6-digit OTP" });
      return;
    }
    try {
      setLoading(true);
      setErrors({});
      const data = await verifyOtp(normalizePhone(form.phone), otp);
      if (data?.needsRegistration) {
        setTempToken(data.tempToken || "");
        setStep(3);
        return;
      }
      if (data?.token && data?.user) {
        login(data.token, data.user);
        router.replace("/kyc");
        return;
      }
      throw new Error(data?.message || "OTP verification failed");
    } catch (error) {
      const message = getApiErrorMessage(error, "OTP verification failed");
      setErrors({ otp: message });
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  };

  const onCompleteSignup = async () => {
    const name = String(form.name || "").trim();
    const email = normalizeEmail(form.email);
    const password = String(form.password || "").trim();
    const referralCode = String(form.referralCode || "").trim();
    const nextErrors = {};

    if (!tempToken) nextErrors.otp = "Session expired. Verify OTP again.";
    if (!name) nextErrors.name = "Name is required";
    if (!email) nextErrors.email = "Email is required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = "Enter a valid email address";
    if (!password) nextErrors.password = "Password is required";
    else if (password.length < 6) nextErrors.password = "Password must be at least 6 characters";

    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    try {
      setLoading(true);
      setErrors({});
      const data = await completeRegistration(tempToken, { name, email, password, referralCode: referralCode || undefined });
      if (data?.token && data?.user) {
        login(data.token, data.user);
        showToast("Account created successfully", "success");
        router.replace("/kyc");
        return;
      }
      throw new Error(data?.message || "Signup failed");
    } catch (error) {
      const message = getApiErrorMessage(error, "Signup failed");
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(56,189,248,0.18),transparent_40%),linear-gradient(180deg,#f8fafc_0%,#ecfeff_100%)] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl rounded-4xl border border-white/80 bg-white/90 p-8 shadow-[0_25px_80px_rgba(15,23,42,0.12)] backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.28em] text-cyan-700">Signup</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-950">Create your account</h1>
          </div>
          <div className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">Step {step}/3</div>
        </div>

        <div className="mt-3 flex gap-2">
          <div className={`h-2 flex-1 rounded-full ${step >= 1 ? "bg-cyan-500" : "bg-slate-200"}`} />
          <div className={`h-2 flex-1 rounded-full ${step >= 2 ? "bg-cyan-500" : "bg-slate-200"}`} />
          <div className={`h-2 flex-1 rounded-full ${step >= 3 ? "bg-cyan-500" : "bg-slate-200"}`} />
        </div>

        <div className="mt-7 space-y-5">
          {step === 1 && (
            <>
              <Field icon={Phone} type="tel" inputMode="numeric" maxLength={10} placeholder="10-digit mobile number" value={form.phone} error={errors.phone} onChange={(e) => setForm(p => ({ ...p, phone: normalizePhone(e.target.value) }))} />
              <button onClick={onSendOtp} disabled={loading} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-slate-900 disabled:opacity-70">
                {loading ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <ArrowRight className="h-4.5 w-4.5" />}
                Send OTP
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <div className="rounded-2xl border border-cyan-100 bg-cyan-50/70 px-4 py-3 text-sm text-cyan-900">
                <p>OTP sent to +91 {form.phone}</p>
              </div>
              <OtpInputs value={form.otp} error={errors.otp} onChange={(otp) => setForm(p => ({ ...p, otp }))} />
              <div className="flex gap-3">
                <button onClick={() => setStep(1)} className="w-full rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Back</button>
                <button onClick={onVerifyOtp} disabled={loading} className="w-full rounded-2xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white hover:bg-slate-900">Verify OTP</button>
              </div>
              <button onClick={onResendOtp} disabled={loading || cooldownLeft > 0 || resendRemaining <= 0} className="w-full rounded-2xl border border-cyan-200 bg-white px-5 py-3 text-sm font-semibold text-cyan-800 disabled:opacity-60">
                {cooldownLeft > 0 ? `Resend in ${formatSeconds(cooldownLeft)}` : "Resend OTP"}
              </button>
            </>
          )}

          {step === 3 && (
            <>
              <Field icon={User} placeholder="Full name" value={form.name} error={errors.name} onChange={(e) => setForm(p => ({ ...p, name: e.target.value }))} />
              <Field icon={Mail} type="email" placeholder="Email address" value={form.email} error={errors.email} onChange={(e) => setForm(p => ({ ...p, email: e.target.value }))} />
              <div className="relative">
                <Lock className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                <input type={showPassword ? "text" : "password"} placeholder="Create password" value={form.password} onChange={(e) => setForm(p => ({ ...p, password: e.target.value }))} className={`w-full rounded-2xl border bg-white px-11 py-3.5 pr-12 text-sm text-slate-900 outline-none ${errors.password ? "border-rose-400" : "border-slate-200"}`} />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-400">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>
              {errors.password && <p className="mt-1 text-sm text-rose-600">{errors.password}</p>}
              <Field icon={Hash} placeholder="Referral code (optional)" value={form.referralCode} error={errors.referralCode} onChange={(e) => setForm(p => ({ ...p, referralCode: e.target.value }))} />
              <button onClick={onCompleteSignup} disabled={loading} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-slate-900 disabled:opacity-70">
                {loading ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <CheckCircle2 className="h-4.5 w-4.5" />}
                Complete Signup
              </button>
            </>
          )}
        </div>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account? <Link href="/login" className="font-semibold text-cyan-700 hover:text-cyan-800">Login</Link>
        </p>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-cyan-600" /></div>}>
      <SignupForm />
    </Suspense>
  );
}
