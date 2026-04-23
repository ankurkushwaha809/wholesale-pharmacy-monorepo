import React, { useEffect, useState, useRef } from "react";
import { X, Upload, FileSpreadsheet, Download } from "lucide-react";
import * as XLSX from "xlsx";
import { useContextApi } from "../hooks/useContextApi";


// Unified product fields for template and validation (keep in sync with AddProductModal and backend Product model)
const PRODUCT_FIELDS = [
  { label: "Product Name", key: "productName", required: true },
  { label: "MRP", key: "mrp", required: true },
  { label: "Selling Price", key: "sellingPrice", required: true },
  { label: "Weight (kg)", key: "weight", required: true },
  { label: "Composition", key: "composition" },
  { label: "Ingredients", key: "ingredients" },
  { label: "Key Uses", key: "keyUses" },
  { label: "Safety Information", key: "safetyInformation" },
  { label: "Packing", key: "packing" },
  { label: "Pack Size", key: "packSize" },
  { label: "Discount %", key: "discountPercent" },
  { label: "GST Mode", key: "gstMode" },
  { label: "GST %", key: "gstPercent" },
  { label: "Category", key: "categoryName", required: true },
  { label: "Brand", key: "brandName" },
  { label: "Manufacturer", key: "manufacturer" },
  { label: "HSN Code", key: "hsnCode" },
  { label: "Batch Number", key: "batchNumber" },
  { label: "Expiry Date", key: "expiryDate" },
  { label: "Stock Qty", key: "stockQuantity" },
  { label: "Min Stock", key: "minStockLevel" },
  { label: "Min Order", key: "minOrderQty" },
  { label: "Active", key: "isActive" },
  { label: "Prescription Required", key: "prescriptionRequired" },
];

