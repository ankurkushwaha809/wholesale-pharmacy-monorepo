import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as ImageManipulator from 'expo-image-manipulator';
import { router } from "expo-router";
import { useEffect, useState } from "react";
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
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMe, submitKyc } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";
import type { User } from "@/src/context/AuthContext";

const SCREEN_TITLE = "Business Partner KYC";

type PickedFile = { uri: string; name: string; mimeType: string } | null;

export default function KycScreen() {
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, refreshUser, token, logout } = useAuth();
  const [loading, setLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [backendUser, setBackendUser] = useState<User | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [aadharNumber, setAadharNumber] = useState("");
  const [aadharDoc, setAadharDoc] = useState<PickedFile>(null);
  const [aadharBackDoc, setAadharBackDoc] = useState<PickedFile>(null);
  const [panNumber, setPanNumber] = useState("");
  const [panDoc, setPanDoc] = useState<PickedFile>(null);

  const [shopName, setShopName] = useState("");
  const [drugLicenseNumber, setDrugLicenseNumber] = useState("");
  const [drugLicenseDoc, setDrugLicenseDoc] = useState<PickedFile>(null);
  const [gstNumber, setGstNumber] = useState("");
  const [gstDoc, setGstDoc] = useState<PickedFile>(null);
  const [shopImage, setShopImage] = useState<PickedFile>(null);

  const [bankName, setBankName] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [cancelChequeDoc, setCancelChequeDoc] = useState<PickedFile>(null);

  const loadLatestProfile = async () => {
    setProfileLoading(true);
    setStatusMessage(null);
    try {
      const freshUser = (await getMe()) as User;
      setBackendUser(freshUser);
      if (freshUser?.kyc !== user?.kyc) {
        await refreshUser();
      }
    } catch (err: unknown) {
      setBackendUser(user);
      const status = (err as { response?: { status?: number } })?.response?.status;
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      
      if (status === 401) {
        setStatusMessage("Session expired. Please log out and login again to continue.");
        Alert.alert("Session Expired", "Your session has expired. Please login again.", [
          { text: "Logout", onPress: () => void logout() }
        ]);
      } else {
        setStatusMessage(message || "Showing your last saved KYC status while we reconnect to the server.");
      }
    } finally {
      setProfileLoading(false);
    }
  };

  useEffect(() => {
    void loadLatestProfile();
  }, [user]);

  const latestUser = backendUser ?? user;
  const kycStatus = (latestUser?.kyc || "BLANK") as string;
  const rejectionReason = String(
    (latestUser as User & { kycRejectionReason?: string } | null)?.kycRejectionReason || ""
  ).trim();
  const handleGoToSignup = () => {
    router.replace("/login");
  };
  const handleBackToHome = async () => {
    await refreshUser();
    router.replace("/(tabs)");
  };

  if (!isAuthenticated || !user) {
    return (
      <View style={[styles.centerScreen, { paddingTop: insets.top }]}>
        <Text style={styles.msgText}>Please login as MR (Agent) to access KYC</Text>
        <Pressable onPress={() => router.replace("/login")} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>Login</Text>
        </Pressable>
      </View>
    );
  }

  if (profileLoading) {
    return (
      <View style={[styles.centerScreen, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#0d9488" />
        <Text style={styles.msgText}>Checking your latest KYC status...</Text>
      </View>
    );
  }

  const renderKycDetails = () => {
    const val = (key: keyof NonNullable<User["agentProfile"]> | "drugLicenseNumber" | "gstNumber" | "shopName" | "aadharBackDoc" | "drugLicenseDoc" | "gstDoc" | "shopImage") => 
      (latestUser as any)?.[key] || (latestUser?.agentProfile as any)?.[key] || "—";

    const doc = (key: keyof NonNullable<User["agentProfile"]> | "drugLicenseNumber" | "gstNumber" | "shopName" | "aadharBackDoc" | "drugLicenseDoc" | "gstDoc" | "shopImage") => 
      (latestUser as any)?.[key] || (latestUser?.agentProfile as any)?.[key];

    return (
      <>
        <Text style={styles.sectionTitle}>Identity Details</Text>
        <View style={styles.docCardRow}>
          <View style={styles.docItemHalf}>
            <Text style={styles.docLabel}>Aadhar Front</Text>
            {doc("aadharDoc") ? (
              <Image source={{ uri: doc("aadharDoc") }} style={styles.docPreviewHalf} resizeMode="cover" />
            ) : (
              <View style={styles.noDocHalf}><Text style={styles.noDocText}>No Photo</Text></View>
            )}
          </View>
          <View style={styles.docItemHalf}>
            <Text style={styles.docLabel}>Aadhar Back</Text>
            {doc("aadharBackDoc") ? (
              <Image source={{ uri: doc("aadharBackDoc") }} style={styles.docPreviewHalf} resizeMode="cover" />
            ) : (
              <View style={styles.noDocHalf}><Text style={styles.noDocText}>No Photo</Text></View>
            )}
          </View>
        </View>

        <View style={styles.docCard}>
          <View style={styles.docInfo}>
            <Text style={styles.docLabel}>Aadhar Number</Text>
            <Text style={styles.docValue}>{val("aadharNumber")}</Text>
          </View>
        </View>

        <View style={styles.docCard}>
          <View style={styles.docInfo}>
            <Text style={styles.docLabel}>PAN Details</Text>
            <Text style={styles.docValue}>{val("panNumber")}</Text>
          </View>
          {doc("panDoc") ? (
            <Image source={{ uri: doc("panDoc") }} style={styles.docPreview} resizeMode="cover" />
          ) : (
            <View style={styles.noDoc}><Text style={styles.noDocText}>No PAN</Text></View>
          )}
        </View>

        <Text style={styles.sectionTitle}>Business Details</Text>
        <View style={styles.bankCard}>
          <Text style={styles.docLabel}>Drug License</Text>
          <Text style={styles.docValue}>{val("drugLicenseNumber")}</Text>
          {doc("drugLicenseDoc") ? (
            <Image source={{ uri: doc("drugLicenseDoc") }} style={styles.docPreviewFull} resizeMode="cover" />
          ) : (
            <View style={styles.noDocFull}><Text style={styles.noDocText}>No License Photo</Text></View>
          )}

          <Text style={[styles.docLabel, { marginTop: 12 }]}>GST Details</Text>
          <Text style={styles.docValue}>{val("gstNumber")}</Text>
          {doc("gstDoc") ? (
            <Image source={{ uri: doc("gstDoc") }} style={styles.docPreviewFull} resizeMode="cover" />
          ) : (
            <View style={styles.noDocFull}><Text style={styles.noDocText}>No GST Photo</Text></View>
          )}

          <Text style={[styles.docLabel, { marginTop: 12 }]}>Shop Photo</Text>
          {doc("shopImage") ? (
            <Image source={{ uri: doc("shopImage") }} style={styles.docPreviewFull} resizeMode="cover" />
          ) : (
            <View style={styles.noDocFull}><Text style={styles.noDocText}>No Shop Photo</Text></View>
          )}
        </View>

        <Text style={styles.sectionTitle}>Bank Details</Text>
        <View style={styles.bankCard}>
          <View style={styles.bankRow}>
            <View style={styles.bankItem}>
              <Text style={styles.docLabel}>Bank Name</Text>
              <Text style={styles.docValue}>{val("bankName")}</Text>
            </View>
            <View style={styles.bankItem}>
              <Text style={styles.docLabel}>IFSC Code</Text>
              <Text style={styles.docValue}>{val("ifscCode")}</Text>
            </View>
          </View>
          <View style={styles.bankItem}>
            <Text style={styles.docLabel}>Account Number</Text>
            <Text style={styles.docValue}>{val("accountNumber")}</Text>
          </View>
          <View style={styles.bankItem}>
            <Text style={styles.docLabel}>Holder Name</Text>
            <Text style={styles.docValue}>{val("accountHolderName")}</Text>
          </View>

          <Text style={[styles.docLabel, { marginTop: 12, marginBottom: 8 }]}>Cancel Cheque / Passbook</Text>
          {doc("cancelChequeDoc") ? (
            <Image source={{ uri: doc("cancelChequeDoc") }} style={styles.docPreviewFull} resizeMode="cover" />
          ) : (
            <View style={styles.noDoc}><Text style={styles.noDocText}>No bank document photo</Text></View>
          )}
        </View>
      </>
    );
  };

  if (kycStatus === "APPROVED") {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Pressable onPress={() => void handleBackToHome()} hitSlop={12} style={styles.headerBack}>
            <Ionicons name="chevron-back" size={28} color="#111" />
          </Pressable>
          <Text style={styles.headerTitle}>KYC Verified</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView 
          style={styles.scroll} 
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24 }}
        >
          <View style={styles.approvedBanner}>
            <View style={styles.approvedIcon}>
              <Ionicons name="shield-checkmark" size={32} color="#059669" />
            </View>
            <View>
              <Text style={styles.approvedTitle}>KYC Approved</Text>
              <Text style={styles.approvedSubtitle}>Your verification is complete.</Text>
            </View>
          </View>

          {renderKycDetails()}
        </ScrollView>
      </View>
    );
  }

  if (kycStatus === "PENDING") {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Pressable onPress={() => void handleBackToHome()} hitSlop={12} style={styles.headerBack}>
            <Ionicons name="chevron-back" size={28} color="#111" />
          </Pressable>
          <Text style={styles.headerTitle}>{SCREEN_TITLE}</Text>
          <Pressable onPress={() => void logout()} style={styles.headerLogout}>
            <Ionicons name="log-out-outline" size={24} color="#ef4444" />
          </Pressable>
        </View>

        <ScrollView 
          style={styles.scroll} 
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24 }}
        >
          <View style={styles.pendingBanner}>
            <View style={styles.pendingIconSm}>
              <Ionicons name="time-outline" size={32} color="#b45309" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.pendingTitle}>KYC Pending</Text>
              <Text style={styles.pendingSubtitle}>
                Your documents are under review by our team.
              </Text>
            </View>
          </View>

          {statusMessage ? <Text style={styles.noticeText}>{statusMessage}</Text> : null}

          <View style={styles.pendingActionsRow}>
            <Pressable onPress={() => void loadLatestProfile()} style={styles.secondaryBtnSmall}>
              <Text style={styles.secondaryBtnTextSmall}>Refresh Status</Text>
            </Pressable>
          </View>

          {renderKycDetails()}
        </ScrollView>
      </View>
    );
  }

  const pickDocument = async (type: "aadharFront" | "aadharBack" | "pan" | "drugLicense" | "gst" | "shopImage" | "cancelCheque"): Promise<void> => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["image/*", "application/pdf"],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      
      const file = result.assets[0];
      
      let finalUri = file.uri;
      let finalName = file.name || `doc-${type}.pdf`;
      let finalMimeType = file.mimeType || "application/pdf";

      // Compress if it's an image
      if (finalMimeType.startsWith('image/')) {
        try {
          const manipResult = await ImageManipulator.manipulateAsync(
            file.uri,
            [{ resize: { width: 1200 } }], // Max width 1200px
            { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }
          );
          finalUri = manipResult.uri;
          finalName = finalName.split('.')[0] + '.jpg';
          finalMimeType = 'image/jpeg';
        } catch (manipError) {
          console.warn("Image manipulation failed, using original:", manipError);
        }
      }

      const picked: PickedFile = {
        uri: finalUri,
        name: finalName,
        mimeType: finalMimeType,
      };
      if (type === "aadharFront") setAadharDoc(picked);
      else if (type === "aadharBack") setAadharBackDoc(picked);
      else if (type === "pan") setPanDoc(picked);
      else if (type === "drugLicense") setDrugLicenseDoc(picked);
      else if (type === "gst") setGstDoc(picked);
      else if (type === "shopImage") setShopImage(picked);
      else setCancelChequeDoc(picked);
    } catch {
      Alert.alert("Error", "Could not pick document");
    }
  };

  const handleSubmit = async () => {
    if (!token) {
      Alert.alert("Session expired", "Please log out and login again.", [
        { text: "Logout", onPress: () => void logout() }
      ]);
      return;
    }

    try {
      setLoading(true);
      const formData = new FormData();
      const append = (key: string, value: string) => {
        if (value.length > 0) formData.append(key, value);
      };

      append("aadharNumber", aadharNumber.trim());
      append("panNumber", panNumber.trim());
      append("bankName", bankName.trim());
      append("accountHolderName", accountHolderName.trim());
      append("accountNumber", accountNumber.trim());
      append("ifscCode", ifscCode.trim());
      append("drugLicenseNumber", drugLicenseNumber.trim());
      append("gstNumber", gstNumber.trim());
      append("shopName", shopName.trim());

      const filePart = (file: PickedFile) => {
        if (!file) return null;
        const uri = Platform.OS === "ios" ? file.uri.replace(/^file:\/\//, "") : file.uri;
        return { uri, name: file.name, type: file.mimeType } as unknown as Blob;
      };

      if (aadharDoc) {
        const part = filePart(aadharDoc);
        if (part) formData.append("aadharDoc", part);
      }
      if (aadharBackDoc) {
        const part = filePart(aadharBackDoc);
        if (part) formData.append("aadharBackDoc", part);
      }
      if (panDoc) {
        const part = filePart(panDoc);
        if (part) formData.append("panDoc", part);
      }
      if (drugLicenseDoc) {
        const part = filePart(drugLicenseDoc);
        if (part) formData.append("drugLicenseDoc", part);
      }
      if (gstDoc) {
        const part = filePart(gstDoc);
        if (part) formData.append("gstDoc", part);
      }
      if (shopImage) {
        const part = filePart(shopImage);
        if (part) formData.append("shopImage", part);
      }
      if (cancelChequeDoc) {
        const part = filePart(cancelChequeDoc);
        if (part) formData.append("cancelChequeDoc", part);
      }

      await submitKyc(formData, token);
      await refreshUser();
      await loadLatestProfile();
      Alert.alert("Success", "KYC submitted successfully. Status: Pending.");
    } catch (err: unknown) {
      const ax = err as {
        response?: { status?: number; data?: { message?: string } };
        message?: string;
        code?: string;
      };
      if (ax?.response?.status === 401) {
        Alert.alert("Session Expired", "Your session has expired. Please login again.", [
          { text: "Logout", onPress: () => void logout() }
        ]);
        return;
      }

      const isNetworkError =
        !ax?.response &&
        (ax?.message === "Network Error" || ax?.code === "ECONNABORTED" || ax?.code === "ERR_NETWORK");
      const msg =
        ax?.response?.data?.message ||
        (ax?.response?.status === 413 ? "Files too large (max 5MB each)" : null) ||
        (ax?.response?.status ? `Request failed (${ax.response.status})` : null) ||
        (isNetworkError
          ? "Cannot reach server. Check Wi‑Fi, ensure the server is running, and try again."
          : null) ||
        ax?.message ||
        "Failed to submit KYC. Check network and try again.";
      Alert.alert("KYC submit failed", msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => void handleBackToHome()} hitSlop={12} style={styles.headerBack}>
          <Ionicons name="chevron-back" size={28} color="#111" />
        </Pressable>
        <Text style={styles.headerTitle}>{SCREEN_TITLE}</Text>
        <Pressable onPress={() => void logout()} style={styles.headerLogout}>
          <Ionicons name="log-out-outline" size={24} color="#ef4444" />
        </Pressable>
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.keyboard}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24 }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.hint}>Complete your business verification to start using KureMedi.</Text>
          {kycStatus === "APPROVED" ? (
            <View style={styles.stateContainer}>
              <View style={[styles.stateIcon, { backgroundColor: '#dcfce7' }]}>
                <Ionicons name="checkmark-circle" size={60} color="#16a34a" />
              </View>
              <Text style={styles.stateTitle}>Identity Verified</Text>
              <Text style={styles.stateSubtitle}>
                Congratulations! Your KYC documents have been verified. You now have full access to all features.
              </Text>
              <TouchableOpacity style={styles.stateBtn} onPress={() => router.back()}>
                <Text style={styles.stateBtnText}>Go to Dashboard</Text>
              </TouchableOpacity>
            </View>
          ) : kycStatus === "PENDING" ? (
            <View style={styles.stateContainer}>
              <View style={[styles.stateIcon, { backgroundColor: '#e0f2fe' }]}>
                <Ionicons name="time" size={60} color="#0284c7" />
              </View>
              <Text style={styles.stateTitle}>Verification in Progress</Text>
              <Text style={styles.stateSubtitle}>
                We are currently reviewing your documents. This usually takes 24-48 hours. We'll notify you once it's done.
              </Text>
              <TouchableOpacity style={[styles.stateBtn, { backgroundColor: '#f1f5f9' }]} onPress={() => router.back()}>
                <Text style={[styles.stateBtnText, { color: '#475569' }]}>Back to Home</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {kycStatus === "REJECTED" && (
                <View style={styles.rejectedBanner}>
                  <View style={styles.rejectedHeader}>
                    <Ionicons name="alert-circle" size={24} color="#b91c1c" />
                    <Text style={styles.rejectedBannerTitle}>Correction Required</Text>
                  </View>
                  <Text style={styles.rejectedBannerText}>
                    {rejectionReason || "Your previous submission was not approved. Please review the details below, correct any errors, and resubmit."}
                  </Text>
                </View>
              )}

              <Text style={styles.noticeText}>
                <Ionicons name="information-circle" size={16} /> Please provide authentic documents for faster verification. Max file size: 5MB each.
              </Text>

          {/* Section 1: Identity */}
          <Text style={styles.sectionTitle}>Section 1: Identity (Pehchaan)</Text>
          <View style={styles.fieldCard}>
            <Text style={styles.label}>Aadhar Number</Text>
            <TextInput
              style={styles.input}
              placeholder="12 digit Aadhar number"
              placeholderTextColor="#9ca3af"
              value={aadharNumber}
              onChangeText={setAadharNumber}
              keyboardType="number-pad"
              maxLength={12}
            />
            <View style={styles.row}>
              <Pressable onPress={() => pickDocument("aadharFront")} style={[styles.docBtn, { flex: 1 }]}>
                <Ionicons name="image-outline" size={18} color="#0d9488" />
                <Text style={styles.docBtnText} numberOfLines={1}>{aadharDoc ? "Front: OK" : "Aadhar Front"}</Text>
              </Pressable>
              <View style={{ width: 10 }} />
              <Pressable onPress={() => pickDocument("aadharBack")} style={[styles.docBtn, { flex: 1 }]}>
                <Ionicons name="image-outline" size={18} color="#0d9488" />
                <Text style={styles.docBtnText} numberOfLines={1}>{aadharBackDoc ? "Back: OK" : "Aadhar Back"}</Text>
              </Pressable>
            </View>

            <Text style={[styles.label, { marginTop: 16 }]}>PAN Number</Text>
            <TextInput
              style={styles.input}
              placeholder="10 digit PAN number"
              placeholderTextColor="#9ca3af"
              value={panNumber}
              onChangeText={setPanNumber}
              autoCapitalize="characters"
              maxLength={10}
            />
            <Pressable onPress={() => pickDocument("pan")} style={styles.docBtn}>
              <Ionicons name="card-outline" size={18} color="#0d9488" />
              <Text style={styles.docBtnText}>{panDoc ? "PAN Photo: OK" : "Upload PAN Card Photo"}</Text>
            </Pressable>
          </View>

          {/* Section 2: Business */}
          <Text style={styles.sectionTitle}>Section 2: Business (Vyapaar)</Text>
          <View style={styles.fieldCard}>
            <Text style={styles.label}>Shop / Business Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter dukaan ka naam"
              placeholderTextColor="#9ca3af"
              value={shopName}
              onChangeText={setShopName}
            />

            <Text style={[styles.label, { marginTop: 12 }]}>Drug License Number</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter DL number"
              placeholderTextColor="#9ca3af"
              value={drugLicenseNumber}
              onChangeText={setDrugLicenseNumber}
              autoCapitalize="characters"
            />
            <Pressable onPress={() => pickDocument("drugLicense")} style={styles.docBtn}>
              <Ionicons name="document-text-outline" size={18} color="#0d9488" />
              <Text style={styles.docBtnText}>{drugLicenseDoc ? "DL Photo: OK" : "Upload Drug License"}</Text>
            </Pressable>

            <Text style={[styles.label, { marginTop: 12 }]}>GST Number</Text>
            <TextInput
              style={styles.input}
              placeholder="15 digit GSTIN"
              placeholderTextColor="#9ca3af"
              value={gstNumber}
              onChangeText={setGstNumber}
              autoCapitalize="characters"
              maxLength={15}
            />
            <Pressable onPress={() => pickDocument("gst")} style={styles.docBtn}>
              <Ionicons name="ribbon-outline" size={18} color="#0d9488" />
              <Text style={styles.docBtnText}>{gstDoc ? "GST Photo: OK" : "Upload GST Certificate"}</Text>
            </Pressable>

            <Text style={[styles.label, { marginTop: 12 }]}>Shop / Office Image</Text>
            <Pressable onPress={() => pickDocument("shopImage")} style={styles.docBtn}>
              <Ionicons name="camera-outline" size={18} color="#0d9488" />
              <Text style={styles.docBtnText}>{shopImage ? "Shop Photo: OK" : "Upload Shop Front Photo"}</Text>
            </Pressable>
          </View>

          {/* Section 3: Bank */}
          <Text style={styles.sectionTitle}>Section 3: Bank (Payouts)</Text>
          <View style={styles.fieldCard}>
            <Text style={styles.label}>Bank Name</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. HDFC Bank"
              placeholderTextColor="#9ca3af"
              value={bankName}
              onChangeText={setBankName}
            />
            <Text style={[styles.label, { marginTop: 12 }]}>IFSC Code</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. HDFC0001234"
              placeholderTextColor="#9ca3af"
              value={ifscCode}
              onChangeText={setIfscCode}
              autoCapitalize="characters"
              maxLength={11}
            />
            <Text style={[styles.label, { marginTop: 12 }]}>Account Number</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter bank account number"
              placeholderTextColor="#9ca3af"
              value={accountNumber}
              onChangeText={setAccountNumber}
              keyboardType="number-pad"
            />
            <Text style={[styles.label, { marginTop: 12 }]}>Account Holder Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Name as per bank record"
              placeholderTextColor="#9ca3af"
              value={accountHolderName}
              onChangeText={setAccountHolderName}
            />
            <Pressable onPress={() => pickDocument("cancelCheque")} style={styles.docBtn}>
              <Ionicons name="wallet-outline" size={18} color="#0d9488" />
              <Text style={styles.docBtnText}>{cancelChequeDoc ? "Bank Doc: OK" : "Upload Cancel Cheque/Passbook"}</Text>
            </Pressable>
          </View>
              <Pressable
                onPress={() => void handleSubmit()}
                disabled={loading}
                style={[styles.submitBtn, loading && styles.disabledBtn]}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitBtnText}>
                    {kycStatus === "REJECTED" ? "Update & Resubmit KYC" : "Submit KYC for Approval"}
                  </Text>
                )}
              </Pressable>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  centerScreen: {
    flex: 1,
    backgroundColor: "#f0f9ff",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  msgText: { color: "#6b7280", marginBottom: 16, textAlign: "center" },
  primaryBtn: {
    backgroundColor: "#0d9488",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryBtnText: { color: "#fff", fontWeight: "600" },
  screen: { flex: 1, backgroundColor: "#f0f9ff" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e0f2fe",
  },
  headerBack: { padding: 4 },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "600",
    color: "#000",
    textAlign: "center",
  },
  headerSpacer: { width: 36 },
  headerLogout: { padding: 4 },
  backBtn: { paddingVertical: 8, paddingHorizontal: 16 },
  approvedBanner: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#fff', 
    padding: 16, 
    borderRadius: 16, 
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#d1fae5',
    gap: 16
  },
  approvedIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#d1fae5",
    alignItems: "center",
    justifyContent: "center",
  },
  approvedTitle: { fontSize: 18, fontWeight: "700", color: "#065f46" },
  approvedSubtitle: { color: "#059669", fontSize: 13 },
  docCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e0f2fe',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  docInfo: { flex: 1 },
  docLabel: { fontSize: 12, color: '#64748b', fontWeight: '600', textTransform: 'uppercase', marginBottom: 2 },
  docValue: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  docPreview: { width: 60, height: 60, borderRadius: 8, backgroundColor: '#f1f5f9' },
  docPreviewFull: { width: '100%', height: 180, borderRadius: 12, backgroundColor: '#f1f5f9' },
  noDoc: { width: 60, height: 60, borderRadius: 8, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  noDocText: { fontSize: 8, color: '#94a3b8', textAlign: 'center' },
  bankCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e0f2fe',
  },
  bankRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  bankItem: { flex: 1, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center' },
  docCardRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16
  },
  docItemHalf: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  docPreviewHalf: {
    width: '100%',
    height: 80,
    borderRadius: 8,
    marginTop: 8
  },
  noDocHalf: {
    width: '100%',
    height: 80,
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8
  },
  docPreviewFull: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    marginTop: 8,
    backgroundColor: '#f8fafc'
  },
  noDocFull: {
    width: '100%',
    height: 120,
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8
  },
  pendingBanner: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#fff', 
    padding: 16, 
    borderRadius: 16, 
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#fef3c7',
    gap: 16
  },
  pendingIconSm: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#fef3c7",
    alignItems: "center",
    justifyContent: "center",
  },
  pendingTitle: { fontSize: 18, fontWeight: "700", color: "#92400e" },
  pendingSubtitle: { color: "#b45309", fontSize: 13, marginTop: 2 },
  pendingActionsRow: {
    marginBottom: 20,
    alignItems: 'flex-end'
  },
  secondaryBtnSmall: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  secondaryBtnTextSmall: { color: '#1e293b', fontWeight: '700', fontSize: 13 },
  pendingWrap: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  pendingIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#fef3c7",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  pendingTitle: { fontSize: 20, fontWeight: "700", color: "#111", textAlign: "center" },
  pendingSubtitle: { color: "#6b7280", marginTop: 8, textAlign: "center", lineHeight: 20 },
  pendingActions: { flexDirection: "row", gap: 12, marginTop: 20 },
  secondaryBtn: {
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  secondaryBtnText: { color: "#111", fontWeight: "600" },
  noticeText: {
    color: "#0f172a",
    backgroundColor: "#e0f2fe",
    borderColor: "#bae6fd",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
    lineHeight: 20,
  },
  stateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
    paddingVertical: 60,
    backgroundColor: '#fff',
    borderRadius: 24,
    marginTop: 20,
    borderWidth: 1,
    borderColor: '#f1f5f9'
  },
  stateIcon: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24
  },
  stateTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 12
  },
  stateSubtitle: {
    fontSize: 15,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32
  },
  stateBtn: {
    backgroundColor: '#0d9488',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center'
  },
  stateBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16
  },
  rejectedBanner: {
    backgroundColor: '#fef2f2',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#fecaca',
    marginBottom: 20
  },
  rejectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8
  },
  rejectedBannerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#991b1b'
  },
  rejectedBannerText: {
    fontSize: 14,
    color: '#b91c1c',
    lineHeight: 20
  },
  keyboard: { flex: 1 },
  scroll: { flex: 1 },
  hint: { color: "#6b7280", fontSize: 14, marginBottom: 16 },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0d9488",
    marginBottom: 12,
    marginTop: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },
  fieldCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#e0f2fe",
  },
  label: { fontSize: 14, fontWeight: "500", color: "#374151", marginBottom: 8 },
  input: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
  },
  docBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: "#f0fdfa",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#99f6e4",
  },
  docBtnText: { fontSize: 14, color: "#0d9488", flex: 1 },
  submitBtn: {
    backgroundColor: "#0d9488",
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 20,
    marginBottom: 10,
    shadowColor: "#0d9488",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  disabledBtn: {
    backgroundColor: "#94a3b8",
    shadowOpacity: 0,
    elevation: 0,
  },
  submitBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});