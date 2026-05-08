import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { forgotPassword, verifyRecoveryOtp, resetPassword } from '@/src/api';

type Step = 'identifier' | 'otp' | 'reset' | 'success';

export default function ForgotPasswordScreen() {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>('identifier');
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [tempToken, setTempToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ identifier?: string; otp?: string; password?: string }>({});

  const handleSendOtp = async () => {
    if (!identifier.trim()) {
      setErrors({ identifier: 'Email or phone is required' });
      return;
    }
    try {
      setLoading(true);
      setErrors({});
      await forgotPassword(identifier.trim());
      setStep('otp');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to send recovery code';
      setErrors({ identifier: msg });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    const code = otp.replace(/\D/g, '').slice(0, 6);
    if (code.length !== 6) {
      setErrors({ otp: 'Enter the 6-digit code' });
      return;
    }
    try {
      setLoading(true);
      setErrors({});
      const res = await verifyRecoveryOtp(identifier.trim(), code);
      if (res.token) {
        setTempToken(res.token);
        setStep('reset');
      } else {
        setErrors({ otp: 'Verification failed' });
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Invalid code';
      setErrors({ otp: msg });
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!password || password.length < 6) {
      setErrors({ password: 'Password must be at least 6 characters' });
      return;
    }
    if (!tempToken) {
      Alert.alert('Error', 'Session expired. Please try again.');
      setStep('identifier');
      return;
    }
    try {
      setLoading(true);
      setErrors({});
      await resetPassword(tempToken, password);
      setStep('success');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to reset password';
      setErrors({ password: msg });
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    if (step === 'otp') setStep('identifier');
    else if (step === 'reset') setStep('otp');
    else router.back();
  };

  const PrimaryButton = ({ onPress, label, loading: bLoading }: any) => (
    <Pressable
      onPress={onPress}
      disabled={loading || bLoading}
      style={[styles.primaryBtn, (loading || bLoading) && styles.primaryBtnDisabled]}
    >
      {loading || bLoading ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <Text style={styles.primaryBtnText}>{label}</Text>
      )}
    </Pressable>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboard}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={{ flexGrow: 1, paddingTop: 20, paddingBottom: insets.bottom + 100 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Background Circles */}
          <View style={styles.bgCircle1} />
          <View style={styles.bgCircle2} />

          <View style={styles.header}>
            <Pressable onPress={handleBack} style={styles.backBtn}>
              <Ionicons name="chevron-back" size={28} color="#0f172a" />
            </Pressable>
          </View>

          <View style={styles.contentWrap}>
            <View style={styles.welcomeSection}>
              <Text style={styles.labelCaps}>Account Recovery</Text>
              <Text style={styles.title}>Forgot Password?</Text>
              <Text style={styles.subtitle}>
                {step === 'identifier' && 'No worries! Enter your email or mobile number to receive a recovery code.'}
                {step === 'otp' && `We've sent a 6-digit code to your registered identifier.`}
                {step === 'reset' && 'Almost there! Choose a strong new password for your account.'}
                {step === 'success' && 'Your password has been reset successfully. You can now log in.'}
              </Text>
            </View>

            <View style={styles.card}>
              {step === 'identifier' && (
                <>
                  <View style={styles.fieldWrap}>
                    <Text style={styles.fieldLabel}>Email or Phone</Text>
                    <TextInput
                      style={[styles.textInput, errors.identifier && styles.textInputError]}
                      placeholder="e.g. 99999-99999"
                      placeholderTextColor="#94a3b8"
                      value={identifier}
                      onChangeText={(t) => {
                        setIdentifier(t);
                        setErrors({});
                      }}
                      autoCapitalize="none"
                      editable={!loading}
                      autoFocus
                    />
                    {errors.identifier ? <Text style={styles.errorTextInline}>{errors.identifier}</Text> : null}
                  </View>
                  <PrimaryButton onPress={handleSendOtp} label="Send Recovery Code" />
                </>
              )}

              {step === 'otp' && (
                <>
                  <Text style={styles.cardTitle}>Verify Code</Text>
                  <View style={styles.otpBoxWrap}>
                    <TextInput
                      style={[styles.otpInput, errors.otp && styles.otpInputError]}
                      placeholder="••••••"
                      placeholderTextColor="#cbd5e1"
                      keyboardType="number-pad"
                      maxLength={6}
                      value={otp}
                      onChangeText={(t) => {
                        setOtp(t);
                        setErrors({});
                      }}
                      editable={!loading}
                      autoFocus
                    />
                    {errors.otp ? <Text style={styles.errorTextInline}>{errors.otp}</Text> : null}
                  </View>
                  <PrimaryButton onPress={handleVerifyOtp} label="Verify Code" />
                  <Pressable onPress={handleSendOtp} style={{ marginTop: 16, alignSelf: 'center' }}>
                    <Text style={styles.resendLink}>Resend Code</Text>
                  </Pressable>
                </>
              )}

              {step === 'reset' && (
                <>
                  <Text style={styles.cardTitle}>New Password</Text>
                  <View style={styles.fieldWrap}>
                    <View style={styles.passwordWrap}>
                      <TextInput
                        style={[styles.textInput, { marginBottom: 0 }, errors.password && styles.textInputError]}
                        placeholder="Min 6 characters"
                        placeholderTextColor="#94a3b8"
                        secureTextEntry={!showPassword}
                        value={password}
                        onChangeText={(t) => {
                          setPassword(t);
                          setErrors({});
                        }}
                        editable={!loading}
                        autoFocus
                      />
                      <Pressable onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon}>
                        <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#94a3b8" />
                      </Pressable>
                    </View>
                    {errors.password ? <Text style={styles.errorTextInline}>{errors.password}</Text> : null}
                  </View>
                  <PrimaryButton onPress={handleResetPassword} label="Reset Password" />
                </>
              )}

              {step === 'success' && (
                <>
                  <View style={styles.successIconWrap}>
                    <Ionicons name="checkmark-circle" size={80} color="#059669" />
                  </View>
                  <PrimaryButton onPress={() => router.replace('/login')} label="Back to Login" />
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
  labelCaps: { fontSize: 12, fontWeight: '800', color: '#0e7490', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 8 },
  title: { fontSize: 34, fontWeight: '900', color: '#0f172a', letterSpacing: -0.5 },
  subtitle: { fontSize: 15, color: '#64748b', marginTop: 10, lineHeight: 22 },
  card: { backgroundColor: '#fff', borderRadius: 28, padding: 24, shadowColor: '#0f172a', shadowOffset: { width: 0, height: 16 }, shadowOpacity: 0.08, shadowRadius: 24, elevation: 8 },
  fieldWrap: { marginBottom: 16 },
  fieldLabel: { fontSize: 14, fontWeight: '600', color: '#475569', marginBottom: 8, marginLeft: 4 },
  cardTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a', marginBottom: 16 },
  textInput: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#0f172a', backgroundColor: '#fff', fontWeight: '500', marginBottom: 12 },
  textInputError: { borderColor: '#fca5a5' },
  errorTextInline: { color: '#dc2626', fontSize: 12, marginTop: 4, marginLeft: 4, fontWeight: '500' },
  primaryBtn: { marginTop: 8, paddingVertical: 16, alignItems: 'center', justifyContent: 'center', minHeight: 56, borderRadius: 16, backgroundColor: '#0f172a' },
  primaryBtnDisabled: { opacity: 0.7, backgroundColor: '#475569' },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  otpInput: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 16, paddingVertical: 16, fontSize: 24, textAlign: 'center', letterSpacing: 12, color: '#0f172a', fontWeight: '800', backgroundColor: '#f8fafc' },
  otpInputError: { borderColor: '#fca5a5', backgroundColor: '#fff1f2' },
  resendLink: { fontSize: 14, color: '#0e7490', fontWeight: '700' },
  passwordWrap: { position: 'relative', justifyContent: 'center' },
  eyeIcon: { position: 'absolute', right: 16, height: '100%', justifyContent: 'center' },
  successIconWrap: { alignItems: 'center', marginBottom: 24 },
  otpBoxWrap: { marginBottom: 16 },
});
