import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState, useMemo, useRef } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sendForgotPasswordOtp, verifyForgotPasswordOtp, resetPassword } from "@/src/api";

type Step = 1 | 2 | 3;

function Field({ iconName, error, className = "", ...props }: {
  iconName: React.ComponentProps<typeof Ionicons>["name"];
  error?: string;
  className?: string;
} & React.ComponentProps<typeof TextInput>) {
  return (
    <View>
      <View className="relative">
        <View className="absolute left-4 top-0 bottom-0 justify-center z-10">
          <Ionicons name={iconName} size={18} color="#94a3b8" />
        </View>
        <TextInput
          {...props}
          placeholderTextColor="#94a3b8"
          className={`w-full rounded-2xl border bg-white px-11 py-3.5 text-sm text-slate-900 ${
            error ? "border-rose-400" : "border-slate-200"
          } ${className}`}
        />
      </View>
      {error ? <Text className="mt-2 text-sm text-rose-600">{error}</Text> : null}
    </View>
  );
}

function OtpInputs({ value, onChange, error, disabled }: {
  value: string;
  onChange: (nextValue: string) => void;
  error?: string;
  disabled?: boolean;
}) {
  const inputRefs = useRef<Array<TextInput | null>>([]);
  const digits = useMemo(() => Array.from({ length: 6 }, (_, i) => value[i] ?? ""), [value]);

  const focusInput = (i: number) => inputRefs.current[i]?.focus();

  const setOtpValue = (val: string, i: number) => {
    const sanitized = val.replace(/\D/g, "");
    if (!sanitized) {
      const next = [...digits];
      next[i] = "";
      onChange(next.join(""));
      return;
    }
    const next = [...digits];
    next[i] = sanitized.slice(-1);
    onChange(next.join(""));
    if (i < 5) focusInput(i + 1);
  };

  return (
    <View>
      <View className="flex-row justify-between gap-2">
        {digits.map((digit, i) => (
          <TextInput
            key={i}
            ref={(ref) => { inputRefs.current[i] = ref; }}
            value={digit}
            editable={!disabled}
            onChangeText={(text) => setOtpValue(text, i)}
            onKeyPress={({ nativeEvent }) => {
              if (nativeEvent.key === "Backspace" && !digit && i > 0) focusInput(i - 1);
            }}
            keyboardType="number-pad"
            maxLength={1}
            textAlign="center"
            className={`h-14 w-11 rounded-2xl border bg-white text-center text-lg font-bold text-slate-900 ${
              error ? "border-rose-400" : "border-slate-200"
            }`}
          />
        ))}
      </View>
      {error ? <Text className="mt-2 text-sm text-rose-600 text-center">{error}</Text> : null}
    </View>
  );
}

