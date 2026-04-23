import React from "react";
import { Shield, Lock } from "lucide-react";
import { useContextApi } from "../../hooks/useContextApi";

export default function SettingsNavigation() {
  const { activeTab, setActiveTab } = useContextApi();

  const settingsItems = [
    { name: "Admin Security", icon: Lock, tab: "Admin Security" },
    { name: "User Sessions", icon: Shield, tab: "User Sessions" },
  ];

  return (
    <div className="settings-nav-container">
      <div className="settings-nav-grid">
        {settingsItems.map((item) => {
          const IconComponent = item.icon;
          const isActive = activeTab === item.tab;

          return (
            <button
              key={item.tab}
              onClick={() => setActiveTab(item.tab)}
              className={`settings-nav-item ${isActive ? "active" : ""}`}
            >
              <IconComponent size={24} className="nav-icon" />
              <span className="nav-label">{item.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
