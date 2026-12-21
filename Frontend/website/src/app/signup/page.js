"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
    const val = nextValue.replace(/\D/g, "").slice(-1); // Only take the last digit if multiple (except paste)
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

export default function SignupPage() {
  const router = useRouter();
  const { token, login, sendOtp, verifyOtp, completeRegistration } =
    useAppContext();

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
  const [devOtp, setDevOtp] = useState("");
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
    if (cooldownLeft <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldownLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownLeft]);

  const normalizePhone = (value) =>
    String(value || "")
      .replace(/\D/g, "")
      .slice(0, 10);
  const normalizeEmail = (value) =>
    String(value || "")
      .trim()
      .toLowerCase();
  const getApiErrorMessage = (error, fallback) => {
    const message = String(
      error?.data?.message ||
        error?.response?.data?.message ||
        error?.message ||
        fallback,
    ).trim();
    return message || fallback;
  };
  const formatSeconds = (seconds) => {
    const safe = Math.max(0, Number(seconds || 0));
    const mins = String(Math.floor(safe / 60)).padStart(2, "0");
    const secs = String(safe % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  };

  const otpResendStatusMessage =
    cooldownLeft > 0
      ? `Please wait ${cooldownLeft}s before resending OTP.`
      : resendRemaining <= 0
        ? `Resend limit reached. Try again after ${resendResetAtIst || "12:00 AM IST"}.`
        : "";

  const applyOtpMeta = (data, { isResend = false } = {}) => {
    const nextResendCount = Number(
      data?.resendCount ?? (isResend ? resendCount + 1 : 0),
    );
    const nextResendRemaining = Number(
      data?.resendRemaining ?? Math.max(0, 2 - nextResendCount),
    );
    const nextCooldown = Number(
      data?.resendCooldownSeconds ?? resendCooldownSeconds ?? 30,
    );
    const validitySeconds = Number(data?.otpValiditySeconds ?? 10 * 60);
    const nextResetAtIst = String(data?.nextResetAtIst || "").trim();

    setResendCount(Math.max(0, nextResendCount));
    setResendRemaining(Math.max(0, nextResendRemaining));
    setResendCooldownSeconds(Math.max(1, nextCooldown));
    setResendResetAtIst(nextResetAtIst);
    setOtpValidityMinutes(
      Math.max(1, Math.ceil(Math.max(60, validitySeconds) / 60)),
    );
    setCooldownLeft(isResend ? Math.max(0, nextCooldown) : 0);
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
      setForm((prev) => ({ ...prev, phone }));
      setTempToken("");
      setForm((prev) => ({ ...prev, otp: "" }));
      setDevOtp(data?.devOtp ? String(data.devOtp) : "");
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
    if (loading) return;

    if (resendRemaining <= 0) {
      const limitMessage = resendResetAtIst
        ? `Resend limit reached. Try again after ${resendResetAtIst}.`
        : "Resend limit reached. Try again after 12:00 AM IST.";
      showToast(limitMessage, "error");
      return;
    }

    if (cooldownLeft > 0) {
      const waitMessage = `Please wait ${cooldownLeft}s before resending OTP.`;
      showToast(waitMessage, "error");
      return;
    }

    try {
      setLoading(true);
      setErrors((prev) => ({ ...prev, otp: "" }));
      const data = await sendOtp(normalizePhone(form.phone), {
        purpose: "signup",
      });
      setForm((prev) => ({ ...prev, otp: "" }));
      setDevOtp(data?.devOtp ? String(data.devOtp) : "");
      applyOtpMeta(data, { isResend: true });
      showToast(data?.message || "OTP resent successfully", "success");
    } catch (error) {
      const message = getApiErrorMessage(error, "Failed to resend OTP");
      const retryAfter = Number(error?.data?.retryAfterSeconds || 0);

      if (retryAfter > 0) setCooldownLeft(retryAfter);
      if (Number(error?.data?.resendRemaining) >= 0) {
        setResendRemaining(Math.max(0, Number(error.data.resendRemaining)));
      }
      if (Number(error?.data?.resendCount) >= 0) {
        setResendCount(Math.max(0, Number(error.data.resendCount)));
      }
      if (error?.data?.nextResetAtIst) {
        setResendResetAtIst(String(error.data.nextResetAtIst));
      }

      setErrors((prev) => ({ ...prev, otp: message }));
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  };

  const onVerifyOtp = async () => {
    const otp = String(form.otp || "")
      .replace(/\D/g, "")
      .slice(0, 6);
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
        router.refresh();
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
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      nextErrors.email = "Enter a valid email address";
    if (!password) nextErrors.password = "Password is required";
    else if (password.length < 6)
      nextErrors.password = "Password must be at least 6 characters";

    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    try {
      setLoading(true);
      setErrors({});
      const data = await completeRegistration(tempToken, {
        name,
        email,
        password,
        referralCode: referralCode || undefined,
      });
      if (data?.token && data?.user) {
        login(data.token, data.user);
        showToast("Account created successfully", "success");
        router.replace("/kyc");
        router.refresh();
        return;
      }
      throw new Error(data?.message || "Signup failed");
    } catch (error) {
      const message = getApiErrorMessage(error, "Signup failed");
      const lowerMessage = message.toLowerCase();

      if (lowerMessage.includes("email")) {
        setErrors({ email: message });
      } else if (lowerMessage.includes("name")) {
        setErrors({ name: message });
      } else if (lowerMessage.includes("password")) {
        setErrors({ password: message });
      } else if (lowerMessage.includes("referral")) {
        setErrors({ referralCode: message });
      } else if (lowerMessage.includes("token") || lowerMessage.includes("session")) {
        setErrors({ otp: message });
        showToast(message, "error");
        setStep(2); // Go back to OTP if session expired
      } else {
        setErrors({ password: message }); // Fallback
      }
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
            <p className="text-xs font-bold uppercase tracking-[0.28em] text-cyan-700">
              Signup
            </p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-950">
              Create your account
            </h1>
          </div>
          <div className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            Step {step}/3
          </div>
        </div>

        <div className="mt-3 flex gap-2">
          <div
            className={`h-2 flex-1 rounded-full ${step >= 1 ? "bg-cyan-500" : "bg-slate-200"}`}
          />
          <div
            className={`h-2 flex-1 rounded-full ${step >= 2 ? "bg-cyan-500" : "bg-slate-200"}`}
          />
          <div
            className={`h-2 flex-1 rounded-full ${step >= 3 ? "bg-cyan-500" : "bg-slate-200"}`}
          />
        </div>

        <div className="mt-7 space-y-5">
          {step === 1 ? (
            <>
              <Field
                icon={Phone}
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit mobile number"
                value={form.phone}
                error={errors.phone}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    phone: normalizePhone(event.target.value),
                  }))
                }
              />
              <button
                onClick={onSendOtp}
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-slate-900 disabled:opacity-70"
              >
                {loading ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                ) : null}
                Send OTP
                <ArrowRight className="h-4.5 w-4.5" />
              </button>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <div className="rounded-2xl border border-cyan-100 bg-cyan-50/70 px-4 py-3 text-sm text-cyan-900">
                <p>OTP sent to +91 {form.phone}</p>
                <p className="mt-1 text-xs text-cyan-800">
                  OTP valid for {otpValidityMinutes} minutes. Resends used:{" "}
                  {resendCount}/2.
                </p>
              </div>
              {devOtp ? (
                <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
                  <span>
                    Dev OTP:{" "}
                    <strong className="font-mono text-sm tracking-widest">
                      {devOtp}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, otp: devOtp }))}
                    className="rounded-lg bg-amber-200/80 px-2.5 py-1 font-bold text-amber-950 hover:bg-amber-300"
                  >
                    Auto-fill
                  </button>
                </div>
              ) : null}
              <OtpInputs
                value={form.otp}
                error={errors.otp}
                onChange={(otp) => setForm((prev) => ({ ...prev, otp }))}
              />
              {otpResendStatusMessage ? (
                <p className="text-sm font-medium text-rose-600">
                  {otpResendStatusMessage}
                </p>
              ) : null}
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                <span>Resend left: {resendRemaining}</span>
                {cooldownLeft > 0 ? (
                  <span>Resend in {formatSeconds(cooldownLeft)}</span>
                ) : resendRemaining <= 0 ? (
                  <span>Try after {resendResetAtIst || "12:00 AM IST"}</span>
                ) : (
                  <span>You can resend now</span>
                )}
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setStep(1)}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Change number
                </button>
                <button
                  onClick={onVerifyOtp}
                  disabled={loading}
                  className="w-full rounded-2xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white hover:bg-slate-900 disabled:opacity-70"
                >
                  Verify OTP
                </button>
              </div>
              <button
                type="button"
                onClick={onResendOtp}
                disabled={loading || cooldownLeft > 0 || resendRemaining <= 0}
                className="inline-flex w-full items-center justify-center rounded-2xl border border-cyan-200 bg-white px-5 py-3 text-sm font-semibold text-cyan-800 transition hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {resendRemaining <= 0
                  ? resendResetAtIst
                    ? `Try after ${resendResetAtIst}`
                    : "Try after 12:00 AM IST"
                  : cooldownLeft > 0
                    ? `Resend OTP in ${formatSeconds(cooldownLeft)}`
                    : "Resend OTP"}
              </button>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <Field
                icon={User}
                placeholder="Full name"
                value={form.name}
                error={errors.name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, name: event.target.value }))
                }
              />
              <Field
                icon={Mail}
                type="email"
                placeholder="Email address"
                value={form.email}
                error={errors.email}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, email: event.target.value }))
                }
              />
              <div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Create password"
                    value={form.password}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        password: event.target.value,
                      }))
                    }
                    className={`w-full rounded-2xl border bg-white px-11 py-3.5 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-600 focus:ring-4 focus:ring-cyan-100 ${errors.password ? "border-rose-400" : "border-slate-200"}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4.5 w-4.5" />
                    ) : (
                      <Eye className="h-4.5 w-4.5" />
                    )}
                  </button>
                </div>
                {errors.password ? (
                  <p className="mt-2 text-sm text-rose-600">
                    {errors.password}
                  </p>
                ) : null}
              </div>
              <Field
                icon={Hash}
                placeholder="Referral code (optional)"
                value={form.referralCode}
                error={errors.referralCode}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    referralCode: event.target.value,
                  }))
                }
              />

              <button
                onClick={onCompleteSignup}
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-slate-900 disabled:opacity-70"
              >
                {loading ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                ) : null}
                Complete Signup
                <CheckCircle2 className="h-4.5 w-4.5" />
              </button>
            </>
          ) : null}
        </div>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-cyan-700 hover:text-cyan-800"
          >
            Login
          </Link>
        </p>

      </div>
    </div>
  );
}
