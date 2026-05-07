import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  Pressable,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { getPolicies } from '@/src/api';

const TINT = '#0d9488';

export default function PolicyScreen() {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [policies, setPolicies] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'privacy' | 'terms' | 'refund'>('privacy');

  useEffect(() => {
    getPolicies()
      .then((res: any) => {
        setPolicies(res);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const content = activeTab === 'privacy' 
    ? policies?.privacy?.content 
    : activeTab === 'terms' 
      ? policies?.terms?.content 
      : policies?.refund?.content;

  const htmlContent = `
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;800&display=swap');
          * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
          body { 
            font-family: 'Outfit', -apple-system, sans-serif; 
            padding: 20px; 
            color: #475569; 
            line-height: 1.6; 
            background-color: #ffffff;
            margin: 0;
            width: 100%;
            overflow-x: hidden;
            word-wrap: break-word;
          }
          h1 { font-size: 22px; color: #0f172a; margin-bottom: 16px; font-weight: 800; line-height: 1.2; }
          h2 { 
            color: #0f172a; 
            font-size: 18px; 
            font-weight: 800;
            margin-top: 28px; 
            margin-bottom: 10px;
            letter-spacing: -0.01em;
            line-height: 1.3;
          }
          p { font-size: 14px; margin-bottom: 16px; }
          ul { padding-left: 18px; margin-bottom: 20px; }
          li { margin-bottom: 8px; font-size: 14px; }
          strong { color: #1e293b; font-weight: 600; }
          .last-updated {
            font-size: 11px;
            color: #94a3b8;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            margin-bottom: 30px;
            display: block;
            border-bottom: 1px solid #f1f5f9;
            padding-bottom: 10px;
          }
        </style>
      </head>
      <body>
        <span class="last-updated">Last Updated: ${new Date().toLocaleDateString('en-IN', { month: 'long', day: 'numeric', year: 'numeric' })}</span>
        ${content || "<p style='text-align:center; margin-top:40px; color:#94a3b8;'>Loading policy content...</p>"}
      </body>
    </html>
  `;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={28} color="#111" />
        </Pressable>
        <Text style={styles.headerTitle}>Legal Policies</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.tabBar}>
        <Pressable
          onPress={() => setActiveTab('privacy')}
          style={[styles.tab, activeTab === 'privacy' && styles.activeTab]}
        >
          <Text style={[styles.tabText, activeTab === 'privacy' && styles.activeTabText]}>Privacy</Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('terms')}
          style={[styles.tab, activeTab === 'terms' && styles.activeTab]}
        >
          <Text style={[styles.tabText, activeTab === 'terms' && styles.activeTabText]}>Terms</Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('refund')}
          style={[styles.tab, activeTab === 'refund' && styles.activeTab]}
        >
          <Text style={[styles.tabText, activeTab === 'refund' && styles.activeTabText]}>Refund</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={[styles.center, { backgroundColor: '#ffffff' }]}>
          <ActivityIndicator size="large" color={TINT} />
        </View>
      ) : (
        <WebView 
          originWhitelist={['*']}
          source={{ html: htmlContent }}
          style={styles.webview}
          showsVerticalScrollIndicator={false}
        />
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
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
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
  webview: { flex: 1 },
});
