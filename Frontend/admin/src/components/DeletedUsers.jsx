import React, { useEffect, useState } from "react";
import { RefreshCw, Search, UserMinus } from "lucide-react";
import { useContextApi } from "../hooks/useContextApi";

const DeletedUsers = () => {
  const { getDeletedUsers } = useContextApi();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const loadHistory = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await getDeletedUsers();
      setHistory(Array.isArray(response?.data) ? response.data : []);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Failed to load deletion history");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const filteredHistory = history.filter((item) => {
    const query = searchTerm.toLowerCase();
    return (
      (item.name || "").toLowerCase().includes(query) ||
      (item.email || "").toLowerCase().includes(query) ||
      (item.phone || "").toLowerCase().includes(query)
    );
  });

  const formatDate = (date) => {
    return new Date(date).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="w-full">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <UserMinus className="text-red-500" />
            Deleted Users History
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Audit trail of users who have deleted their accounts or were removed.
          </p>
        </div>

        <button
          onClick={loadHistory}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="mb-6 relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <Search className="h-4 w-4 text-gray-400" />
        </div>
        <input
          type="text"
          placeholder="Search by name, email or phone..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg leading-5 bg-white placeholder-gray-500 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-red-500 focus:border-red-500 sm:text-sm"
        />
      </div>

      {loading && history.length === 0 ? (
        <div className="py-12 flex flex-col items-center justify-center text-gray-500">
          <RefreshCw className="h-8 w-8 animate-spin mb-4 text-red-200" />
          <p>Loading history...</p>
        </div>
      ) : error ? (
        <div className="rounded-lg bg-red-50 p-4 border border-red-100 text-red-700 text-sm">
          {error}
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="py-20 text-center rounded-2xl border-2 border-dashed border-gray-100 bg-gray-50/50">
          <UserMinus className="h-12 w-12 text-gray-200 mx-auto mb-4" />
          <p className="text-gray-500 font-medium">No deleted users found matching your search.</p>
        </div>
      ) : (
        <div className="overflow-hidden shadow ring-1 ring-black ring-opacity-5 rounded-lg">
          <table className="min-w-full divide-y divide-gray-300">
            <thead className="bg-gray-50">
              <tr>
                <th className="py-3.5 pl-4 pr-3 text-left text-sm font-semibold text-gray-900 sm:pl-6">User Details</th>
                <th className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">Role</th>
                <th className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">KYC Status</th>
                <th className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">Deleted At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {filteredHistory.map((user) => (
                <tr key={user._id} className="hover:bg-gray-50 transition-colors">
                  <td className="whitespace-nowrap py-4 pl-4 pr-3 sm:pl-6">
                    <div className="flex flex-col">
                      <div className="font-bold text-gray-900">{user.name || "N/A"}</div>
                      <div className="text-xs text-gray-500">{user.phone}</div>
                      <div className="text-xs text-gray-400 italic">{user.email || ""}</div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-4 text-sm text-gray-500 uppercase font-medium">
                    {user.role}
                  </td>
                  <td className="whitespace-nowrap px-3 py-4 text-sm">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium border ${
                      user.kyc === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' :
                      user.kyc === 'PENDING' ? 'bg-amber-50 text-amber-700 border-amber-100' :
                      'bg-gray-50 text-gray-600 border-gray-100'
                    }`}>
                      {user.kyc || "NONE"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-4 text-sm text-gray-500">
                    {formatDate(user.deletedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default DeletedUsers;
