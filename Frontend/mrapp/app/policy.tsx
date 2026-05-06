import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RenderHTML from 'react-native-render-html';
import { getPolicies } from '@/src/api';

const TINT = '#0d9488';

export default function PolicyScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [loading, setLoading] = useState(true);
  const [policies, setPolicies] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'privacy' | 'terms'>('privacy');

  useEffect(() => {
    getPolicies()
      .then((res: any) => {
        setPolicies(res);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const content = activeTab === 'privacy' ? policies?.privacy : policies?.terms;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={28} color="#111" />
        </Pressable>
        <Text style={styles.headerTitle}>Privacy & Legal</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.tabBar}>
        <Pressable
          onPress={() => setActiveTab('privacy')}
          style={[styles.tab, activeTab === 'privacy' && styles.activeTab]}
        >
          <Text style={[styles.tabText, activeTab === 'privacy' && styles.activeTabText]}>
            Privacy Policy
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('terms')}
          style={[styles.tab, activeTab === 'terms' && styles.activeTab]}
        >
          <Text style={[styles.tabText, activeTab === 'terms' && styles.activeTabText]}>
            Terms & Conditions
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={TINT} />
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={{
            padding: 20,
            paddingBottom: insets.bottom + 40,
          }}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.policyTitle}>{content?.title || 'Policy'}</Text>
          {content?.content ? (
            <RenderHTML
              contentWidth={width - 40}
              source={{ html: String(content.content) }}
              tagsStyles={{
                h2: {
                  fontSize: 18,
                  fontWeight: '700',
                  color: '#111',
                  marginTop: 20,
                  marginBottom: 10,
                },
                p: {
                  fontSize: 14,
                  lineHeight: 22,
                  color: '#374151',
                  marginBottom: 12,
                },
                ul: {
                  marginBottom: 12,
                },
                li: {
                  fontSize: 14,
                  lineHeight: 22,
                  color: '#374151',
                  marginBottom: 4,
                },
                strong: {
                  fontWeight: '700',
                  color: '#111',
                },
              }}
            />
          ) : (
            <Text style={styles.noContent}>No content available.</Text>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  backBtn: { padding: 8 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#111' },
  tabBar: {
    flexDirection: 'row',
    padding: 4,
    backgroundColor: '#f3f4f6',
    margin: 16,
    borderRadius: 12,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  activeTab: {
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  tabText: { fontSize: 13, fontWeight: '600', color: '#6b7280' },
  activeTabText: { color: TINT },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { flex: 1 },
  policyTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111',
    marginBottom: 20,
  },
  noContent: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginTop: 40,
  },
});
