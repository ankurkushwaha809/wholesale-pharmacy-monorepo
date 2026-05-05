import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { memo } from "react";
import { Pressable, Text, View, TextInput, Keyboard, Image } from "react-native";
import { AppProduct } from "../utils/product";

type ProductCardProps = {
  product: AppProduct;
  qty: number;
  wished: boolean;
  onAdd: () => void;
  onIncrease: () => void;
  onDecrease: () => void;
  onToggleWishlist: () => void;
  onQtyFocus: () => void;
  onQtyBlur: (val: string) => void;
  isEditingQty: boolean;
  editingQtyVal: string;
  setEditingQtyVal: (val: string) => void;
};

export const ProductCard = memo(({
  product,
  qty,
  wished,
  onAdd,
  onIncrease,
  onDecrease,
  onToggleWishlist,
  onQtyFocus,
  onQtyBlur,
  isEditingQty,
  editingQtyVal,
  setEditingQtyVal,
}: ProductCardProps) => {
  const discountPercent = product.discountPercent || 0;

  return (
    <View className="bg-white rounded-2xl p-2 border border-slate-100 shadow-sm mb-1">
      {/* Image Area */}
      <View className="relative bg-slate-50 rounded-xl overflow-hidden aspect-square items-center justify-center">
        <Pressable 
          onPress={() => router.push(`/product/${product._id}`)}
          className="w-full h-full items-center justify-center"
        >
          <Image
            source={{ uri: product.image }}
            className="w-full h-full"
            resizeMode="contain"
          />
        </Pressable>

        {/* Discount Badge */}
        {discountPercent > 0 && (
          <View className="absolute top-2 left-2 bg-red-500 px-2 py-0.5 rounded-full">
            <Text className="text-white text-[10px] font-bold">{discountPercent}% OFF</Text>
          </View>
        )}

        {/* Wishlist Button */}
        <Pressable
          onPress={onToggleWishlist}
          className={`absolute top-2 right-2 w-8 h-8 rounded-full items-center justify-center ${
            wished ? "bg-red-50" : "bg-white/80"
          }`}
        >
          <Ionicons
            name={wished ? "heart" : "heart-outline"}
            size={18}
            color={wished ? "#ef4444" : "#64748b"}
          />
        </Pressable>

        {/* Action Button / Qty Stepper Overlay */}
        <View className="absolute bottom-2 right-2">
          {(product.stockQuantity ?? 1) <= 0 ? (
            <View className="bg-slate-400 px-3 py-1 rounded-lg">
              <Text className="text-white text-[10px] font-bold">Out of Stock</Text>
            </View>
          ) : qty === 0 ? (
            <Pressable
              onPress={onAdd}
              className="bg-white border border-primary px-4 py-1.5 rounded-lg shadow-sm"
            >
              <Text className="text-primary text-xs font-bold uppercase">Add</Text>
            </Pressable>
          ) : (
            <View className="flex-row items-center bg-primary rounded-xl overflow-hidden shadow-md">
              <Pressable
                onPress={onDecrease}
                className="px-2.5 py-1.5"
                hitSlop={8}
              >
                <Ionicons name="remove" size={16} color="#fff" />
              </Pressable>

              <TextInput
                value={isEditingQty ? editingQtyVal : String(qty)}
                onChangeText={(t) => {
                  const v = t.replace(/\D/g, "").slice(0, 4);
                  setEditingQtyVal(v);
                }}
                onFocus={onQtyFocus}
                onBlur={() => onQtyBlur(editingQtyVal)}
                onSubmitEditing={() => Keyboard.dismiss()}
                keyboardType="number-pad"
                selectTextOnFocus
                className="text-white text-xs font-bold text-center min-w-[28px] py-1 px-0"
                maxLength={4}
              />

              <Pressable
                onPress={onIncrease}
                disabled={qty >= (product.stockQuantity ?? 9999)}
                className={`px-2.5 py-1.5 ${qty >= (product.stockQuantity ?? 9999) ? "opacity-50" : ""}`}
                hitSlop={8}
              >
                <Ionicons name="add" size={16} color="#fff" />
              </Pressable>
            </View>
          )}
        </View>
      </View>

      {/* Info Area */}
      <View className="mt-2 px-1">
        <View className="flex-row items-baseline gap-1">
          <Text className="text-primary font-extrabold text-sm">₹{product.price}</Text>
          {product.mrp && product.mrp > product.price && (
             <Text className="text-slate-400 text-[10px] line-through font-medium">₹{product.mrp}</Text>
          )}
        </View>
        
        {product.unit && (
          <Text className="text-slate-500 text-[10px] font-medium mb-1">per {product.unit}</Text>
        )}

        <Text
          numberOfLines={2}
          className="text-xs font-semibold text-slate-800 leading-tight h-8"
        >
          {product.name}
        </Text>
      </View>
    </View>
  );
});
