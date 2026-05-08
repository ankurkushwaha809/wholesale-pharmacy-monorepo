import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Clipboard,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getMyReferrals, getReferralRewards, type MyReferralsResponse, type ReferralRewards } from '@/src/api';
import { useAuth } from '@/src/context/AuthContext';

const TINT = '#0d9488';

export default function ReferEarnScreen() {
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated } = useAuth();
  const [copied, setCopied] = useState(false);
  const [referralsData, setReferralsData] = useState<MyReferralsResponse | null>(null);
  const [rewards, setRewards] = useState<ReferralRewards | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadReferrals = useCallback(async () => {
    try {
      const [data, rewardData] = await Promise.all([
        getMyReferrals(),
        getReferralRewards().catch(() => null),
      ]);
      setReferralsData(data);
      setRewards(rewardData);
    } catch {
      setReferralsData({ count: 0, kycApproved: 0, referrals: [] });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) loadReferrals();
  }, [isAuthenticated, loadReferrals]);

  if (!isAuthenticated || !user) {
    return (
      <View style={[styles.centerScreen, { paddingTop: insets.top }]}>
        <Ionicons name="people-outline" size={64} color="#94a3b8" />
        <Text style={styles.msgText}>Sign in as MR to start earning rewards</Text>
        <Pressable onPress={() => router.replace('/login')} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>Sign In Now</Text>
        </Pressable>
      </View>
    );
  }

  const referralCode = user.referralCode || '—';

  const handleCopy = () => {
    if (referralCode && referralCode !== '—') {
      Clipboard.setString(referralCode);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    if (referralCode && referralCode !== '—') {
      try {
        await Share.share({
          message: `Join KureMedi Lucent Bio and use my referral code *${referralCode}* to get exclusive B2B benefits! Download here: https://kuremedi.com#app`,
          title: 'Invite Professional Partners',
        });
      } catch {
        // User cancelled
      }
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadReferrals();
  };

  // Determine actual reward (Retailer Referrer Reward)
  const referReward = rewards?.retailerReferrer || 50;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.headerBack}>
          <Ionicons name="arrow-back" size={24} color="#111" />
        </Pressable>
        <Text style={styles.headerTitle}>Refer & Earn</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingTop: 16, paddingBottom: insets.bottom + 24 }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TINT} />
        }
      >
        {/* HERO SECTION */}
        <View style={styles.heroCard}>
          <View style={styles.heroLeft}>
            <Text style={styles.heroTitle}>Invite & Earn</Text>
            <Text style={styles.heroDesc}>
              Get ₹{referReward} instantly in your wallet for every professional partner KYC approval.
            </Text>
            <View style={styles.rewardBadges}>
              <View style={styles.rewardBadge}>
                <Text style={styles.rewardBadgeText}>Reward: ₹{referReward}</Text>
              </View>
            </View>
          </View>
          <View style={styles.heroRight}>
            <View style={styles.heroIconCircle}>
              <Ionicons name="gift" size={32} color={TINT} />
            </View>
          </View>
        </View>

        {/* STATS SECTION */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Total Invited</Text>
            <Text style={styles.statValue}>{referralsData?.count ?? '0'}</Text>
          </View>
          <View style={[styles.statCard, { borderColor: '#dcfce7' }]}>
            <Text style={styles.statLabel}>KYC Success</Text>
            <Text style={[styles.statValue, { color: '#059669' }]}>{referralsData?.kycApproved ?? '0'}</Text>
          </View>
        </View>

        {/* CODE SECTION */}
        <View style={styles.codeContainer}>
          <Text style={styles.sectionLabel}>Your Unique Code</Text>
          <View style={styles.codeRow}>
            <Pressable onPress={handleCopy} style={styles.codeDisplay}>
              <Text style={styles.codeText}>{referralCode}</Text>
            </Pressable>
            <View style={styles.actionRow}>
              <Pressable onPress={handleCopy} style={styles.iconBtn}>
                <Ionicons name={copied ? "checkmark-circle" : "copy-outline"} size={22} color={copied ? "#059669" : TINT} />
                <Text style={[styles.iconBtnText, copied && { color: '#059669' }]}>{copied ? 'Copied' : 'Copy'}</Text>
              </Pressable>
              <View style={styles.divider} />
              <Pressable onPress={handleShare} style={styles.iconBtn}>
                <Ionicons name="share-social-outline" size={22} color={TINT} />
                <Text style={styles.iconBtnText}>Share</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* HOW IT WORKS */}
        <View style={styles.infoSection}>
          <Text style={styles.infoTitle}>How it works</Text>
          <View style={styles.stepRow}>
            <View style={styles.stepDot}><Text style={styles.stepNum}>1</Text></View>
            <View style={styles.stepContent}>
              <Text style={styles.stepTitle}>Share Referral Code</Text>
              <Text style={styles.stepDesc}>Send your code to chemists or other MR partners.</Text>
            </View>
          </View>
          <View style={styles.stepLine} />
          <View style={styles.stepRow}>
            <View style={[styles.stepDot, { backgroundColor: '#059669' }]}><Text style={styles.stepNum}>2</Text></View>
            <View style={styles.stepContent}>
              <Text style={styles.stepTitle}>They Register & KYC</Text>
              <Text style={styles.stepDesc}>Ensure they complete KYC verification for approval.</Text>
            </View>
          </View>
          <View style={styles.stepLine} />
          <View style={styles.stepRow}>
            <View style={[styles.stepDot, { backgroundColor: '#0891b2' }]}><Text style={styles.stepNum}>3</Text></View>
            <View style={styles.stepContent}>
              <Text style={styles.stepTitle}>Receive Rewards</Text>
              <Text style={styles.stepDesc}>Bonus is instantly credited to your KureMedi wallet.</Text>
            </View>
          </View>
        </View>

        {/* TRACKING SECTION */}
        <View style={styles.listContainer}>
          <View style={styles.listHeader}>
            <Text style={styles.listTitle}>Referral Tracking</Text>
            <Ionicons name="time-outline" size={18} color="#94a3b8" />
          </View>
          
          {loading ? (
            <ActivityIndicator color={TINT} style={{ marginVertical: 20 }} />
          ) : referralsData?.referrals && referralsData.referrals.length > 0 ? (
            referralsData.referrals.map((r) => (
              <View key={r._id} style={styles.partnerCard}>
                <View style={styles.partnerAvatar}>
                  <Text style={styles.avatarText}>{r.name?.[0]?.toUpperCase() || 'P'}</Text>
                </View>
                <View style={styles.partnerInfo}>
                  <Text style={styles.partnerName}>{r.name}</Text>
                  <Text style={styles.partnerPhone}>{r.phone}</Text>
                </View>
                <View style={styles.partnerStatus}>
                  <View style={[
                    styles.statusBadge,
                    r.kyc === 'APPROVED' ? styles.bgSuccess : r.kyc === 'REJECTED' ? styles.bgError : styles.bgWarning
                  ]}>
                    <Text style={[
                      styles.statusText,
                      r.kyc === 'APPROVED' ? styles.txtSuccess : r.kyc === 'REJECTED' ? styles.txtError : styles.txtWarning
                    ]}>
                      {r.kyc === 'APPROVED' ? 'KYC Done' : r.kyc === 'PENDING' ? 'In Review' : 'Rejected'}
                    </Text>
                  </View>
                  {r.credited && <Text style={styles.creditedSmall}>₹{r.amount?.toFixed(0) || '0'} Credited</Text>}
                </View>
              </View>
            ))
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="search-outline" size={40} color="#cbd5e1" />
              <Text style={styles.emptyText}>No partners onboarded yet</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  centerScreen: { flex: 1, backgroundColor: '#f8fafc', alignItems: 'center', justifyContent: 'center', padding: 24 },
  msgText: { color: '#64748b', fontSize: 16, textAlign: 'center', marginVertical: 20 },
  primaryBtn: { backgroundColor: TINT, paddingHorizontal: 32, paddingVertical: 14, borderRadius: 12 },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    height: 56,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerBack: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: '#0f172a', textAlign: 'center', marginRight: 32 },
  headerSpacer: { width: 0 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16 },
  heroCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#f1f5f9',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  heroLeft: { flex: 1 },
  heroTitle: { fontSize: 22, fontWeight: '800', color: '#0f172a', marginBottom: 4 },
  heroDesc: { fontSize: 13, color: '#64748b', marginBottom: 12, lineHeight: 18 },
  rewardBadges: { flexDirection: 'row', gap: 8 },
  rewardBadge: {
    backgroundColor: '#f0fdfa',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ccfbf1',
  },
  rewardBadgeText: { fontSize: 11, fontWeight: '700', color: TINT },
  heroRight: { marginLeft: 12 },
  heroIconCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#f0fdfa', alignItems: 'center', justifyContent: 'center' },
  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  statCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    alignItems: 'center',
  },
  statLabel: { fontSize: 12, color: '#64748b', marginBottom: 4, fontWeight: '500' },
  statValue: { fontSize: 24, fontWeight: '800', color: TINT },
  codeContainer: { backgroundColor: '#fff', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#f1f5f9', marginBottom: 20 },
  sectionLabel: { fontSize: 13, fontWeight: '600', color: '#64748b', marginBottom: 12, textTransform: 'uppercase' },
  codeRow: { alignItems: 'center' },
  codeDisplay: { 
    backgroundColor: '#fff', 
    width: '100%', 
    paddingVertical: 18, 
    borderRadius: 16, 
    alignItems: 'center', 
    borderWidth: 2, 
    borderColor: TINT, 
    borderStyle: 'dashed',
    marginBottom: 16,
    shadowColor: TINT,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3
  },
  codeText: { fontSize: 28, fontWeight: '900', color: TINT, letterSpacing: 4, fontFamily: 'monospace' },
  actionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: '100%' },
  iconBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  iconBtnText: { fontSize: 13, fontWeight: '600', color: TINT, marginTop: 4 },
  divider: { width: 1, height: 30, backgroundColor: '#e2e8f0' },
  infoSection: { backgroundColor: '#fff', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#f1f5f9', marginBottom: 20 },
  infoTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 16 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start' },
  stepDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: TINT, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  stepNum: { color: '#fff', fontWeight: '800', fontSize: 14 },
  stepContent: { flex: 1 },
  stepTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a', marginBottom: 2 },
  stepDesc: { fontSize: 13, color: '#64748b', lineHeight: 18 },
  stepLine: { width: 2, height: 20, backgroundColor: '#f1f5f9', marginLeft: 13, marginVertical: 4 },
  listContainer: { backgroundColor: '#fff', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#f1f5f9' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  listTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  partnerCard: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f8fafc' },
  partnerAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText: { fontSize: 16, fontWeight: '700', color: '#64748b' },
  partnerInfo: { flex: 1 },
  partnerName: { fontSize: 15, fontWeight: '600', color: '#0f172a' },
  partnerPhone: { fontSize: 12, color: '#64748b', marginTop: 1 },
  partnerStatus: { alignItems: 'flex-end' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  bgSuccess: { backgroundColor: '#dcfce7' },
  bgWarning: { backgroundColor: '#fef3c7' },
  bgError: { backgroundColor: '#fee2e2' },
  statusText: { fontSize: 11, fontWeight: '700' },
  txtSuccess: { color: '#166534' },
  txtWarning: { color: '#92400e' },
  txtError: { color: '#991b1b' },
  creditedSmall: { fontSize: 10, color: '#059669', fontWeight: '600', marginTop: 4 },
  emptyState: { alignItems: 'center', paddingVertical: 32 },
  emptyText: { color: '#94a3b8', fontSize: 14, marginTop: 8 },
});
