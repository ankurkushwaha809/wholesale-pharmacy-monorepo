import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState, useEffect, useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getPolicies } from "@/src/api";

const TINT = "#0d9488";

export default function FAQScreen() {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [faqs, setFaqs] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>(["All"]);
  const [activeCategory, setActiveCategory] = useState("All");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    getPolicies()
      .then((data) => {
        const faqList = data?.faq || [];
        setFaqs(faqList);
        const cats = ["All", ...new Set(faqList.map((f: any) => f.category).filter(Boolean))];
        setCategories(cats as string[]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filteredFaqs = useMemo(() => {
    if (activeCategory === "All") return faqs;
    return faqs.filter((f) => f.category === activeCategory);
  }, [faqs, activeCategory]);


  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff', paddingTop: insets.top }}>
      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={TINT} />
        </View>
      ) : (
        <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          {/* Header */}
          <View style={{ 
            backgroundColor: '#ffffff', 
            borderBottomColor: '#f1f5f9', 
            borderBottomWidth: 1, 
            flexDirection: 'row', 
            alignItems: 'center', 
            paddingHorizontal: 16, 
            paddingVertical: 12 
          }}>
            <Pressable onPress={() => router.back()} hitSlop={12} style={{ padding: 4 }}>
              <Ionicons name="chevron-back" size={28} color="#1e293b" />
            </Pressable>
            <Text style={{ 
              flex: 1, 
              fontSize: 18, 
              fontWeight: '700', 
              color: '#0f172a', 
              textAlign: 'center', 
              marginRight: 32 
            }}>
              FAQ Hub
            </Text>
          </View>

          <ScrollView 
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
            showsVerticalScrollIndicator={false}
          >
            {/* Categories Bar */}
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false}
              style={{ paddingVertical: 16 }}
              contentContainerStyle={{ paddingHorizontal: 16 }}
            >
              {categories.map((cat) => (
                <Pressable
                  key={`cat-${cat}`}
                  onPress={() => {
                    setActiveCategory(cat);
                    setExpandedId(null);
                  }}
                  style={{
                    backgroundColor: activeCategory === cat ? '#0d9488' : '#ffffff',
                    borderColor: activeCategory === cat ? '#0d9488' : '#e2e8f0',
                    paddingHorizontal: 20,
                    paddingVertical: 10,
                    borderRadius: 100,
                    borderWidth: 1,
                    marginRight: 8,
                    shadowColor: activeCategory === cat ? '#0d9488' : '#000',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: activeCategory === cat ? 0.2 : 0.05,
                    shadowRadius: 4,
                    elevation: 2
                  }}
                >
                  <Text
                    style={{ 
                      color: activeCategory === cat ? '#ffffff' : '#64748b',
                      fontSize: 13,
                      fontWeight: '700'
                    }}
                  >
                    {cat}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* FAQ Items */}
            <View style={{ paddingHorizontal: 16 }}>
              {filteredFaqs.length > 0 ? (
                filteredFaqs.map((item, index) => {
                  const questionText = item.q || item.question;
                  const isExpanded = expandedId === questionText;
                  return (
                    <View 
                      key={`faq-${index}-${questionText?.substring(0, 10)}`}
                      style={{ 
                        backgroundColor: '#ffffff', 
                        borderRadius: 20, 
                        borderWidth: 1, 
                        borderColor: '#f1f5f9',
                        marginBottom: 12,
                        overflow: 'hidden',
                        shadowColor: '#000',
                        shadowOffset: { width: 0, height: 2 },
                        shadowOpacity: 0.05,
                        shadowRadius: 8,
                        elevation: 1
                      }}
                    >
                      <Pressable
                        onPress={() => setExpandedId(isExpanded ? null : questionText)}
                        style={{ 
                          padding: 16, 
                          flexDirection: 'row', 
                          alignItems: 'center', 
                          justifyContent: 'space-between' 
                        }}
                      >
                        <View style={{ flex: 1, marginRight: 12 }}>
                          {item.category && (
                            <Text style={{ 
                              color: '#0d9488', 
                              fontSize: 10, 
                              fontWeight: '800', 
                              textTransform: 'uppercase', 
                              letterSpacing: 1,
                              marginBottom: 4
                            }}>
                              {item.category}
                            </Text>
                          )}
                          <Text style={{ 
                            fontSize: 15, 
                            fontWeight: '700', 
                            color: '#1e293b',
                            lineHeight: 20
                          }}>
                            {questionText}
                          </Text>
                        </View>
                        <Ionicons
                          name={isExpanded ? "chevron-up" : "chevron-down"}
                          size={20}
                          color="#94a3b8"
                        />
                      </Pressable>
                      {isExpanded && (
                        <View style={{ 
                          paddingHorizontal: 16, 
                          paddingBottom: 16, 
                          paddingTop: 8,
                          borderTopColor: '#f8fafc',
                          borderTopWidth: 1
                        }}>
                          <Text style={{ 
                            fontSize: 14, 
                            color: '#475569', 
                            lineHeight: 22 
                          }}>
                            {item.a || item.answer}
                          </Text>
                        </View>
                      )}
                    </View>
                  );
                })
              ) : (
                <View style={{ paddingVertical: 60, alignItems: 'center' }}>
                  <View style={{ 
                    width: 64, 
                    height: 64, 
                    borderRadius: 32, 
                    backgroundColor: '#f1f5f9', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    marginBottom: 16
                  }}>
                    <Ionicons name="help-circle-outline" size={32} color="#94a3b8" />
                  </View>
                  <Text style={{ color: '#94a3b8', fontWeight: '600' }}>No FAQs found in this category</Text>
                </View>
              )}
            </View>

            {/* Help Footer */}
            <View style={{ paddingHorizontal: 16, marginTop: 24 }}>
              <View style={{ 
                backgroundColor: '#f0fdf4', 
                borderRadius: 24, 
                padding: 24, 
                borderWidth: 1, 
                borderColor: '#dcfce7',
                alignItems: 'center'
              }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: '#166534', marginBottom: 4 }}>Still have questions?</Text>
                <Text style={{ fontSize: 13, color: '#15803d', textAlign: 'center', marginBottom: 16 }}>
                  We're here to help! Our support team is just a tap away.
                </Text>
                <Pressable 
                  onPress={() => router.push("/contact-us" as any)}
                  style={({ pressed }) => ({
                    backgroundColor: '#16a34a',
                    paddingHorizontal: 24,
                    paddingVertical: 12,
                    borderRadius: 12,
                    opacity: pressed ? 0.9 : 1
                  })}
                >
                  <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>Contact Support</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </View>
      )}
    </View>
  );
}