const BulkUploadModal = ({ onClose, onSuccess }) => {
  const { bulkImportProducts, GetCategoryData, getBrands } = useContextApi();
  const [loading, setLoading] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [parseError, setParseError] = useState(null);
  const [validationErrors, setValidationErrors] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const inputRef = useRef(null);

  const normalizeText = (value) => String(value || "").trim().toLowerCase();

  const extractList = (response) => {
    if (Array.isArray(response)) return response;
    if (response && Array.isArray(response.data)) return response.data;
    return [];
  };

  const getRowValue = (row, keys) => {
    for (const key of keys) {
      if (row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== "") {
        return row[key];
      }
    }
    return "";
  };

  useEffect(() => {
    let active = true;

    const loadCatalogs = async () => {
      try {
        const [categoryRes, brandRes] = await Promise.all([
          GetCategoryData(),
          getBrands(),
        ]);

        if (!active) return;

        setCategories(extractList(categoryRes));
        setBrands(extractList(brandRes));
      } catch (error) {
        if (!active) return;
        setParseError(error.response?.data?.message || error.message || "Failed to load category and brand lists");
        setCategories([]);
        setBrands([]);
      } finally {
        if (active) setCatalogLoading(false);
      }
    };

    loadCatalogs();

    return () => {
      active = false;
    };
  }, [GetCategoryData, getBrands]);

  const validateRows = (rows) => {
    const categoryNames = new Set(categories.map((category) => normalizeText(category?.name)));
    const brandNames = new Set(brands.map((brand) => normalizeText(brand?.name)));
    const errors = [];

    rows.forEach((row, index) => {
      const rowNumber = index + 1;
      const rawCategory = getRowValue(row, ["Category", "category", "categoryName", "Category Name"]);
      const rawBrand = getRowValue(row, ["Brand", "brand", "brandName", "Brand Name"]);
      const categoryName = normalizeText(rawCategory);
      const brandName = normalizeText(rawBrand);

      if (!categoryName) {
        errors.push(`Row ${rowNumber}: Category is required.`);
      } else if (!categoryNames.has(categoryName)) {
        errors.push(`Row ${rowNumber}: Category "${rawCategory}" does not match any existing category.`);
      }

      if (rawBrand && !brandNames.has(brandName)) {
        errors.push(`Row ${rowNumber}: Brand "${rawBrand}" does not match any existing brand.`);
      }
    });

    return errors;
  };

  const clearMessages = () => {
    setParseError(null);
    setValidationErrors([]);
  };

  const downloadTemplate = () => {
    const headers = PRODUCT_FIELDS.map(f => f.label);
    const exampleRow = PRODUCT_FIELDS.map(f => {
      switch (f.key) {
        case "productName": return "Example Product";
        case "mrp": return 100;
        case "sellingPrice": return 80;
        case "weight": return 0.5;
        case "composition": return "Paracetamol 500mg";
        case "ingredients": return "Paracetamol";
        case "keyUses": return "Fever, Pain";
        case "safetyInformation": return "Keep away from children";
        case "packing": return "10 tabs, 1 pouch, Strip of 15";
        case "packSize": return "10";
        case "discountPercent": return 20;
        case "gstMode": return "exclude";
        case "gstPercent": return 12;
        case "categoryName": return "Medicines";
        case "brandName": return "BrandX";
        case "manufacturer": return "ABC Pharma";
        case "hsnCode": return "3004";
        case "batchNumber": return "BATCH001";
        case "expiryDate": return "2025-12-31";
        case "stockQuantity": return 100;
        case "minStockLevel": return 10;
        case "minOrderQty": return 1;
        case "isActive": return "true";
        case "prescriptionRequired": return "false";
        default: return "";
      }
    });
    const ws = XLSX.utils.aoa_to_sheet([
      headers,
      exampleRow,
      PRODUCT_FIELDS.map(() => ""),
    ]);
    ws["!cols"] = headers.map(() => ({ wch: 18 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Products");
    XLSX.writeFile(wb, "product_bulk_template.xlsx");
  };

  const parseExcel = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: "array" });
          const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
          const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: "" });
          if (rows.length < 2) {
            reject(new Error("Excel must have at least a header row and one data row"));
            return;
          }
          const headers = rows[0].map((h) => String(h || "").trim());
          const products = [];
          for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            const obj = {};
            headers.forEach((h, j) => {
              const val = row[j];
              if (val !== undefined && val !== null && String(val).trim() !== "") {
                obj[h] = val;
              }
            });
            if (Object.keys(obj).length > 0) {
              products.push(obj);
            }
          }
          resolve(products);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsArrayBuffer(file);
    });
  };

  const handleFileChange = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    clearMessages();
    setResult(null);
    setFile(f);

    try {
      await parseExcel(f);
    } catch (err) {
      setParseError(err.message || "Invalid Excel file");
    }
    e.target.value = "";
  };

  const handleSubmit = async () => {
    if (!file) {
      alert("Please select an Excel file first.");
      return;
    }
    if (catalogLoading) {
      setParseError("Please wait while category and brand data is loading.");
      return;
    }
    setLoading(true);
    setResult(null);
    clearMessages();
    try {
      const products = await parseExcel(file);
      if (products.length === 0) {
        setParseError("No valid product rows found in the file.");
        return;
      }

      const rowErrors = validateRows(products);
      if (rowErrors.length > 0) {
        setParseError("Bulk upload blocked. Fix the issues below and try again.");
        setValidationErrors(rowErrors);
        return;
      }

      const res = await bulkImportProducts(products);
      setResult(res);
      if (res.created > 0 && onSuccess) onSuccess();
    } catch (err) {
      const responseData = err.response?.data || {};
      const details = [];

      if (Array.isArray(responseData.missingCategories) && responseData.missingCategories.length > 0) {
        details.push(`Missing categories: ${responseData.missingCategories.join(", ")}`);
      }
      if (Array.isArray(responseData.missingBrands) && responseData.missingBrands.length > 0) {
        details.push(`Missing brands: ${responseData.missingBrands.join(", ")}`);
      }

      setParseError(responseData.message || err.message || "Upload failed");
      setValidationErrors(details);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFile(null);
    setResult(null);
    setParseError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg">
        <div className="flex justify-between items-center p-4 border-b">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <FileSpreadsheet size={22} />
            Bulk Upload Products
          </h2>
          <button onClick={handleClose} className="text-gray-500 hover:text-gray-700">
            <X size={24} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-gray-600">
            Upload an Excel (.xlsx) file with product data. Download the template below for the correct format.
          </p>

          <button
            onClick={downloadTemplate}
            className="flex items-center gap-2 w-full justify-center py-2 px-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-blue-400 hover:bg-blue-50 transition text-gray-700"
          >
            <Download size={18} />
            Download Excel Template
          </button>

          <div
            onClick={() => inputRef.current?.click()}
            className="flex flex-col items-center justify-center py-8 px-4 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition"
          >
            <Upload size={40} className="text-gray-400 mb-2" />
            <p className="text-sm font-medium text-gray-700">
              {file ? file.name : "Click to select Excel file"}
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {parseError && (
            <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm space-y-2">
              <p className="font-semibold">{parseError}</p>
              {validationErrors.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-xs leading-5">
                  {validationErrors.map((message, index) => (
                    <li key={`${message}-${index}`}>{message}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {result && (
            <div className="p-3 rounded-lg bg-green-50 text-green-800 text-sm space-y-1">
              <p className="font-semibold">Import complete</p>
              <p>Created: {result.created} | Failed: {result.failed} | Total: {result.total}</p>
              {result.errors?.length > 0 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-red-600">View errors</summary>
                  <ul className="mt-1 text-xs space-y-0.5 max-h-24 overflow-y-auto">
                    {result.errors.slice(0, 10).map((e, i) => (
                      <li key={i}>Row {e.row}: {e.message}</li>
                    ))}
                    {result.errors.length > 10 && (
                      <li>... and {result.errors.length - 10} more</li>
                    )}
                  </ul>
                </details>
              )}
            </div>
          )}
        </div>

        <div className="p-4 border-t flex justify-end gap-3 bg-gray-50 rounded-b-xl">
          <button onClick={handleClose} className="px-4 py-2 border rounded-lg text-gray-700 hover:bg-gray-100">
            Close
          </button>
          <button
            onClick={handleSubmit}
            disabled={loading || !file || catalogLoading}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {loading ? (
              <>
                <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                Uploading...
              </>
            ) : catalogLoading ? (
              <>
                <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                Loading...
              </>
            ) : (
              <>
                <Upload size={18} />
                Upload & Import
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default BulkUploadModal;
