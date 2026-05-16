"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, ShoppingCart, User, ClipboardList } from "lucide-react";
import { useAppContext } from "@/context/context";

export default function BottomNav() {
  const pathname = usePathname();
  const { cartItems, token } = useAppContext();
  const cartCount = cartItems?.reduce((s, i) => s + (i.qty || 0), 0) ?? 0;

  const navItems = [
    { label: "Home", href: "/", icon: Home },
    { label: "Search", href: "/products", icon: Search },
    { label: "Orders", href: "/ordered-products", icon: ClipboardList },
    { label: "Cart", href: "/cart", icon: ShoppingCart, count: cartCount },
    { label: "Account", href: token ? "/profile" : "/login", icon: User },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 block border-t border-slate-200 bg-white/95 pb-safe pt-1 backdrop-blur-lg md:hidden">
      <div className="flex items-center justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex flex-col items-center gap-1 py-1.5 transition-colors ${
                isActive ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <div className="relative">
                <Icon className={`h-5 w-5 ${isActive ? "fill-blue-50/50" : ""}`} />
                {item.count > 0 && (
                  <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                    {item.count > 9 ? "9+" : item.count}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider">
                {item.label}
              </span>
              {isActive && (
                <span className="absolute -top-1 left-1/2 h-1 w-6 -translate-x-1/2 rounded-full bg-blue-600" />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
