import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_NAME } from '@/src/constants/app';
import {
  sendOtp,
  verifyOtp,
  completeRegistration,
  loginWithPassword,
} from '@/src/api';
import { useAuth } from '@/src/context/AuthContext';
import type { User } from '@/src/context/AuthContext';

type Step = 'login' | 'register';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const [step, setStep] = useState<Step>('login');
  const [identifier, setIdentifier] = useState('');
  const [secret, setSecret] = useState('');
  const [isOtpSent, setIsOtpSent] = useState(false);
  
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [tempToken, setTempToken] = useState<string | null>(null);
  const [timer, setTimer] = useState(0);
  const [otpCount, setOtpCount] = useState({ current: 0, total: 5 });
  const [otpMessage, setOtpMessage] = useState('');
  const [resendRemaining, setResendRemaining] = useState(5);
  const [resendResetAtIst, setResendResetAtIst] = useState('');
  const [errors, setErrors] = useState<{
    identifier?: string;
    secret?: string;
    name?: string;
    email?: string;
    password?: string;
  }>({});

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timer]);

  const normalizePhone = (val: string) => val.replace(/\D/g, '').slice(0, 10);
  const isPhone = (val: string) => /^\d{10}$/.test(val.trim());
  const isEmail = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim().toLowerCase());

  const handleSendOTP = async () => {
    const phone = normalizePhone(identifier);
    if (phone.length < 10) {
      setErrors({ identifier: 'Enter a valid 10-digit mobile number' });
      return;
    }
    try {
      setLoading(true);
      setErrors({});
      const res = await sendOtp(phone, { purpose: step === 'register' ? 'signup' : 'login' });
      setIsOtpSent(true);
      setSecret('');
      setTimer(30);
      if (res?.resendCount !== undefined) {
        setOtpCount({ current: res.resendCount + 1, total: 5 });
      }
      setResendRemaining(res?.resendRemaining ?? 5);
      setResendResetAtIst(res?.nextResetAtIst || '');
      setOtpMessage(res?.message || 'OTP sent successfully');
      setTempToken(null);
    } catch (err: any) {
      const data = err?.response?.data;
      const msg = data?.message || 'Failed to send OTP';
      
      // Specifically handle the "Not Registered" case to make it very clear
      if (err?.response?.status === 404 || data?.code === 'NOT_REGISTERED') {
        setErrors({ identifier: 'Number not registered. Please create an account.' });
      } else {
        setErrors({ identifier: msg });
      }
      
      if (data?.resendRemaining !== undefined) {
        setResendRemaining(data.resendRemaining);
      }
      if (data?.nextResetAtIst) {
        setResendResetAtIst(data.nextResetAtIst);
      }
      
      if (data?.nextResetAtIst || msg.toLowerCase().includes('limit')) {
        Alert.alert('Limit Reached', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    const id = identifier.trim();
    const sec = secret.trim();

    if (!id || !sec) {
      setErrors({
        identifier: !id ? 'Email or Phone is required' : undefined,
        secret: !sec ? (isOtpSent ? 'OTP is required' : 'Password is required') : undefined,
      });
      return;
    }

    try {
      setLoading(true);
      setErrors({});

      if (isOtpSent && /^\d{6}$/.test(sec) && isPhone(id)) {
        // OTP Login
        const res = await verifyOtp(normalizePhone(id), sec);
        if (res.needsRegistration) {
          setTempToken(res.tempToken);
          setStep('register');
        } else if (res.user && res.token) {
          await login(res.token, res.user as User);
          const u = res.user as User;
          if (u.role === 'agent' && u.kyc !== 'APPROVED') router.replace('/kyc');
          else router.replace('/(tabs)');
        } else {
          setErrors({ secret: 'Invalid response from server' });
        }
      } else {
        // Password Login
        const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id);
        const emailInput = isEmail ? id.toLowerCase() : undefined;
        const phoneInput = !isEmail ? normalizePhone(id) : undefined;

        const res = await loginWithPassword(emailInput, sec, phoneInput);
        if (res.user && res.token) {
          await login(res.token, res.user as User);
          const u = res.user as User;
          if (u.role === 'agent' && u.kyc !== 'APPROVED') router.replace('/kyc');
          else router.replace('/(tabs)');
        } else {
          setErrors({ secret: 'Login failed' });
        }
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Login failed. Please check your credentials.';
      setErrors({ secret: msg });
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteRegistration = async () => {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPassword = password.trim();
    
    setErrors({});
    if (!trimmedName || !trimmedEmail || !trimmedPassword) {
      setErrors({
        name: !trimmedName ? 'Name is required' : undefined,
        email: !trimmedEmail ? 'Email is required' : undefined,
        password: !trimmedPassword ? 'Password is required' : undefined,
      });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrors({ email: 'Enter a valid email address' });
      return;
    }
    if (trimmedPassword.length < 6) {
      setErrors({ password: 'Password must be at least 6 characters' });
      return;
    }
    if (!tempToken) {
      Alert.alert('Error', 'Session expired. Please start again.');
      return;
    }
    try {
      setLoading(true);
      const res = await completeRegistration(tempToken, {
        name: trimmedName,
        email: trimmedEmail,
        password: trimmedPassword,
        referralCode: referralCode.trim() || undefined,
      });
      if (res.user && res.token) {
        await login(res.token, res.user as User);
        const u = res.user as User;
        if (u.kyc !== 'APPROVED') router.replace('/kyc');
        else router.replace('/(tabs)');
      } else {
        setErrors({ password: 'Registration failed' });
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Registration failed. Please try again.';
      setErrors({ password: msg });
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    if (isOtpSent) {
      setIsOtpSent(false);
      setSecret('');
      setTimer(0);
      setOtpCount({ current: 0, total: 5 });
      setOtpMessage('');
    } else if (step === 'register') {
      setStep('login');
      setTempToken(null);
    } else {
      router.back();
    }
  };

  const PrimaryButton = ({
    onPress,
    disabled,
    label,
    loading: btnLoading,
  }: { onPress: () => void; disabled?: boolean; label: string; loading?: boolean }) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.primaryBtn, (disabled || btnLoading) && styles.primaryBtnDisabled]}
    >
      {btnLoading ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <Text style={styles.primaryBtnText}>{label}</Text>
      )}
    </Pressable>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboard}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={{ flexGrow: 1, paddingTop: 20, paddingBottom: insets.bottom + 100 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Background Decorative Elements */}
          <View style={styles.bgCircle1} />
          <View style={styles.bgCircle2} />
          <View style={styles.bgCircle3} />

          <View style={styles.header}>
            <Pressable onPress={handleBack} style={styles.backBtn}>
              <Ionicons name="chevron-back" size={28} color="#0f172a" />
            </Pressable>
          </View>

          <View style={styles.contentWrap}>
            <View style={styles.welcomeSection}>
              <Text style={styles.labelCaps}>{step === 'register' ? 'Signup' : 'Login'}</Text>
              <Text style={styles.title}>{step === 'register' ? 'Create Account' : 'Welcome Back'}</Text>
              <Text style={styles.subtitle}>
                {step === 'register' 
                  ? 'Join our MR network and start earning rewards for every successful referral.' 
                  : isOtpSent ? 'Verify the 6-digit code sent to your phone number.' : 'Enter your email or mobile number to continue.'}
              </Text>
            </View>

          <View style={styles.card}>
            {step === 'login' && (
              <>
                <View style={styles.fieldWrap}>
                  <View style={[styles.inputRow, errors.identifier && styles.inputError]}>
                    <TextInput
                      style={styles.mobileInput}
                      placeholder="Email or Phone Number"
                      placeholderTextColor="#94a3b8"
                      value={identifier}
                      onChangeText={(t) => {
                        // Allow numbers, letters, @ and . for email/phone
                        const clean = t.replace(/[^a-zA-Z0-9@.]/g, '');
                        setIdentifier(clean);
                        if (!isPhone(clean)) {
                          setIsOtpSent(false);
                          setTimer(0);
                        }
                        setErrors((prev) => ({ ...prev, identifier: undefined }));
                      }}
                      editable={!loading}
                      autoCapitalize="none"
                      keyboardType="email-address"
                    />
                    {isPhone(identifier) && (
                      <Pressable
                        onPress={handleSendOTP}
                        disabled={loading || timer > 0}
                        style={[styles.inlineOtpBtn, (loading || timer > 0) && { opacity: 0.5 }]}
                      >
                        <Text style={styles.inlineOtpBtnText}>
                          {timer > 0 ? `Resend in ${timer}s` : (isOtpSent ? 'Resend' : 'Get OTP')}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                  {errors.identifier ? <Text style={styles.errorTextInline}>{errors.identifier}</Text> : null}
                </View>

                <View style={styles.fieldWrap}>
                  {isPhone(identifier) && (
                    <View style={styles.rowBetween}>
                      <View />
                      {!isOtpSent && (
                        <Pressable onPress={handleSendOTP} style={{ marginBottom: 4 }}>
                          <Text style={styles.useOtpLink}>Use OTP instead?</Text>
                        </Pressable>
                      )}
                      {isOtpSent && (
                        <Pressable onPress={() => setIsOtpSent(false)} style={{ marginBottom: 4 }}>
                          <Text style={styles.useOtpLink}>Use Password instead?</Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                  <View style={styles.passwordWrap}>
                    <TextInput
                      style={[styles.textInput, { marginBottom: 0 }, errors.secret && styles.inputError]}
                      placeholder="Enter Password or OTP"
                      placeholderTextColor="#94a3b8"
                      secureTextEntry={!showPassword && !isOtpSent}
                      keyboardType={isOtpSent ? "number-pad" : "default"}
                      value={secret}
                      onChangeText={(t) => {
                        setSecret(t);
                        setErrors((prev) => ({ ...prev, secret: undefined }));
                      }}
                      editable={!loading}
                    />
                    {!isOtpSent && (
                      <Pressable
                        onPress={() => setShowPassword(!showPassword)}
                        style={styles.eyeIcon}
                      >
                        <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#94a3b8" />
                      </Pressable>
                    )}
                  </View>
                  {errors.secret ? <Text style={styles.errorTextInline}>{errors.secret}</Text> : null}
                </View>

                {isOtpSent && otpMessage ? (
                  <View style={styles.otpInfoBox}>
                    <Ionicons name="information-circle" size={16} color="#0f766e" />
                    <Text style={styles.otpInfoText}>{otpMessage}</Text>
                  </View>
                ) : null}

                {isOtpSent && (
                  <View style={styles.resendWrap}>
                    <Text style={styles.resendLabel}>Didnt receive code? </Text>
                    <Pressable onPress={handleSendOTP} disabled={loading || timer > 0}>
                      <Text style={styles.resendLink}>
                        {timer > 0 ? `Resend in ${timer}s` : (resendRemaining <= 0 ? 'Limit reached' : 'Resend now')}
                      </Text>
                    </Pressable>
                  </View>
                )}
                
                <View style={[styles.rowBetween, { marginTop: 12 }]}>
                  <Pressable onPress={() => router.push('/forgot-password')}>
                    <Text style={styles.forgotLink}>Forgot password?</Text>
                  </Pressable>
                  <Pressable onPress={() => {
                    setStep('register');
                    setIsOtpSent(false);
                    setSecret('');
                    setErrors({});
                  }}>
                    <Text style={styles.signupLink}>Create account</Text>
                  </Pressable>
                </View>

                <PrimaryButton
                  onPress={handleLogin}
                  disabled={loading}
                  label={isOtpSent ? "Verify & Login" : "Login"}
                  loading={loading}
                />
              </>
            )}

            {step === 'register' && !tempToken && (
              <>
                <View style={styles.fieldWrap}>
                  <View style={[styles.inputRow, errors.identifier && styles.inputError]}>
                    <TextInput
                      style={styles.mobileInput}
                      placeholder="Enter Mobile Number"
                      placeholderTextColor="#94a3b8"
                      keyboardType="phone-pad"
                      maxLength={10}
                      value={identifier}
                      onChangeText={(t) => {
                        setIdentifier(t);
                        setErrors((prev) => ({ ...prev, identifier: undefined }));
                      }}
                      editable={!loading}
                    />
                    <Pressable
                      onPress={handleSendOTP}
                      disabled={loading || timer > 0}
                      style={[styles.inlineOtpBtn, (loading || timer > 0) && { opacity: 0.5 }]}
                    >
                      <Text style={styles.inlineOtpBtnText}>
                        {timer > 0 ? `Resend in ${timer}s` : (isOtpSent ? 'Resend' : 'Get OTP')}
                      </Text>
                    </Pressable>
                  </View>
                  {errors.identifier ? <Text style={styles.errorTextInline}>{errors.identifier}</Text> : null}
                </View>

                {isOtpSent && (
                  <View style={styles.fieldWrap}>
                    <View style={styles.passwordWrap}>
                      <TextInput
                        style={[styles.textInput, { marginBottom: 0 }, errors.secret && styles.inputError]}
                        placeholder="Enter 6-digit OTP"
                        placeholderTextColor="#94a3b8"
                        keyboardType="number-pad"
                        maxLength={6}
                        value={secret}
                        onChangeText={(t) => {
                          setSecret(t);
                          setErrors((prev) => ({ ...prev, secret: undefined }));
                        }}
                        editable={!loading}
                      />
                    </View>
                    {errors.secret ? <Text style={styles.errorTextInline}>{errors.secret}</Text> : null}
                  </View>
                )}

                {isOtpSent && otpMessage ? (
                  <View style={styles.otpInfoBox}>
                    <Ionicons name="information-circle" size={16} color="#0f766e" />
                    <Text style={styles.otpInfoText}>{otpMessage}</Text>
                  </View>
                ) : null}

                <Pressable onPress={() => {
                  setStep('login');
                  setIsOtpSent(false);
                  setSecret('');
                  setErrors({});
                }} style={{ marginTop: 8, alignSelf: 'center' }}>
                  <Text style={styles.forgotLink}>Back to Login</Text>
                </Pressable>

                <PrimaryButton
                  onPress={handleVerifyOTP}
                  disabled={loading || !isOtpSent}
                  label="Verify OTP"
                  loading={loading}
                />
              </>
            )}

            {step === 'register' && tempToken && (
              <>
                <Text style={styles.cardTitle}>Personal Details</Text>
                
                <View style={styles.fieldWrap}>
                  <Text style={styles.fieldLabel}>Full Name</Text>
                  <TextInput
                    style={[styles.textInput, errors.name && styles.textInputError]}
                    placeholder="Enter your name"
                    placeholderTextColor="#94a3b8"
                    value={name}
                    onChangeText={(t) => {
                      setName(t);
                      setErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                    editable={!loading}
                  />
                  {errors.name ? <Text style={styles.errorTextInline}>{errors.name}</Text> : null}
                </View>

                <View style={styles.fieldWrap}>
                  <Text style={styles.fieldLabel}>Email Address</Text>
                  <TextInput
                    style={[styles.textInput, errors.email && styles.textInputError]}
                    placeholder="name@example.com"
                    placeholderTextColor="#94a3b8"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={email}
                    onChangeText={(t) => {
                      setEmail(t);
                      setErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    editable={!loading}
                  />
                  {errors.email ? <Text style={styles.errorTextInline}>{errors.email}</Text> : null}
                </View>

                <View style={styles.fieldWrap}>
                  <Text style={styles.fieldLabel}>Create Password</Text>
                  <View style={styles.passwordWrap}>
                    <TextInput
                      style={[styles.textInput, { marginBottom: 0 }, errors.password && styles.textInputError]}
                      placeholder="Min 6 characters"
                      placeholderTextColor="#94a3b8"
                      secureTextEntry={!showPassword}
                      value={password}
                      onChangeText={(t) => {
                        setPassword(t);
                        setErrors((prev) => ({ ...prev, password: undefined }));
                      }}
                      editable={!loading}
                    />
                    <Pressable
                      onPress={() => setShowPassword(!showPassword)}
                      style={styles.eyeIcon}
                    >
                      <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#94a3b8" />
                    </Pressable>
                  </View>
                  {errors.password ? <Text style={styles.errorTextInline}>{errors.password}</Text> : null}
                </View>

                <View style={styles.fieldWrap}>
                  <Text style={styles.fieldLabel}>Referral Code (Optional)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Enter code"
                    placeholderTextColor="#94a3b8"
                    autoCapitalize="characters"
                    value={referralCode}
                    onChangeText={setReferralCode}
                    editable={!loading}
                  />
                </View>

                <PrimaryButton
                  onPress={handleCompleteRegistration}
                  disabled={loading}
                  label="Create Account"
                  loading={loading}
                />
              </>
            )}
          </View>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  keyboard: { flex: 1 },
  scroll: { flex: 1 },
  bgCircle1: {
    position: 'absolute',
    top: -40,
    right: -60,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: '#bae6fd',
    opacity: 0.3,
  },
  bgCircle2: {
    position: 'absolute',
    bottom: 40,
    left: -80,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: '#d1fae5',
    opacity: 0.4,
  },
  bgCircle3: {
    position: 'absolute',
    bottom: 120,
    right: 40,
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#fef3c7',
    opacity: 0.5,
  },
  header: { paddingHorizontal: 16, paddingVertical: 12, zIndex: 10 },
  backBtn: { 
    width: 44, 
    height: 44, 
    borderRadius: 22, 
    backgroundColor: '#fff', 
    alignItems: 'center', 
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  contentWrap: { paddingHorizontal: 24 },
  welcomeSection: { marginBottom: 32 },
  labelCaps: { 
    fontSize: 12, 
    fontWeight: '800', 
    color: '#0e7490', 
    textTransform: 'uppercase', 
    letterSpacing: 2,
    marginBottom: 8,
  },
  title: { 
    fontSize: 34, 
    fontWeight: '900', 
    color: '#0f172a', 
    letterSpacing: -0.5,
  },
  subtitle: { 
    fontSize: 15, 
    color: '#64748b', 
    marginTop: 10, 
    lineHeight: 22,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 28,
    padding: 24,
    borderWidth: 1,
    borderColor: '#fff', // Subtle border
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 8,
  },
  fieldWrap: { marginBottom: 16 },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 8,
    marginLeft: 4,
  },
  cardTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a', marginBottom: 12 },
  otpSubtitle: { fontSize: 14, color: '#64748b', marginBottom: 16 },
  inputRow: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    borderWidth: 1, 
    borderColor: '#e2e8f0', 
    borderRadius: 16, 
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  countryCode: { 
    paddingHorizontal: 16, 
    paddingVertical: 14, 
    backgroundColor: '#f8fafc', 
    borderRightWidth: 1, 
    borderRightColor: '#e2e8f0',
  },
  countryCodeText: { fontSize: 16, fontWeight: '700', color: '#1e293b' },
  mobileInput: { 
    flex: 1, 
    paddingHorizontal: 16, 
    paddingVertical: 14, 
    fontSize: 16, 
    color: '#0f172a',
    fontWeight: '500',
  },
  otpNote: { fontSize: 13, color: '#94a3b8', marginBottom: 24, lineHeight: 18, textAlign: 'center' },
  primaryBtn: {
    marginTop: 8,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: '#0f172a', // Slate-950 look
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryBtnDisabled: { opacity: 0.7, backgroundColor: '#475569' },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  phoneBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    alignSelf: 'center',
    marginBottom: 20,
  },
  phoneDisplay: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  otpBoxWrap: { marginBottom: 16 },
  otpInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 16,
    fontSize: 24,
    textAlign: 'center',
    letterSpacing: 12,
    color: '#0f172a',
    fontWeight: '800',
    backgroundColor: '#f8fafc',
  },
  otpInputError: { borderColor: '#fca5a5', backgroundColor: '#fff1f2' },
  resendWrap: { 
    flexDirection: 'row', 
    flexWrap: 'wrap', 
    justifyContent: 'center', 
    marginTop: 20, 
    alignItems: 'center',
  },
  resendLabel: { fontSize: 14, color: '#64748b' },
  resendLink: { fontSize: 14, color: '#0e7490', fontWeight: '700' },
  limitResetText: {
    color: '#dc2626',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
    fontWeight: '600',
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#0f172a',
    backgroundColor: '#fff',
    fontWeight: '500',
    marginBottom: 12,
  },
  textInputError: { borderColor: '#fca5a5' },
  errorTextInline: {
    color: '#dc2626',
    fontSize: 12,
    marginTop: 4,
    marginLeft: 4,
    fontWeight: '500',
  },
  passwordWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  eyeIcon: {
    position: 'absolute',
    right: 16,
    height: '100%',
    justifyContent: 'center',
  },
  otpInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
    padding: 12,
    backgroundColor: '#ecfeff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#cffafe',
  },
  otpInfoText: { fontSize: 12, color: '#0891b2', fontWeight: '500' },
  inlineOtpBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#ecfeff',
    borderRadius: 12,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#cffafe',
  },
  inlineOtpBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0891b2',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  forgotLink: {
    fontSize: 14,
    fontWeight: '600',
    color: '#b45309',
  },
  signupLink: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0e7490',
  },
  useOtpLink: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0e7490',
    textDecorationLine: 'underline',
  },
  inputError: {
    borderColor: '#fca5a5',
  },
});