export default function ForgotPassword() {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>(1);
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [tempToken, setTempToken] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [timer, setTimer] = useState(0);
  const [otpCount, setOtpCount] = useState({ current: 0, total: 3 });
  const [otpMessage, setOtpMessage] = useState("");

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (timer > 0) {
      interval = setInterval(() => setTimer((prev) => prev - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [timer]);

  const normalizePhone = (val: string) => val.replace(/\D/g, "").slice(0, 10);

  const handleSendOtp = async () => {
    const cleaned = normalizePhone(phone);
    if (cleaned.length !== 10) {
      setErrors({ phone: "Enter a valid 10-digit number" });
      return;
    }
    try {
      setLoading(true);
      setErrors({});
      const data = await sendForgotPasswordOtp(cleaned);
      setTimer(30);
      if (data?.resendCount !== undefined) {
        setOtpCount({ current: data.resendCount + 1, total: 3 });
      }
      setOtpMessage(data?.message || `OTP sent to +91 ${cleaned}`);
      setStep(2);
      Alert.alert("Success", data?.message || "OTP sent successfully.");
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || "Failed to send OTP";
      setErrors({ phone: msg });
      Alert.alert("Error", msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.length !== 6) {
      setErrors({ otp: "Enter 6-digit OTP" });
      return;
    }
    try {
      setLoading(true);
      setErrors({});
      const data = await verifyForgotPasswordOtp(phone, otp);
      setTempToken(data.tempToken);
      setStep(3);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || "Invalid OTP";
      setErrors({ otp: msg });
      Alert.alert("Error", msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!password || password.length < 6) {
      setErrors({ password: "Password must be at least 6 characters" });
      return;
    }
    if (password !== confirmPassword) {
      setErrors({ confirmPassword: "Passwords do not match" });
      return;
    }
    if (!tempToken) return;

    try {
      setLoading(true);
      setErrors({});
      const data = await resetPassword(tempToken, password);
      Alert.alert("Success", "Password reset successfully. Please login.");
      router.replace("/login");
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || "Failed to reset password";
      setErrors({ password: msg });
      Alert.alert("Error", msg);
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    if (step === 1) router.back();
    else {
      if (step === 2) {
        setOtp("");
        setTimer(0);
        setOtpCount({ current: 0, total: 3 });
        setOtpMessage("");
      }
      setStep((prev) => (prev - 1) as Step);
    }
  };

  return (
    <View className="flex-1 bg-[#f8fafc]" style={{ paddingTop: insets.top }}>
      <View className="absolute -right-16 top-8 h-56 w-56 rounded-full bg-amber-200 opacity-40" />
      <View className="absolute -left-20 bottom-16 h-64 w-64 rounded-full bg-cyan-100 opacity-60" />

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} className="flex-1">
        <ScrollView className="flex-1 px-4" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingBottom: 40 }}>
          <View className="mx-auto w-full max-w-[460px]">
            <View className="mb-4 flex-row items-center justify-between">
              <Pressable onPress={handleBack} className="h-10 w-10 items-center justify-center rounded-full bg-white border border-slate-200">
                <Ionicons name="chevron-back" size={22} color="#0f172a" />
              </Pressable>
              <Text className="text-xs font-semibold text-slate-600">Step {step}/3</Text>
              <Pressable onPress={() => router.replace("/")} className="h-10 w-10 items-center justify-center rounded-full bg-white border border-slate-200">
                <Ionicons name="close" size={22} color="#0f172a" />
              </Pressable>
            </View>

            <View className="rounded-[28px] border border-white/80 bg-white px-5 py-8 shadow-xl">
              <Text className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700 text-center">Recovery</Text>
              <Text className="mt-2 text-3xl font-black tracking-tight text-slate-950 text-center">Reset Password</Text>
              
              <View className="mt-7">
                {step === 1 && (
                  <View className="gap-5">
                    <Field
                      iconName="call-outline"
                      keyboardType="phone-pad"
                      placeholder="10-digit mobile number"
                      value={phone}
                      error={errors.phone}
                      editable={!loading}
                      onChangeText={(t) => {
                        setPhone(normalizePhone(t));
                        setTimer(0);
                        setOtpCount({ current: 0, total: 3 });
                        setOtpMessage("");
                      }}
                    />
                    <Pressable onPress={handleSendOtp} disabled={loading} className="rounded-2xl bg-slate-950 py-4 shadow-lg shadow-slate-950/20">
                      {loading ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-bold text-white">Send OTP</Text>}
                    </Pressable>
                  </View>
                )}

                {step === 2 && (
                  <View className="gap-5">
                    <View className="rounded-2xl bg-amber-50 px-4 py-3 border border-amber-100">
                      <Text className="text-sm text-amber-900 text-center">{otpMessage || `OTP sent to +91 ${phone}`}</Text>
                    </View>
                    <OtpInputs value={otp} onChange={setOtp} error={errors.otp} disabled={loading} />
                    <View className="flex-row items-center justify-between px-1">
                      <Text className="text-xs text-slate-500">Didn't receive code?</Text>
                      <Pressable onPress={handleSendOtp} disabled={loading || timer > 0}>
                        <Text className={`text-xs font-bold ${timer > 0 ? "text-slate-400" : "text-cyan-700"}`}>
                          {timer > 0 ? `Resend in ${timer}s` : "Resend OTP"}
                          {otpCount.current > 0 && ` (${otpCount.current}/${otpCount.total})`}
                        </Text>
                      </Pressable>
                    </View>
                    <Pressable onPress={handleVerifyOtp} disabled={loading} className="rounded-2xl bg-slate-950 py-4 shadow-lg">
                      {loading ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-bold text-white">Verify OTP</Text>}
                    </Pressable>
                  </View>
                )}

                {step === 3 && (
                  <View className="gap-5">
                    <View>
                      <Field
                        iconName="lock-closed-outline"
                        secureTextEntry={!showPassword}
                        placeholder="New Password"
                        value={password}
                        error={errors.password}
                        editable={!loading}
                        onChangeText={setPassword}
                      />
                      <Pressable onPress={() => setShowPassword(!showPassword)} className="absolute right-3 top-[18px]">
                        <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={18} color="#94a3b8" />
                      </Pressable>
                    </View>
                    <Field
                      iconName="lock-closed-outline"
                      secureTextEntry={!showPassword}
                      placeholder="Confirm Password"
                      value={confirmPassword}
                      error={errors.confirmPassword}
                      editable={!loading}
                      onChangeText={setConfirmPassword}
                    />
                    <Pressable onPress={handleResetPassword} disabled={loading} className="rounded-2xl bg-slate-950 py-4 shadow-lg">
                      {loading ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-bold text-white">Reset Password</Text>}
                    </Pressable>
                  </View>
                )}
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
