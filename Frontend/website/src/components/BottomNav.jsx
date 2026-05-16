"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Package, Heart, ShoppingCart, User } from "lucide-react";
import { useAppContext } from "@/context/context";

export default function BottomNav() {
  const pathname = usePathname();
  const { cartItems, wishlistItems, token } = useAppContext();

  const cartCount = cartItems?.reduce((s, i) => s + (i.qty || 0), 0) ?? 0;
  const wishlistCount = wishlistItems?.length ?? 0;

  const navItems = [
    { label: "Home", icon: Home, href: "/" },
    { label: "Products", icon: Package, href: "/products" },
    { label: "Wishlist", icon: Heart, href: "/wishlist", count: wishlistCount },
    { label: "Cart", icon: ShoppingCart, href: "/cart", count: cartCount },
    { label: "Account", icon: User, href: token ? "/profile" : "/login" },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-[100] border-t border-slate-200 bg-white/80 backdrop-blur-lg md:hidden">
      <div className="flex h-16 items-center justify-around px-2 pb-safe">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`relative flex flex-col items-center justify-center gap-1 transition-all active:scale-95 ${
                isActive ? "text-blue-600" : "text-slate-500"
              }`}
            >
              <div className={`relative rounded-full p-1 transition-colors ${isActive ? "bg-blue-50" : ""}`}>
                <Icon className={`h-5 w-5 ${isActive ? "stroke-[2.5px]" : "stroke-[1.5px]"}`} />
                {item.count > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white ring-2 ring-white">
                    {item.count > 9 ? "9+" : item.count}
                  </span>
                )}
              </div>
              <span className={`text-[10px] font-bold tracking-tight ${isActive ? "opacity-100" : "opacity-70"}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
