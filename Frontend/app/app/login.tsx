import { Ionicons } from "@expo/vector-icons";
import { Link, router } from "expo-router";
import { useEffect, useState } from "react";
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
import { loginWithPassword, sendOtp, verifyOtp } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";
import type { User } from "@/src/context/AuthContext";

function Field({
  iconName,
  error,
  className = "",
  ...props
}: {
  iconName: React.ComponentProps<typeof Ionicons>["name"];
  error?: string;
  className?: string;
} & React.ComponentProps<typeof TextInput>) {
  return (
    <View>
      <View className="relative">
        <View className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 z-10">
          <Ionicons name={iconName} size={18} color="#94a3b8" />
        </View>
        <TextInput
          {...props}
          placeholderTextColor="#94a3b8"
          className={`w-full rounded-2xl border bg-white px-11 py-3.5 text-sm text-slate-900 outline-none transition ${
            error ? "border-rose-400" : "border-slate-200"
          } ${className}`}
        />
      </View>
      {error ? <Text className="mt-2 text-sm text-rose-600">{error}</Text> : null}
    </View>
  );
}

export default function Login() {
  const insets = useSafeAreaInsets();
  const { token, login } = useAuth();

  const [form, setForm] = useState({ identifier: "", secret: "" });
  const [errors, setErrors] = useState<{ identifier?: string; secret?: string }>({});
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [timer, setTimer] = useState(0);
  const [otpCount, setOtpCount] = useState({ current: 0, total: 3 });
  const [otpMessage, setOtpMessage] = useState("");

  useEffect(() => {
    if (token) {
      router.replace("/");
    }
  }, [token]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timer]);

  const normalizeEmail = (value: string) => value.trim().toLowerCase();
  const normalizePhone = (value: string) => value.replace(/\D/g, "").slice(0, 10);
  const isPhone = (val: string) => /^\d{10}$/.test(normalizePhone(val));

  const handleSendOtp = async () => {
    const phone = normalizePhone(form.identifier);
    if (phone.length !== 10) {
      setErrors({ identifier: "Enter a valid 10-digit mobile number" });
      return;
    }

    try {
      setLoading(true);
      setErrors({});
      const data = await sendOtp(phone, "login");
      setIsOtpSent(true);
      setTimer(30); // 30 seconds cooldown
      if (data?.resendCount !== undefined) {
        setOtpCount({ current: data.resendCount + 1, total: 3 });
      }
      setOtpMessage(data?.message || "OTP sent successfully.");
      Alert.alert("Success", data?.message || "OTP sent successfully.");
    } catch (error: any) {
      const msg = error?.response?.data?.message || error?.message || "Failed to send OTP";
      setErrors({ identifier: msg });
      // If user doesn't exist (404), the inline error is enough, don't show intrusive Alert
      if (error?.response?.status !== 404) {
        Alert.alert("Error", msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    const identifier = form.identifier.trim();
    const secret = form.secret.trim();
    const nextErrors: { identifier?: string; secret?: string } = {};

    if (!identifier) nextErrors.identifier = "Email or Phone is required";
    if (!secret) nextErrors.secret = isOtpSent ? "OTP is required" : "Password is required";

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    try {
      setLoading(true);
      setErrors({});

      if (isOtpSent && /^\d{6}$/.test(secret) && isPhone(identifier)) {
        // OTP Login
        const data = await verifyOtp(normalizePhone(identifier), secret);
        if (data?.token && data?.user) {
          await login(data.token, data.user as User);
          router.replace((data.user as User)?.kyc !== "APPROVED" ? "/kyc" : "/(tabs)");
          return;
        }
        throw new Error(data?.message || "OTP verification failed");
      } else {
        // Password Login
        const isEmailInput = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
        const email = isEmailInput ? normalizeEmail(identifier) : undefined;
        const phone = !isEmailInput ? normalizePhone(identifier) : undefined;

        const data = await loginWithPassword(email || "", secret, phone);

        if (data?.token && data?.user) {
          await login(data.token, data.user as User);
          router.replace((data.user as User)?.kyc !== "APPROVED" ? "/kyc" : "/(tabs)");
          return;
        }
        throw new Error(data?.message || "Login failed");
      }
    } catch (error: any) {
      const message = error?.response?.data?.message || error?.message || "Invalid credentials";
      setErrors({ secret: message });
      Alert.alert("Error", message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = () => {
    router.push("/forgot-password" as any);
  };

  const handleClose = () => {
    router.replace("/");
  };

  return (
    <View className="flex-1 bg-[#f8fafc]" style={{ paddingTop: insets.top }}>
      <View className="absolute -right-16 top-8 h-56 w-56 rounded-full bg-cyan-200 opacity-40" />
      <View className="absolute -left-20 bottom-16 h-64 w-64 rounded-full bg-emerald-100 opacity-60" />
      <View className="absolute right-10 bottom-32 h-20 w-20 rounded-full bg-amber-100 opacity-70" />

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} className="flex-1">
        <ScrollView
          className="flex-1 px-4"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            paddingTop: 20,
            paddingBottom: insets.bottom + 32,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="mx-auto w-full max-w-[460px]">
            <View className="mb-4 flex-row justify-end">
              <Pressable onPress={handleClose} className="h-10 w-10 items-center justify-center rounded-full bg-white border border-slate-200">
                <Ionicons name="close" size={22} color="#0f172a" />
              </Pressable>
            </View>

            <View
              className="rounded-[28px] border border-white/80 bg-white px-6 py-8"
              style={{
                shadowColor: "#0f172a",
                shadowOpacity: 0.08,
                shadowRadius: 24,
                shadowOffset: { width: 0, height: 16 },
                elevation: 6,
              }}
            >
              <Text className="text-xs font-bold uppercase tracking-[0.28em] text-cyan-700">Login</Text>
              <Text className="mt-2 text-4xl font-black tracking-tight text-slate-950">Welcome back</Text>
              <Text className="mt-3 text-sm leading-6 text-slate-600">
                Login with your email and password. If you forget either, use recovery to reset on a separate page.
              </Text>

              <View className="mt-7 gap-4">
                <View className="relative">
                  <Field
                    iconName="mail-outline"
                    keyboardType="default"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="username"
                    placeholder="Email or Phone Number"
                    value={form.identifier}
                    error={errors.identifier}
                    editable={!loading}
                    onChangeText={(value) => {
                      setForm((prev) => ({ ...prev, identifier: value }));
                      setIsOtpSent(false); // Reset OTP state if identifier changes
                      setTimer(0); // Reset timer for new number
                      setOtpCount({ current: 0, total: 3 });
                      setOtpMessage("");
                    }}
                  />
                  {isPhone(form.identifier) && (
                    <Pressable
                      onPress={handleSendOtp}
                      disabled={loading || timer > 0}
                      className="absolute right-3 top-[6px] rounded-xl bg-cyan-50 px-3 py-2 disabled:opacity-50"
                    >
                      <Text className="text-xs font-bold text-cyan-700">
                        {timer > 0 ? `Resend in ${timer}s` : (isOtpSent ? 'Resend OTP' : 'Get OTP')}
                        {otpCount.current > 0 && ` (${otpCount.current}/${otpCount.total})`}
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View>
                  <View className="relative">
                    <View className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 z-10">
                      <Ionicons name="lock-closed-outline" size={18} color="#94a3b8" />
                    </View>

                    <TextInput
                      placeholder={isOtpSent ? "Enter 6-digit OTP" : "Enter Password or OTP"}
                      placeholderTextColor="#94a3b8"
                      autoCapitalize="none"
                      autoCorrect={false}
                      secureTextEntry={!showPassword && !isOtpSent}
                      keyboardType={isOtpSent ? "number-pad" : "default"}
                      value={form.secret}
                      editable={!loading}
                      onChangeText={(value) => setForm((prev) => ({ ...prev, secret: value }))}
                      className={`w-full rounded-2xl border bg-white px-11 py-3.5 pr-12 text-sm text-slate-900 outline-none transition ${
                        errors.secret ? "border-rose-400" : "border-slate-200"
                      }`}
                    />

                    {!isOtpSent && (
                      <Pressable
                        onPress={() => setShowPassword((current) => !current)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-2"
                      >
                        <Ionicons
                          name={showPassword ? "eye-off-outline" : "eye-outline"}
                          size={18}
                          color="#94a3b8"
                        />
                      </Pressable>
                    )}
                  </View>
                  {errors.secret ? <Text className="mt-2 text-sm text-rose-600">{errors.secret}</Text> : null}
                </View>

                {isOtpSent && (
                  <View className="rounded-2xl border border-cyan-100 bg-cyan-50/50 px-4 py-2.5">
                    <Text className="text-xs text-cyan-800">
                      {otpMessage || "OTP has been sent to your phone. Please enter it in the field above."}
                    </Text>
                  </View>
                )}

                <View className="flex-row items-center justify-between gap-4">
                  <Pressable onPress={handleForgot}>
                    <Text className="text-sm font-semibold text-[#d97706]">Forgot email or password?</Text>
                  </Pressable>

                  <Link href="/signup" asChild>
                    <Pressable>
                      <Text className="text-sm font-semibold text-cyan-700">Create account</Text>
                    </Pressable>
                  </Link>
                </View>

                <Pressable
                  onPress={handleLogin}
                  disabled={loading}
                  className="mt-1 flex-row items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3.5"
                  style={{ minHeight: 54 }}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text className="text-base font-semibold text-white">
                      {isOtpSent ? "Verify & Login" : "Login"}
                    </Text>
                  )}
                  {!loading ? <Ionicons name="arrow-forward" size={18} color="#fff" /> : null}
                </Pressable>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}