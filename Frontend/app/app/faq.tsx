import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState, useEffect } from "react";
import { Pressable, ScrollView, Text, View, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getPolicies } from "@/src/api";

export default function FAQ() {
  const insets = useSafeAreaInsets();
  const [faqs, setFaqs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const [activeCategory, setActiveCategory] = useState("All");

  useEffect(() => {
    getPolicies()
      .then((d) => setFaqs(d?.faq || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const categories = ["All", ...Array.from(new Set(faqs.map((f) => f.category).filter(Boolean)))];

  const filtered = faqs.filter(
    (item) => activeCategory === "All" || item.category === activeCategory
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff', paddingTop: insets.top }}>
      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color="#0d9488" />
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
              {categories.map((cat: any) => {
                const isActive = activeCategory === cat;
                return (
                  <Pressable
                    key={`cat-${cat}`}
                    onPress={() => {
                      setActiveCategory(cat);
                      setExpandedIndex(null);
                    }}
                    style={{
                      backgroundColor: isActive ? '#0d9488' : '#ffffff',
                      borderColor: isActive ? '#0d9488' : '#e2e8f0',
                      paddingHorizontal: 20,
                      paddingVertical: 10,
                      borderRadius: 100,
                      borderWidth: 1,
                      marginRight: 8,
                      shadowColor: isActive ? '#0d9488' : '#000',
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: isActive ? 0.2 : 0.05,
                      shadowRadius: 4,
                      elevation: 2
                    }}
                  >
                    <Text
                      style={{ 
                        color: isActive ? '#ffffff' : '#64748b',
                        fontSize: 13,
                        fontWeight: '700'
                      }}
                    >
                      {cat}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* FAQ Items */}
            <View style={{ paddingHorizontal: 16 }}>
              {filtered.length > 0 ? (
                filtered.map((item, index) => {
                  const isExpanded = expandedIndex === index;
                  return (
                    <View 
                      key={`faq-${index}-${(item.q || item.question)?.substring(0, 10)}`}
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
                        onPress={() => setExpandedIndex(isExpanded ? null : index)}
                        style={{ 
                          padding: 16, 
                          flexDirection: 'row', 
                          alignItems: 'center', 
                          justifyContent: 'space-between' 
                        }}
                      >
                        <Text
                          style={{ 
                            flex: 1, 
                            fontSize: 15, 
                            fontWeight: '700', 
                            color: '#1e293b',
                            lineHeight: 20,
                            marginRight: 12
                          }}
                          numberOfLines={isExpanded ? undefined : 2}
                        >
                          {item.q || item.question}
                        </Text>
                        <Ionicons
                          name={isExpanded ? "chevron-up" : "chevron-down"}
                          size={22}
                          color="#0d9488"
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
                    <Ionicons name="help-circle-outline" size={32} color="#cbd5e1" />
                  </View>
                  <Text style={{ color: '#94a3b8', fontWeight: '600' }}>No questions found in this category.</Text>
                </View>
              )}
            </View>

            {/* Help Footer */}
            <View style={{ paddingHorizontal: 16, marginTop: 24 }}>
              <View style={{ 
                backgroundColor: '#f0fdfa', 
                borderRadius: 24, 
                padding: 24, 
                borderWidth: 1, 
                borderColor: '#ccfbf1',
                alignItems: 'center'
              }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: '#0f766e', marginBottom: 4 }}>Still need help?</Text>
                <Text style={{ fontSize: 13, color: '#134e4a', textAlign: 'center', marginBottom: 16 }}>
                  Can't find what you're looking for? Contact our support team.
                </Text>
                <Pressable 
                  onPress={() => router.push("/contact-us" as any)}
                  style={({ pressed }) => ({
                    backgroundColor: '#0d9488',
                    paddingHorizontal: 24,
                    paddingVertical: 12,
                    borderRadius: 12,
                    opacity: pressed ? 0.9 : 1
                  })}
                >
                  <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>Contact Us</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </View>
      )}
    </View>
  );
}
