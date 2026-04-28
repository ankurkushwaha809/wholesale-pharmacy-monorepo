"use client";

import React from "react";

const EMOJIS = ["💊", "💉", "🏥", "⚕️"];

export function MedicineLoading({
  message = "Loading...",
  className = "py-12",
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-6 ${className}`}
    >
      <div className="flex gap-3">
        {EMOJIS.map((emoji, index) => (
          <div
            key={`${emoji}-${index}`}
            className="text-4xl animate-bounce"
            style={{
              animationDelay: `${index * 0.15}s`,
              animationDuration: "0.9s",
            }}
          >
            {emoji}
          </div>
        ))}
      </div>
      <p className="text-sm text-gray-500">{message}</p>
    </div>
  );
}
