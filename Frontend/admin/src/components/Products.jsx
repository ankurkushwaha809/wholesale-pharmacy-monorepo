import React, { useEffect, useMemo, useRef, useState } from "react";
import AddProductModal from "./AddProductModal";
import BulkUploadModal from "./BulkUploadModal";
import {
  Plus,
  Search,
  Upload,
  TrendingUp,
  Package,
  ShoppingCart,
  AlertTriangle,
  XCircle,
  Filter,
  Edit,
  Trash2,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { useContextApi } from "../hooks/useContextApi";
import { resolveUploadUrl } from "../lib/baseUrl";

const getProductImageUrl = (p) => {
  const imgs = p?.productImages || p?.images || [];
  const first = Array.isArray(imgs) ? imgs[0] : null;
  if (!first) return null;
  return resolveUploadUrl(first);
};

const getProductDisplayName = (p) => {
  const direct = String(p?.productName || p?.name || "").trim();
  if (direct) return direct;

  const brand = String(p?.brand?.name || p?.brand || "").trim();
  const batch = String(p?.batchNumber || "").trim();
  if (brand || batch) return [brand, batch ? `Batch ${batch}` : ""].filter(Boolean).join(" - ");

  const code = String(p?._id || p?.id || p?.sku || "").trim();
  return code ? `Product #${code.slice(-6)}` : "Unknown Product";
};

const bufferToObjectId = (bufferValue) => {
  if (!bufferValue || typeof bufferValue !== "object") return "";

  const numericKeys = Object.keys(bufferValue)
    .map((key) => Number(key))
    .filter((key) => Number.isInteger(key) && key >= 0)
    .sort((left, right) => left - right);

  if (numericKeys.length === 0) return "";

  return numericKeys
    .map((key) => Number(bufferValue[key]) || 0)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
};

const normalizeObjectId = (value) => {
  if (!value) return "";
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  if (typeof value === "object") {
    const nestedId = value?._id ?? value?.id ?? value?.$oid;
    if (typeof nestedId === "string" || typeof nestedId === "number") {
      return String(nestedId).trim();
    }

    const nestedBufferHex = bufferToObjectId(nestedId?.buffer || nestedId);
    if (nestedBufferHex) return nestedBufferHex;

    const bufferHex = bufferToObjectId(value?.buffer || value?.data || value);
    if (bufferHex) return bufferHex;

    if (typeof value.toString === "function") {
      const text = value.toString();
      if (text && text !== "[object Object]") return String(text).trim();
    }
  }
  return "";
};

const Products = () => {
  const { getProducts, GetCategoryData, deleteProducts, updateProducts } = useContextApi();

  const [editProductId, setEditProductId] = useState(null);
  const [editProduct, setEditProduct] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState({ active: true, inactive: true });
  const [selectedProductIds, setSelectedProductIds] = useState([]);
  const [openAddModal, setOpenAddModal] = useState(false);
  const [openBulkModal, setOpenBulkModal] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;
  const [deleteId, setDeleteId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isApplyingVisibility, setIsApplyingVisibility] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [loading, setLoading] = useState(true); // Loading placeholder

  /* ================= FETCH PRODUCTS ================= */
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const prodRes = await getProducts();
        setProducts(Array.isArray(prodRes) ? prodRes : []);
        const catRes = await GetCategoryData();
        setCategories(catRes?.data || []);
      } catch (error) {
        console.error("Error loading products or categories:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ================= DELETE ================= */
  const handleDelete = async () => {
    const normalizedDeleteId = normalizeObjectId(deleteId);
    if (!normalizedDeleteId) return;
    setIsDeleting(true);
    try {
      await deleteProducts(normalizedDeleteId);
      setProducts((prev) =>
        prev.map((p) =>
          normalizeObjectId(p?._id || p?.id) === normalizedDeleteId
            ? { ...p, isActive: false }
            : p
        )
      );
      setSelectedProductIds((prev) => prev.filter((id) => id !== normalizedDeleteId));
      setDeleteId(null);
    } catch (error) {
      alert("Failed to delete product.");
      console.error(error);
    } finally {
      setIsDeleting(false);
    }
  };

  /* ================= FILTER & PAGINATION ================= */
  const isProductActive = (product) => {
    const value = product?.isActive;
    if (typeof value === "boolean") return value;
    return String(value).toLowerCase() === "true";
  };

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesSearch = (p.productName || p.name || "").toLowerCase().includes(search.toLowerCase());
      if (!matchesSearch) return false;

      const active = isProductActive(p);
      if (active && visibilityFilter.active) return true;
      if (!active && visibilityFilter.inactive) return true;
      return false;
    });
  }, [products, search, visibilityFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / itemsPerPage));
  const paginatedProducts = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredProducts.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredProducts, currentPage]);

  const visibleProductIds = useMemo(
    () => paginatedProducts.map((p) => normalizeObjectId(p?._id || p?.id)).filter(Boolean),
    [paginatedProducts]
  );

  const areAllVisibleSelected =
    visibleProductIds.length > 0 && visibleProductIds.every((id) => selectedProductIds.includes(id));
  const someVisibleSelected =
    visibleProductIds.some((id) => selectedProductIds.includes(id)) && !areAllVisibleSelected;
  const selectAllVisibleRef = useRef(null);

  const isAllVisibilitySelected = visibilityFilter.active && visibilityFilter.inactive;
  const currentVisibilityMode = isAllVisibilitySelected
    ? "all"
    : visibilityFilter.active
    ? "active"
    : visibilityFilter.inactive
    ? "inactive"
    : "none";

  const handleVisibilityTab = (type) => {
    if (type === "all") {
      setVisibilityFilter({ active: true, inactive: true });
      setSelectedProductIds([]);
      return;
    }
    if (type === "active") {
      setVisibilityFilter({ active: true, inactive: false });
      setSelectedProductIds([]);
      return;
    }
    setVisibilityFilter({ active: false, inactive: true });
    setSelectedProductIds([]);
  };

  const handleToggleSelectAllProducts = (checked) => {
    if (checked) {
      setSelectedProductIds((prev) => [...new Set([...prev, ...visibleProductIds])]);
      return;
    }

    setSelectedProductIds((prev) => prev.filter((id) => !visibleProductIds.includes(id)));
  };

  const handleToggleProductSelection = (productId, checked) => {
    if (!productId) return;
    if (checked) {
      setSelectedProductIds((prev) => (prev.includes(productId) ? prev : [...prev, productId]));
      return;
    }
    setSelectedProductIds((prev) => prev.filter((id) => id !== productId));
  };

  const refreshProducts = async () => {
    const data = await getProducts();
    setProducts(Array.isArray(data) ? data : []);
  };

  const buildVisibilityPayload = (product, nextActive) => ({
    _id: normalizeObjectId(product?._id || product?.id),
    productName: String(product?.productName || product?.name || "").trim(),
    mrp: Number(product?.mrp ?? 0),
    sellingPrice: Number(product?.sellingPrice ?? product?.price ?? product?.finalSellingPrice ?? 0),
    weight: Number(product?.weight ?? 0),
    category: normalizeObjectId(product?.category?._id || product?.category),
    brand: normalizeObjectId(product?.brand?._id || product?.brand),
    discountPercent: Number(product?.discountPercent ?? 0),
    gstPercent: Number(product?.gstPercent ?? 0),
    gstMode: String(product?.gstMode || "exclude"),
    composition: product?.composition || "",
    ingredients: product?.ingredients || "",
    keyUses: product?.keyUses || "",
    safetyInformation: product?.safetyInformation || "",
    manufacturer: product?.manufacturer || "",
    hsnCode: product?.hsnCode || "",
    batchNumber: product?.batchNumber || "",
    expiryDate: product?.expiryDate ? new Date(product.expiryDate).toISOString() : "",
    stockQuantity: Number(product?.stockQuantity ?? product?.stock ?? 0),
    minStockLevel: Number(product?.minStockLevel ?? 0),
    minOrderQty: Number(product?.minOrderQty ?? 1),
    prescriptionRequired: Boolean(product?.prescriptionRequired ?? product?.isPrescriptionRequired ?? false),
    packing: product?.packing || "",
    packSize: product?.packSize || "",
    isActive: Boolean(nextActive),
  });

  const handleApplyVisibility = async (nextActive) => {
    if (selectedProductIds.length === 0) {
      alert("Please select at least one product.");
      return;
    }

    setIsApplyingVisibility(true);
    try {
      const selectedProducts = products.filter((p) => selectedProductIds.includes(normalizeObjectId(p?._id || p?.id)));

      for (const product of selectedProducts) {
        const payload = buildVisibilityPayload(product, nextActive);
        if (!payload._id || !payload.productName || !payload.category || !payload.brand || payload.weight <= 0) {
          throw new Error("Some selected products are missing required fields (name/category/brand/weight).");
        }
        await updateProducts(payload);
      }

      await refreshProducts();
      setSelectedProductIds([]);
    } catch (error) {
      alert(error?.response?.data?.message || error?.message || "Failed to update selected products");
      console.error("Bulk visibility update error:", error);
    } finally {
      setIsApplyingVisibility(false);
    }
  };

  const handleBulkDeleteSelected = async () => {
    if (selectedProductIds.length === 0) {
      alert("Please select at least one product.");
      return;
    }

    const selectedProducts = products.filter((p) =>
      selectedProductIds.includes(normalizeObjectId(p?._id || p?.id))
    );
    const activeSelectedProducts = selectedProducts.filter((p) => isProductActive(p));

    if (activeSelectedProducts.length === 0) {
      alert("Selected products are already inactive.");
      return;
    }

    const confirmed = window.confirm(
      `Deactivate ${activeSelectedProducts.length} selected product(s)? They will move to Inactive products.`
    );
    if (!confirmed) return;

    setIsBulkDeleting(true);
    try {
      const deletionResults = await Promise.allSettled(
        activeSelectedProducts.map((product) =>
          deleteProducts(normalizeObjectId(product?._id || product?.id))
        )
      );

      const failedCount = deletionResults.filter((result) => result.status === "rejected").length;
      await refreshProducts();
      setSelectedProductIds([]);

      if (failedCount > 0) {
        alert(`Deactivated ${activeSelectedProducts.length - failedCount} product(s). ${failedCount} failed.`);
      }
    } catch (error) {
      alert(error?.response?.data?.message || error?.message || "Failed to delete selected products");
      console.error("Bulk delete error:", error);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  useEffect(() => {
    const allProductIds = new Set(
      products.map((p) => normalizeObjectId(p?._id || p?.id)).filter(Boolean)
    );
    setSelectedProductIds((prev) => prev.filter((id) => allProductIds.has(id)));
  }, [products]);

  useEffect(() => {
    if (!selectAllVisibleRef.current) return;
    selectAllVisibleRef.current.indeterminate = someVisibleSelected;
  }, [someVisibleSelected]);

  useEffect(() => setCurrentPage(1), [search, visibilityFilter]);
  const goToPage = (page) => setCurrentPage(Math.min(Math.max(page, 1), totalPages));

  /* ================= STATS ================= */
  const totalProducts = products.length;
  const stockVal = (p) => p.stockQuantity ?? p.stock ?? 0;
  const minStockVal = (p) => p.minStockLevel ?? 5;
  
  // Get status and message for product
  const getStockStatus = (p) => {
    const stock = stockVal(p);
    const minStock = minStockVal(p);
    if (stock === 0) return { status: "Out of Stock", message: "Immediate restock required" };
    if (stock <= minStock) return { status: stock === minStock ? "At Minimum" : "Low Stock", message: stock === minStock ? `Minimum stock reached (${minStock})` : `Stock is ${minStock - stock} units below minimum` };
    return { status: "In Stock", message: "Stock level is healthy" };
  };
  
  const inStock = products.filter((p) => getStockStatus(p).status === "In Stock").length;
  const lowStock = products.filter((p) => {
    const s = getStockStatus(p).status;
    return s === "At Minimum" || s === "Low Stock";
  }).length;
  const outStock = products.filter((p) => getStockStatus(p).status === "Out of Stock").length;

  /* ================= EDIT ================= */
  const handleEditClick = (product) => {
    const id = normalizeObjectId(product?._id || product?.id);
    setEditProductId(id);
    setEditProduct(product);
    setOpenAddModal(true);
  };

  return (
    <div className="p-6 bg-gray-50 min-h-screen">

      {/* ================= HEADER ================= */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Product & Inventory Management</h1>
          <p className="text-gray-500 mt-1">Manage products, stock levels, and categories</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button className="flex items-center gap-2 px-4 py-2 border rounded-lg bg-white hover:bg-gray-100">
            <TrendingUp size={18} /> Conversion Analytics
          </button>
          <button onClick={() => setOpenBulkModal(true)} className="flex items-center gap-2 px-4 py-2 border rounded-lg bg-white hover:bg-gray-100">
            <Upload size={18} /> Bulk Upload
          </button>
          <button onClick={() => { setEditProductId(null); setOpenAddModal(true); }} className="flex items-center gap-2 px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800">
            <Plus size={18} /> Add Product
          </button>
        </div>
      </div>

      {/* ================= STATS ================= */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <StatCard title="Total Products" value={totalProducts} icon={<Package size={22} />} />
        <StatCard title="In Stock" value={inStock} icon={<ShoppingCart size={22} />} color="green" />
        <StatCard title="Low Stock" value={lowStock} icon={<AlertTriangle size={22} />} color="orange" />
        <StatCard title="Out of Stock" value={outStock} icon={<XCircle size={22} />} color="red" />
      </div>

      {/* ================= MAIN TABLE ================= */}
      <div className="bg-white rounded-xl shadow-sm p-5">

        {/* Search + Filter */}
        <div className="flex flex-col md:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search size={18} className="absolute top-3 left-3 text-gray-400" />
            <input type="text" placeholder="Search products..." value={search} onChange={e => setSearch(e.target.value)} className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400" />
          </div>
          <div className="flex flex-wrap items-center gap-3 px-4 py-2 border rounded-lg bg-white">
            <div className="flex items-center gap-2 text-gray-600 mr-1">
              <Filter size={18} />
              <span className="text-sm font-medium">Visibility</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleVisibilityTab("all")}
                className={`px-3 py-1.5 rounded-full text-sm font-medium border transition ${isAllVisibilitySelected ? "bg-blue-50 text-blue-700 border-blue-300" : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"}`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => handleVisibilityTab("active")}
                className={`px-3 py-1.5 rounded-full text-sm font-medium border transition ${visibilityFilter.active && !visibilityFilter.inactive ? "bg-blue-50 text-blue-700 border-blue-300" : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"}`}
              >
                Active Only
              </button>
              <button
                type="button"
                onClick={() => handleVisibilityTab("inactive")}
                className={`px-3 py-1.5 rounded-full text-sm font-medium border transition ${!visibilityFilter.active && visibilityFilter.inactive ? "bg-blue-50 text-blue-700 border-blue-300" : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"}`}
              >
                Inactive Only
              </button>
            </div>

          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
            <input
              ref={selectAllVisibleRef}
              type="checkbox"
              checked={areAllVisibleSelected}
              onChange={(e) => handleToggleSelectAllProducts(e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded"
            />
            Select All Visible Products
          </label>

          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-600">Selected (current tab): {selectedProductIds.length}</span>
            {currentVisibilityMode !== "active" && (
              <button
                type="button"
                onClick={() => handleApplyVisibility(true)}
                disabled={isApplyingVisibility || selectedProductIds.length === 0}
                className="px-3 py-1.5 text-sm rounded-md border border-green-300 text-green-700 bg-green-50 hover:bg-green-100 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isApplyingVisibility ? "Applying..." : "Set Active"}
              </button>
            )}
            {currentVisibilityMode !== "inactive" && (
              <button
                type="button"
                onClick={() => handleApplyVisibility(false)}
                disabled={isApplyingVisibility || selectedProductIds.length === 0}
                className="px-3 py-1.5 text-sm rounded-md border border-red-300 text-red-700 bg-red-50 hover:bg-red-100 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isApplyingVisibility ? "Applying..." : "Set Inactive"}
              </button>
            )}
            <button
              type="button"
              onClick={handleBulkDeleteSelected}
              disabled={isBulkDeleting || selectedProductIds.length === 0 || isApplyingVisibility}
              className="px-3 py-1.5 text-sm rounded-md border border-red-300 text-red-700 bg-red-50 hover:bg-red-100 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isBulkDeleting ? "Deleting..." : "Delete Selected"}
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b text-gray-600">
              <tr>
                <th className="text-left py-3 w-10">Select</th>
                <th className="text-left py-3 w-12">Image</th>
                <th className="text-left py-3">Name</th>
                <th className="text-left py-3">Category</th>
                <th className="text-left py-3">MRP</th>
                <th className="text-left py-3">Final Price</th>
                <th className="text-left py-3">Weight</th>
                <th className="text-left py-3">GST</th>
                <th className="text-left py-3">Stock</th>
                <th className="text-left py-3">Batch</th>
                <th className="text-left py-3">Status</th>
                <th className="text-left py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx}>
                  {Array.from({ length: 12 }).map((__, cidx) => (
                    <td key={cidx} className="py-3">
                      <div className="h-4 bg-gray-200 rounded animate-pulse w-full"></div>
                    </td>
                  ))}
                </tr>
              ))}

              {!loading && paginatedProducts.length === 0 && (
                <tr>
                  <td colSpan={12} className="text-center py-8 text-gray-500">No products found</td>
                </tr>
              )}

              {!loading && paginatedProducts.map((p) => {
                const productId = normalizeObjectId(p._id || p.id);
                const isSelected = selectedProductIds.includes(productId);
                const stock = p.stockQuantity ?? p.stock ?? 0;
                const minStock = p.minStockLevel ?? 5;
                const price = p.finalSellingPrice ?? p.price ?? p.sellingPrice;
                const gstPercent = Number(p.gstPercent || 0);
                const gstMode = p.gstMode || "exclude";
                const { status, message } = getStockStatus(p);

                return (
                  <tr key={productId} className="border-b hover:bg-gray-50">
                    <td className="py-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => handleToggleProductSelection(productId, e.target.checked)}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                    </td>
                    <td className="py-3">
                      {getProductImageUrl(p) ? (
                        <img
                          src={getProductImageUrl(p)}
                          alt={p.productName || p.name}
                          className="h-10 w-10 rounded object-cover border"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40'><rect width='100%25' height='100%25' fill='%23f3f4f6'/><text x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%239ca3af' font-size='16'>?</text></svg>";
                          }}
                        />
                      ) : (
                        <div className="h-10 w-10 rounded border bg-gray-100 flex items-center justify-center text-gray-400 text-xs">?</div>
                      )}
                    </td>
                    <td className="py-3 font-medium">{getProductDisplayName(p)}</td>
                    <td className="py-3">{typeof p.category === "object" ? p.category?.name : p.category || "-"}</td>
                    <td className="py-3">₹{p.mrp ?? "-"}</td>
                    <td className="py-3 font-semibold">₹{price ?? "-"}</td>
                    <td className="py-3">{Number(p.weight) > 0 ? `${Number(p.weight).toFixed(2)} kg` : "-"}</td>
                    <td className="py-3">{gstPercent}% ({gstMode})</td>
                    <td className="py-3" title={`Min: ${minStock}`}>{stock}</td>
                    <td className="py-3">{p.batchNumber}</td>
                    <td className="py-3"><StatusBadge status={status} message={message} minStock={minStock} stock={stock} /></td>
                    <td className="py-3 flex gap-2">
                      <button onClick={() => handleEditClick(p)} className="text-blue-600 hover:text-blue-800"><Edit size={16} /></button>
                      <button onClick={() => setDeleteId(productId)} className="text-red-600 hover:text-red-800"><Trash2 size={16} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-4 border-t flex flex-col md:flex-row justify-between items-center gap-4 bg-gray-50 mt-4 rounded-lg">
          <p className="text-sm text-gray-600">
            Showing {(currentPage - 1) * itemsPerPage + 1} to {Math.min(currentPage * itemsPerPage, filteredProducts.length)} of {filteredProducts.length} products
          </p>
          <div className="flex items-center gap-2">
            <button onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1} className="p-2 border rounded-md bg-white hover:bg-gray-100 disabled:opacity-50"> <ChevronLeft size={18} /> </button>
            {[...Array(totalPages)].map((_, i) => {
              const pageNum = i + 1;
              if (pageNum === 1 || pageNum === totalPages || (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)) {
                return <button key={i} onClick={() => goToPage(pageNum)} className={`px-3.5 py-1.5 rounded-md text-sm font-medium ${currentPage === pageNum ? "bg-blue-600 text-white" : "bg-white border hover:bg-gray-100 text-gray-700"}`}>{pageNum}</button>;
              } else if (pageNum === currentPage - 2 || pageNum === currentPage + 2) {
                return <span key={i} className="px-1 text-gray-400">...</span>;
              }
              return null;
            })}
            <button onClick={() => goToPage(currentPage + 1)} disabled={currentPage === totalPages} className="p-2 border rounded-md bg-white hover:bg-gray-100 disabled:opacity-50"> <ChevronRight size={18} /> </button>
          </div>
        </div>

      </div>

      {/* Modals */}
      {openAddModal && (
        <AddProductModal 
          productId={editProductId} 
          product={editProduct} 
          onClose={() => { 
            setOpenAddModal(false); 
            setEditProductId(null); 
            setEditProduct(null); 
          }} 
          onSuccess={async () => { 
            try { 
              await refreshProducts(); 
            } catch (err) { 
              console.error("Error refreshing products:", err); 
            } 
          }} 
        />
      )}
      {openBulkModal && (
        <BulkUploadModal 
          onClose={() => setOpenBulkModal(false)} 
          onSuccess={async () => { 
            try { 
              await refreshProducts(); 
            } catch (err) { 
              console.error("Error refreshing products:", err); 
            } 
          }} 
        />
      )}

      {/* Delete Confirmation */}
      {deleteId && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm w-full shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3 text-red-600 mb-4">
              <AlertTriangle size={24} />
              <h3 className="text-lg font-bold">Delete Product?</h3>
            </div>
            <p className="text-gray-600 mb-6">Are you sure you want to delete this product? This action cannot be undone.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteId(null)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-medium" disabled={isDeleting}>No, Cancel</button>
              <button onClick={handleDelete} className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium flex items-center gap-2" disabled={isDeleting}>{isDeleting ? "Deleting..." : "Yes, Delete"}</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default Products;

/* ================= STAT CARD ================= */
const StatCard = ({ title, value, icon, color }) => {
  const colors = { green: "text-green-600", orange: "text-orange-500", red: "text-red-600" };
  return (
    <div className="bg-white p-5 rounded-xl shadow-sm flex justify-between items-center">
      <div>
        <p className="text-gray-500 text-sm">{title}</p>
        <h2 className="text-3xl font-bold mt-1">{value}</h2>
      </div>
      <div className={`${colors[color] || "text-gray-500"}`}>{icon}</div>
    </div>
  );
};

/* ================= STATUS BADGE ================= */
const StatusBadge = ({ status, message, minStock, stock }) => {
  const map = { "In Stock": "bg-green-100 text-green-700 hover:bg-green-200", "At Minimum": "bg-yellow-100 text-yellow-700 hover:bg-yellow-200", "Low Stock": "bg-orange-100 text-orange-700 hover:bg-orange-200", "Out of Stock": "bg-red-100 text-red-700 hover:bg-red-200" };
  return <span className={`px-3 py-1 text-xs rounded-full font-medium cursor-help transition-colors ${map[status]}`} title={`${message}${minStock ? ` (Min: ${minStock})` : ''}`}>{status}</span>;
};
