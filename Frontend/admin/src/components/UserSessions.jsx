import React, { useState, useEffect, useRef } from "react";
import { useContextApi } from "@/hooks/useContextApi";
import toast from "react-hot-toast";
import { LogOut, Clock, MapPin, Monitor, Eye, EyeOff, AlertCircle, Loader2, RefreshCw, Square, CheckSquare, Trash2 } from "lucide-react";
import {
  hasAdminSecuritySessionAccess,
  grantAdminSecuritySessionAccess,
} from "@/utils/adminSecurityAccessSession";
import SettingsNavigation from "./settings/SettingsNavigation";
import "./settings/SettingsNavigation.css";
import "./UserSessions.css";

// Global event emitter for password change notifications
const sessionRefreshEmitter = {
  listeners: [],
  emit() {
    this.listeners.forEach(callback => callback());
  },
  subscribe(callback) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(cb => cb !== callback);
    };
  }
};

// Export for use in SettingsPage
export const notifySessionRefresh = () => {
  sessionRefreshEmitter.emit();
};

export default function UserSessionManagement() {
  const { fetchUserSessions, revokeUserSession, revokeAllUserSessions, deleteUserSessionHistory, verifyAdminSecurityPassword, getAdminUsers } = useContextApi();
  const [admins, setAdmins] = useState([]);
  const [selectedAdmin, setSelectedAdmin] = useState(null);
  const [activeSessions, setActiveSessions] = useState([]);
  const [allSessions, setAllSessions] = useState([]);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [loadingAdminSessions, setLoadingAdminSessions] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [revoking, setRevoking] = useState(null);
  const [bulkDeletingHistory, setBulkDeletingHistory] = useState(false);
  const [showDetails, setShowDetails] = useState({});
  const [activeTab, setActiveTab] = useState("active"); // "active" or "history"
  const [selectedHistorySessionIds, setSelectedHistorySessionIds] = useState([]);
  const unsubscribeRef = useRef(null);

  // Password verification states
  const [accessGranted, setAccessGranted] = useState(() => hasAdminSecuritySessionAccess());
  const [accessPassword, setAccessPassword] = useState("");
  const [accessError, setAccessError] = useState("");
  const [verifyingAccess, setVerifyingAccess] = useState(false);

  // Subscribe to password change events
  useEffect(() => {
    unsubscribeRef.current = sessionRefreshEmitter.subscribe(() => {
      if (selectedAdmin?._id || selectedAdmin?.email) {
        console.log("🔄 Refreshing user sessions after password change...");
        handleFetchSelectedAdminSessions(selectedAdmin);
      }
    });

    return () => {
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
      }
    };
  }, [selectedAdmin]);

  const loadAdmins = async () => {
    try {
      setLoadingAdmins(true);
      setError("");
      const response = await getAdminUsers();
      const adminList = Array.isArray(response?.admins) ? response.admins : [];
      setAdmins(adminList);
      if (!selectedAdmin && adminList.length === 1) {
        setSelectedAdmin(adminList[0]);
        await handleFetchSelectedAdminSessions(adminList[0]);
      }
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load admin users");
      setAdmins([]);
    } finally {
      setLoadingAdmins(false);
    }
  };

  useEffect(() => {
    if (!accessGranted) return;
    loadAdmins();
  }, [accessGranted]);

  useEffect(() => {
    setSelectedHistorySessionIds([]);
    setShowDetails({});
  }, [selectedAdmin?._id, selectedAdmin?.email]);

  useEffect(() => {
    const validSessionIds = new Set(
      allSessions.map((session) => String(session?._id || "").trim()).filter(Boolean)
    );
    setSelectedHistorySessionIds((current) =>
      current.filter((sessionId) => validSessionIds.has(String(sessionId)))
    );
  }, [allSessions]);

  const getAdminIdentifier = (admin) => String(admin?._id || admin?.email || "").trim();

  const handleFetchSelectedAdminSessions = async (admin) => {
    const identifier = getAdminIdentifier(admin);
    if (!identifier) {
      setError("Unable to determine the selected admin");
      return;
    }

    setSelectedAdmin(admin);
    setLoadingAdminSessions(true);
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetchUserSessions(identifier);

      if (response?.success) {
        setUserData({
          ...(response.data?.user || {}),
          totalActiveSessions: Number(response.data?.totalActiveSessions || 0),
          totalLogins: Number(response.data?.totalLogins || 0),
        });
        setActiveSessions(response.data?.sessions || []);
        setAllSessions(response.data?.allSessions || []);
        setError("");
        setActiveTab("active");
      } else {
        setError(response?.message || "Failed to fetch sessions");
        setUserData(null);
        setActiveSessions([]);
        setAllSessions([]);
      }
    } catch (err) {
      setError(err?.message || "Error fetching sessions");
      setUserData(null);
      setActiveSessions([]);
      setAllSessions([]);
    } finally {
      setLoading(false);
      setLoadingAdminSessions(false);
    }
  };

  // Password verification handler
  const handleVerifyAccess = async (event) => {
    event.preventDefault();
    setAccessError("");

    try {
      setVerifyingAccess(true);
      await verifyAdminSecurityPassword(accessPassword);
      grantAdminSecuritySessionAccess();
      setAccessGranted(true);
      setAccessPassword("");
    } catch (error) {
      setAccessError(error?.response?.data?.message || "Password verification failed");
    } finally {
      setVerifyingAccess(false);
    }
  };

  // Format date to readable format
  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleDateString() + " " + date.toLocaleTimeString();
  };

  // Format time difference
  const formatTimeDifference = (date) => {
    if (!date) return "N/A";
    const diff = new Date() - new Date(date);
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return "just now";
  };

  const formatBrowserLabel = (session) => {
    const browser = String(session?.deviceInfo?.browser || "Unknown Browser").trim();
    const version = String(session?.deviceInfo?.browserVersion || "").trim();
    return version ? `${browser} ${version}` : browser;
  };

  const formatOsLabel = (session) => {
    const os = String(session?.deviceInfo?.os || "Unknown OS").trim();
    const version = String(session?.deviceInfo?.osVersion || "").trim();
    return version ? `${os} ${version}` : os;
  };

  const formatDeviceTypeLabel = (session) => {
    const type = String(session?.deviceInfo?.deviceType || session?.deviceInfo?.platform || "desktop")
      .trim()
      .toLowerCase();
    if (type === "mobile") return "Mobile";
    if (type === "tablet") return "Tablet";
    return "Desktop";
  };

  const formatLocationLabel = (session) => {
    const city = String(session?.location?.city || "").trim();
    const region = String(session?.location?.region || "").trim();
    const country = String(session?.location?.country || "").trim();
    const parts = [city, region, country].filter(Boolean);
    return parts.join(", ");
  };

  const sanitizeDetailValue = (value) => {
    const normalized = String(value || "").trim();
    if (!normalized) return "";
    if (normalized.toLowerCase() === "unknown") return "";
    return normalized;
  };

  // Revoke a specific session
  const handleRevokeSession = async (sessionId) => {
    if (!window.confirm("Are you sure you want to logout this session?")) {
      return;
    }

    setRevoking(sessionId);
    setError("");
    setSuccess("");

    try {
      const response = await revokeUserSession(sessionId);

      if (response?.success) {
        setSuccess(`Session revoked successfully`);
        // Remove from both lists
        setActiveSessions(
          activeSessions.filter((s) => (s.sessionId || s._id) !== sessionId)
        );
        setAllSessions(
          allSessions.filter((s) => (s.sessionId || s._id) !== sessionId)
        );
        setTimeout(() => setSuccess(""), 3000);
      } else {
        setError(response?.message || "Failed to revoke session");
      }
    } catch (err) {
      setError(err?.message || "Error revoking session");
    } finally {
      setRevoking(null);
    }
  };

  // Revoke all sessions for user
  const handleRevokeAllSessions = async () => {
    if (!userData?._id) return;

    if (!window.confirm("This will logout all sessions for this user. Continue?")) {
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await revokeAllUserSessions(userData._id);

      if (response?.success) {
        setSuccess(response?.message || "All sessions revoked successfully");
        setActiveSessions([]);
        setAllSessions([]);
        setTimeout(() => setSuccess(""), 3000);
      } else {
        setError(response?.message || "Failed to revoke all sessions");
      }
    } catch (err) {
      setError(err?.message || "Error revoking sessions");
    } finally {
      setLoading(false);
    }
  };

  const toggleDetails = (sessionId) => {
    setShowDetails(prev => ({
      ...prev,
      [sessionId]: !prev[sessionId]
    }));
  };

  const historySelectedCount = selectedHistorySessionIds.length;
  const allHistorySelected = allSessions.length > 0 && historySelectedCount === allSessions.length;
  const someHistorySelected = historySelectedCount > 0 && !allHistorySelected;

  const isHistorySessionSelected = (sessionId) =>
    selectedHistorySessionIds.includes(String(sessionId || ""));

  const handleToggleHistorySelection = (sessionId) => {
    const normalizedSessionId = String(sessionId || "").trim();
    if (!normalizedSessionId) return;

    setSelectedHistorySessionIds((current) =>
      current.includes(normalizedSessionId)
        ? current.filter((item) => item !== normalizedSessionId)
        : [...current, normalizedSessionId]
    );
  };

  const handleToggleSelectAllHistory = () => {
    if (allHistorySelected) {
      setSelectedHistorySessionIds([]);
      return;
    }

    setSelectedHistorySessionIds(
      allSessions.map((session) => String(session?._id || "").trim()).filter(Boolean)
    );
  };

  const applyDeleteSelectedHistory = async () => {
    if (!userData?._id || historySelectedCount === 0) return;

    const deletedSessionIds = new Set(selectedHistorySessionIds.map((sessionId) => String(sessionId)));
    const nextActiveSessions = activeSessions.filter((session) => !deletedSessionIds.has(String(session?._id || "")));
    const nextAllSessions = allSessions.filter((session) => !deletedSessionIds.has(String(session?._id || "")));

    setBulkDeletingHistory(true);
    setError("");
    setSuccess("");

    try {
      const response = await deleteUserSessionHistory(userData._id, {
        sessionIds: selectedHistorySessionIds,
      });

      if (response?.success) {
        setActiveSessions(nextActiveSessions);
        setAllSessions(nextAllSessions);
        setUserData((current) =>
          current
            ? {
                ...current,
                totalActiveSessions: nextActiveSessions.length,
                totalLogins: nextAllSessions.length,
              }
            : current
        );
        setSelectedHistorySessionIds([]);
        setSuccess(response?.message || "Selected history deleted successfully");
        setTimeout(() => setSuccess(""), 3000);
      } else {
        setError(response?.message || "Failed to delete selected history");
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Error deleting history");
    } finally {
      setBulkDeletingHistory(false);
    }
  };

  const handleDeleteSelectedHistory = () => {
    if (historySelectedCount === 0) {
      toast.error("Select at least one session first");
      return;
    }

    toast.custom(
      (t) => (
        <div
          className={`w-[min(92vw,420px)] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl transition-all ${
            t.visible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <Trash2 size={18} />
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-slate-900">Delete History</h3>
              <p className="mt-1 text-sm text-slate-600">
                Delete {historySelectedCount} selected session history item{historySelectedCount > 1 ? "s" : ""}?
              </p>

              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => toast.dismiss(t.id)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={bulkDeletingHistory}
                  onClick={() => {
                    toast.dismiss(t.id);
                    applyDeleteSelectedHistory();
                  }}
                  className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {bulkDeletingHistory ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ),
      { duration: Infinity }
    );
  };

  const renderAdminItem = (admin) => {
    const identifier = getAdminIdentifier(admin);
    const isSelected = identifier && identifier === getAdminIdentifier(selectedAdmin);
    const displayName = String(admin?.name || "").trim();
    const displayEmail = String(admin?.email || "").trim();

    return (
      <button
        key={identifier}
        type="button"
        onClick={() => handleFetchSelectedAdminSessions(admin)}
        className={`admin-session-item ${isSelected ? "active" : ""}`}
      >
        <div className="admin-session-item-main">
          <span className="admin-session-item-name">{displayName || displayEmail || "Unnamed admin"}</span>
          {displayEmail ? <span className="admin-session-item-email">{displayEmail}</span> : null}
        </div>
        <span className="admin-session-item-action">
          {loadingAdminSessions && isSelected ? "Loading..." : "View sessions"}
        </span>
      </button>
    );
  };

  // Render session card component
  const renderSessionCard = (session) => {
    const sessionId = String(session?._id || "").trim();
    const showHistorySelection = activeTab === "history";
    const isSelected = showHistorySelection && isHistorySessionSelected(sessionId);

    return (
      <div
        key={session._id}
        className={`session-card ${showHistorySelection ? "session-card-selectable" : ""} ${isSelected ? "selected" : ""}`}
      >
        {showHistorySelection ? (
          <button
            type="button"
            className="session-select-box"
            onClick={() => handleToggleHistorySelection(sessionId)}
            aria-label={isSelected ? "Deselect session" : "Select session"}
          >
            {isSelected ? <CheckSquare size={20} /> : <Square size={20} />}
          </button>
        ) : null}

        <div className="session-header">
          <div className="session-device">
            <Monitor size={20} />
            <div className="device-info">
              <p className="device-name">
                {formatBrowserLabel(session)} on {formatOsLabel(session)}
              </p>
              <p className="device-platform">
                {formatDeviceTypeLabel(session) === "Mobile"
                  ? "📱 Mobile"
                  : formatDeviceTypeLabel(session) === "Tablet"
                  ? "Tablet"
                  : "🖥️ Desktop"}
              </p>
            </div>
          </div>

          <button
            onClick={() => handleRevokeSession(session.sessionId || session._id)}
            disabled={revoking === (session.sessionId || session._id)}
            className="btn-logout"
            title="Logout this session"
          >
            {revoking === (session.sessionId || session._id) ? (
              <Loader2 size={18} className="spinner" />
            ) : (
              <LogOut size={18} />
            )}
          </button>
        </div>

        <div className="session-info">
          <div className="info-row">
            <Clock size={16} />
            <span>Logged in: {formatDate(session.loginAt)}</span>
          </div>

          {session.lastActivityAt && (
            <div className="info-row">
              <Clock size={16} />
              <span>Last active: {formatTimeDifference(session.lastActivityAt)}</span>
            </div>
          )}

          {session.expiresAt && (
            <div className="info-row">
              <Clock size={16} />
              <span>Expires: {formatDate(session.expiresAt)}</span>
            </div>
          )}

          {session.ipAddress && (
            <div className="info-row">
              <span className="ip-badge">IP: {session.ipAddress}</span>
            </div>
          )}

          {formatLocationLabel(session) && (
            <div className="info-row">
              <MapPin size={16} />
              <span>Location: {formatLocationLabel(session)}</span>
            </div>
          )}

          {session.userId && (
            <div className="info-row">
              <span className="ip-badge">User ID: {session.userId}</span>
            </div>
          )}

          {(session.username || userData?.name) && (
            <div className="info-row">
              <span className="ip-badge">Username: {session.username || userData?.name}</span>
            </div>
          )}

          {session.isRevoked && (
            <div className="info-row">
              <span className="revoked-badge">❌ Revoked - {formatDate(session.revokedAt)}</span>
            </div>
          )}
        </div>

        <button
          onClick={() => toggleDetails(session._id)}
          className="expand-btn"
        >
          {showDetails[session._id] ? (
            <>
              <EyeOff size={14} /> Hide Details
            </>
          ) : (
            <>
              <Eye size={14} /> Show Details
            </>
          )}
        </button>

        {showDetails[session._id] && (
          <div className="session-details">
            <div className="detail-group">
              <h4>Device Information</h4>
              <p><strong>Browser:</strong> {formatBrowserLabel(session)}</p>
              <p><strong>OS:</strong> {formatOsLabel(session)}</p>
              <p><strong>Platform:</strong> {session.deviceInfo?.platform || "Unknown"}</p>
              <p><strong>Device Type:</strong> {formatDeviceTypeLabel(session)}</p>
              {sanitizeDetailValue(session.deviceInfo?.deviceModel) ? (
                <p><strong>Device Model:</strong> {sanitizeDetailValue(session.deviceInfo?.deviceModel)}</p>
              ) : null}
              {sanitizeDetailValue(session.deviceInfo?.deviceVendor) ? (
                <p><strong>Device Vendor:</strong> {sanitizeDetailValue(session.deviceInfo?.deviceVendor)}</p>
              ) : null}
            </div>

            {formatLocationLabel(session) && (
              <div className="detail-group">
                <h4>Location</h4>
                <p className="location-info">
                  <MapPin size={14} />
                  <span>{formatLocationLabel(session)}</span>
                </p>
                {session.location?.timezone ? (
                  <p><strong>Timezone:</strong> {session.location.timezone}</p>
                ) : null}
                {session.location.approximate && (
                  <p className="location-note">Approximate location (IP-based)</p>
                )}
              </div>
            )}

            <div className="detail-group">
              <h4>Session Details</h4>
              <p><strong>User ID:</strong> {session.userId || userData?._id || "N/A"}</p>
              <p><strong>Username:</strong> {session.username || userData?.name || "N/A"}</p>
              <p><strong>User Email:</strong> {session.userEmail || userData?.email || "N/A"}</p>
              <p><strong>Session ID:</strong></p>
              <p className="mono">{session.sessionId}</p>
              {session.revokeReason && (
                <>
                  <p><strong>Revoke Reason:</strong> {session.revokeReason}</p>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="user-sessions-container">
      <div className="sessions-header">
        <h1>User Session Management</h1>
        <p>View all login history and manage active sessions</p>
      </div>

      {/* Password Verification Modal */}
      {!accessGranted ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <form onSubmit={handleVerifyAccess} className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-gray-100">
            <h2 className="text-xl font-semibold text-gray-900">Verify Access</h2>
            <p className="mt-2 text-sm text-gray-600">Enter your admin password to access User Sessions.</p>

            {accessError ? (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{accessError}</div>
            ) : null}

            <input
              type="password"
              value={accessPassword}
              onChange={(e) => setAccessPassword(e.target.value)}
              placeholder="Enter admin password"
              className="mt-4 w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-blue-400"
              required
              autoFocus
            />

            <button
              type="submit"
              disabled={verifyingAccess}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white font-medium hover:bg-blue-700 disabled:bg-blue-300"
            >
              {verifyingAccess ? <Loader2 size={16} className="animate-spin" /> : null}
              {verifyingAccess ? "Verifying..." : "Verify Access"}
            </button>
          </form>
        </div>
      ) : null}

      {accessGranted && (
        <>
          <SettingsNavigation />

          <div className="admin-list-section">
            <div className="admin-list-header">
              <h2>Admin Users</h2>
              <p>Select an admin to view login history and active sessions.</p>
            </div>

            {loadingAdmins ? (
              <div className="admin-list-loading">
                <Loader2 size={18} className="spinner" /> Loading admin users...
              </div>
            ) : null}

            {!loadingAdmins && admins.length > 0 ? (
              <div className="admin-list-grid">
                {admins.map((admin) => renderAdminItem(admin))}
              </div>
            ) : null}

            {!loadingAdmins && admins.length === 0 ? (
              <div className="empty-state admin-empty-state">
                <Monitor size={48} />
                <h3>No admin users found</h3>
                <p>There are no admin accounts available in the database.</p>
              </div>
            ) : null}
          </div>

          {selectedAdmin ? (
            <div className="selected-admin-summary">
              <div>
                <h3>{selectedAdmin.name || selectedAdmin.email || "Selected admin"}</h3>
                <p>{selectedAdmin.email || selectedAdmin._id}</p>
              </div>
            </div>
          ) : null}

          {error && (
            <div className="alert alert-error">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="alert alert-success">
              <span>{success}</span>
            </div>
          )}

          {/* User Info Section */}
          {userData && (
            <div className="user-info-section">
              <div className="user-card">
                <div className="user-details">
                  <div className="detail-row">
                    <span className="label">Name:</span>
                    <span className="value">{userData.name || "N/A"}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">Email:</span>
                    <span className="value">{userData.email || "N/A"}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">Phone:</span>
                    <span className="value">{userData.phone || "N/A"}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">Active Sessions:</span>
                    <span className="value sessions-count">{userData.totalActiveSessions}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">Total Logins (History):</span>
                    <span className="value sessions-count">{userData.totalLogins}</span>
                  </div>
                </div>

                {userData.totalActiveSessions > 0 && (
                  <button
                    onClick={handleRevokeAllSessions}
                    disabled={loading}
                    className="btn btn-danger btn-revoke-all"
                  >
                    <LogOut size={16} />
                    Logout All Sessions
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Tabs for Active Sessions vs History */}
          {userData && (activeSessions.length > 0 || allSessions.length > 0) && (
            <div className="sessions-tabs">
              <button
                className={`tab-btn ${activeTab === "active" ? "active" : ""}`}
                onClick={() => setActiveTab("active")}
              >
                Active Sessions ({userData.totalActiveSessions})
              </button>
              <button
                className={`tab-btn ${activeTab === "history" ? "active" : ""}`}
                onClick={() => setActiveTab("history")}
              >
                Login History ({userData.totalLogins})
              </button>
            </div>
          )}

          {/* Active Sessions Section */}
          {userData && activeTab === "active" && activeSessions.length > 0 && (
            <div className="sessions-list-section">
              <h2>Active Sessions ({activeSessions.length})</h2>
              <p className="section-description">Currently logged-in sessions that can be revoked</p>

              <div className="sessions-grid">
                {activeSessions.map((session) => renderSessionCard(session))}
              </div>
            </div>
          )}

          {/* Login History Section */}
          {userData && activeTab === "history" && allSessions.length > 0 && (
            <div className="sessions-list-section">
              <h2>Login History ({allSessions.length})</h2>
              <p className="section-description">All login sessions (past and present) - you can logout any session</p>

              <div className="history-actions">
                <label className="select-all-control">
                  <input
                    type="checkbox"
                    checked={allHistorySelected}
                    ref={(input) => {
                      if (input) input.indeterminate = someHistorySelected;
                    }}
                    onChange={handleToggleSelectAllHistory}
                  />
                  <span>
                    Select All {historySelectedCount > 0 ? `(${historySelectedCount} selected)` : ""}
                  </span>
                </label>

                <button
                  type="button"
                  onClick={handleDeleteSelectedHistory}
                  disabled={historySelectedCount === 0 || bulkDeletingHistory}
                  className="btn btn-danger btn-delete-history"
                >
                  <Trash2 size={16} />
                  {bulkDeletingHistory ? "Deleting..." : `Delete History${historySelectedCount > 0 ? ` (${historySelectedCount})` : ""}`}
                </button>
              </div>

              <div className="sessions-grid">
                {allSessions.map((session) => renderSessionCard(session))}
              </div>
            </div>
          )}

          {/* Empty State for Active Sessions */}
          {userData && activeTab === "active" && activeSessions.length === 0 && (
            <div className="empty-state">
              <Monitor size={48} />
              <h3>No Active Sessions</h3>
              <p>This user has no currently logged-in sessions</p>
            </div>
          )}

          {/* Empty State for History */}
          {userData && activeTab === "history" && allSessions.length === 0 && (
            <div className="empty-state">
              <Monitor size={48} />
              <h3>No Login History</h3>
              <p>This user has no login history</p>
            </div>
          )}

          {/* Initial State */}
          {!userData && !selectedAdmin && (
            <div className="empty-state">
              <Monitor size={48} />
              <h3>Select an Admin</h3>
              <p>Choose an admin above to view their login history and active sessions</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
