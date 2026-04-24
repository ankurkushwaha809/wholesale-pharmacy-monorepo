import React, { useState, useEffect, useRef } from "react";
import { useContextApi } from "@/hooks/useContextApi";
import { LogOut, Clock, MapPin, Monitor, Eye, EyeOff, AlertCircle, Loader2, RefreshCw } from "lucide-react";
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
  const { fetchUserSessions, revokeUserSession, revokeAllUserSessions, verifyAdminSecurityPassword } = useContextApi();
  const [selectedUserId, setSelectedUserId] = useState("");
  const [activeSessions, setActiveSessions] = useState([]);
  const [allSessions, setAllSessions] = useState([]);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [revoking, setRevoking] = useState(null);
  const [showDetails, setShowDetails] = useState({});
  const [activeTab, setActiveTab] = useState("active"); // "active" or "history"
  const unsubscribeRef = useRef(null);

  // Password verification states
  const [accessGranted, setAccessGranted] = useState(() => hasAdminSecuritySessionAccess());
  const [accessPassword, setAccessPassword] = useState("");
  const [accessError, setAccessError] = useState("");
  const [verifyingAccess, setVerifyingAccess] = useState(false);

  // Subscribe to password change events
  useEffect(() => {
    unsubscribeRef.current = sessionRefreshEmitter.subscribe(() => {
      if (selectedUserId) {
        console.log("🔄 Refreshing user sessions after password change...");
        handleFetchUserSessions();
      }
    });

    return () => {
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
      }
    };
  }, [selectedUserId]);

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

  // Fetch sessions for a specific user
  const handleFetchUserSessions = async () => {
    if (!selectedUserId.trim()) {
      setError("Please enter a user ID");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetchUserSessions(selectedUserId);

      if (response?.success) {
        setUserData({
          ...(response.data?.user || {}),
          totalActiveSessions: Number(response.data?.totalActiveSessions || 0),
          totalLogins: Number(response.data?.totalLogins || 0),
        });
        setActiveSessions(response.data?.sessions || []);
        setAllSessions(response.data?.allSessions || []);
        setError("");
        setActiveTab("active"); // Show active sessions by default
      } else {
        setError(response?.message || "Failed to fetch sessions");
        setActiveSessions([]);
        setAllSessions([]);
      }
    } catch (err) {
      setError(err?.message || "Error fetching sessions");
      setActiveSessions([]);
      setAllSessions([]);
    } finally {
      setLoading(false);
    }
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

  // Render session card component
  const renderSessionCard = (session) => (
    <div key={session._id} className="session-card">
      <div className="session-header">
        <div className="session-device">
          <Monitor size={20} />
          <div className="device-info">
            <p className="device-name">
              {session.deviceInfo?.browser || "Unknown Browser"} on{" "}
              {session.deviceInfo?.os || "Unknown OS"}
            </p>
            <p className="device-platform">
              {session.deviceInfo?.platform === "mobile" ? "📱 Mobile" : "🖥️ Desktop"}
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

        {session.isRevoked && (
          <div className="info-row">
            <span className="revoked-badge">❌ Revoked - {formatDate(session.revokedAt)}</span>
          </div>
        )}
      </div>

      {/* Expandable Details */}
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
            <p><strong>Browser:</strong> {session.deviceInfo?.browser || "Unknown"}</p>
            <p><strong>OS:</strong> {session.deviceInfo?.os || "Unknown"}</p>
            <p><strong>Platform:</strong> {session.deviceInfo?.platform || "Unknown"}</p>
          </div>

          {session.location?.city && (
            <div className="detail-group">
              <h4>Location</h4>
              <p className="location-info">
                <MapPin size={14} />
                <span>
                  {session.location.city}
                  {session.location.country && `, ${session.location.country}`}
                </span>
              </p>
              {session.location.approximate && (
                <p className="location-note">Approximate location (IP-based)</p>
              )}
            </div>
          )}

          <div className="detail-group">
            <h4>Session Details</h4>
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

          {/* User Search Section */}
          <div className="search-section">
            <div className="search-box">
              <input
                type="text"
                placeholder="Enter User ID"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && handleFetchUserSessions()}
                className="user-input"
              />
              <button
                onClick={handleFetchUserSessions}
                disabled={loading || !selectedUserId.trim()}
                className="search-btn"
              >
                {loading ? <Loader2 size={18} className="spinner" /> : "Search Sessions"}
              </button>
            </div>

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
          </div>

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
          {!userData && (
            <div className="empty-state">
              <Monitor size={48} />
              <h3>Search for a User</h3>
              <p>Enter a user ID above to view their login history and active sessions</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
