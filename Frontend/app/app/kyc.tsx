import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function KycScreen() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: 18, color: "#666", marginBottom: 20 }}>KYC View moved to mrapp</Text>
      <Pressable onPress={() => router.back()} style={{ backgroundColor: "#0d9488", padding: 12, borderRadius: 8 }}>
        <Text style={{ color: "#fff" }}>Go Back</Text>
      </Pressable>
    </View>
  );
}
