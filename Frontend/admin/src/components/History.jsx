import React, { useEffect, useState } from "react";
import axios from "axios";

const ENTITY_LABELS = {
  product: "Product",
  category: "Category",
  brand: "Brand",
};

export default function History() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    axios
      .get("/api/history/deletes?limit=100")
      .then((res) => {
        setLogs(res.data.data || []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err?.response?.data?.message || "Failed to load history");
        setLoading(false);
      });
  }, []);

  return (
    <div className="p-4">
      <h2 className="text-lg font-bold mb-4">Delete History</h2>
      {loading && <div>Loading...</div>}
      {error && <div className="text-red-500">{error}</div>}
      {!loading && !error && logs.length === 0 && <div>No delete history found.</div>}
      {!loading && !error && logs.length > 0 && (
        <table className="min-w-full border text-sm">
          <thead>
            <tr className="bg-gray-100">
              <th className="border px-2 py-1">Type</th>
              <th className="border px-2 py-1">Name</th>
              <th className="border px-2 py-1">Deleted By</th>
              <th className="border px-2 py-1">Date</th>
              <th className="border px-2 py-1">Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log._id}>
                <td className="border px-2 py-1">{ENTITY_LABELS[log.entityType] || log.entityType}</td>
                <td className="border px-2 py-1">{log.entityName}</td>
                <td className="border px-2 py-1">{log.deletedByName || log.deletedBy}</td>
                <td className="border px-2 py-1">{new Date(log.deletedAt || log.createdAt).toLocaleString()}</td>
                <td className="border px-2 py-1">{log.details?.reason || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
