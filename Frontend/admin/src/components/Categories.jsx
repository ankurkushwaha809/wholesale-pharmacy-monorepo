import React, { useEffect, useState, useMemo } from "react";
import {
    Table, TableBody, TableCaption, TableCell,
    TableHead, TableHeader, TableRow
} from "@/components/ui/table";
import { Pencil, Trash2, Plus, ChevronLeft, ChevronRight } from "lucide-react";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

import { useContextApi } from "../hooks/useContextApi";
import AddCategoryField from "./AddCategoryField";
import AddCategory from "./AddCategory";
import { resolveUploadUrl } from "../lib/baseUrl";

const getCategoryImageUrl = (item) => {
    const img = item?.image;
    if (!img) return null;
    return resolveUploadUrl(img);
};

const bufferToObjectId = (bufferValue) => {
    if (!bufferValue || typeof bufferValue !== "object") return "";

    const numericKeys = Object.keys(bufferValue)
        .map((key) => Number(key))
        .filter((key) => Number.isInteger(key) && key >= 0)
        .sort((left, right) => left - right);

    if (numericKeys.length === 0) return "";

    const bytes = numericKeys.map((key) => Number(bufferValue[key]) || 0);
    if (bytes.length === 0) return "";

    return bytes
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
};

const normalizeCategoryId = (value) => {
    if (!value) return "";
    if (typeof value === "string" || typeof value === "number") return String(value).trim();

    if (typeof value === "object") {
        const nestedId = value?._id ?? value?.id ?? value?.$oid;
        if (typeof nestedId === "string" || typeof nestedId === "number") {
            return String(nestedId).trim();
        }

        const nestedBufferHex = bufferToObjectId(nestedId?.buffer || nestedId);
        if (nestedBufferHex) return nestedBufferHex;

        if (nestedId && typeof nestedId === "object" && typeof nestedId.toString === "function") {
            const nestedText = nestedId.toString();
            if (nestedText && nestedText !== "[object Object]") return String(nestedText).trim();
        }

        const bufferHex = bufferToObjectId(value?.buffer || value?.data || value);
        if (bufferHex) return bufferHex;

        if (typeof value.toString === "function") {
            const text = value.toString();
            if (text && text !== "[object Object]") return String(text).trim();
        }
    }

    return "";
};

export default function Categories() {

    const [open, setOpen] = useState(false);
    const [selectedCategory, setSelectedCategory] = useState(null);
    const [formData, setFormData] = useState({ name: "", description: "", image: "", imageFile: null });
    const [loading, setLoading] = useState(false);
    const [categories, setCategories] = useState([]);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [categoryToDelete, setCategoryToDelete] = useState(null);
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    const { GetCategoryData, updateCategoryWithFormData, DeleteCategory } = useContextApi();

    const totalPages = Math.ceil(categories.length / itemsPerPage);
    const paginatedCategories = useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return categories.slice(start, start + itemsPerPage);
    }, [categories, currentPage]);
    const goToPage = (page) => {
        setCurrentPage(page);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    // ✅ Fetch all categories
    const fetchCategories = async () => {
        try {
            const result = await GetCategoryData();
            console.log("Fetched categories:", result);
            setCategories(result?.data || []);
        } catch (error) {
            console.error("Error fetching categories:", error);
        }
    };

    // ✅ Load once on mount
    useEffect(() => {
        fetchCategories();
    }, []);

    // ✅ When edit button clicked
    const handleEditClick = (item) => {
        const categoryId = normalizeCategoryId(item?._id);
        if (!item || !categoryId) {
            alert("❌ Invalid category data");
            return;
        }
        setSelectedCategory(item);
        setFormData({
            _id: categoryId,
            name: item.name || "",
            description: item.description || "",
            image: item.image || "",
            imageFile: null,
        });
        setOpen(true);
    };

    // ✅ Update category
    const handleUpdateCategory = async () => {

        if (!formData.name.trim() || !formData.description.trim()) {
            alert("❌ Please fill out all required fields.");
            return;
        }

        if (!formData._id) {
            alert("❌ Invalid category ID");
            return;
        }

        const categoryId = String(formData._id || "").trim();

        setLoading(true);
        try {
            const fd = new FormData();
            fd.append("name", formData.name.trim());
            fd.append("description", formData.description.trim());
            if (formData.imageFile) fd.append("image", formData.imageFile);
            
            const res = await updateCategoryWithFormData(categoryId, fd);
            if (res?.success) {
                alert("✅ Category updated successfully!");
                await fetchCategories();
                setOpen(false);
                setSelectedCategory(null);
                setFormData({ name: "", description: "", image: "", imageFile: null });
            } else {
                alert(`❌ Failed to update: ${res?.message || "Unknown error"}`);
            }
        } catch (err) {
            console.error("❌ Error updating category:", err?.message || err);
            alert(`❌ Error: ${err?.message || "Something went wrong"}`);
        } finally {
            setLoading(false);
        }
    };

    const HandleDeleteCategory = async () => {
        if (!categoryToDelete) return;

        // ✅ Ensure ID is always a string
        const categoryId = normalizeCategoryId(categoryToDelete?._id);
        if (!categoryId) {
            alert("❌ Invalid category ID");
            return;
        }

        console.log("Delete category with ID:", categoryId);
        try {
            const res = await DeleteCategory(categoryId);
            console.log("Delete response:", res);

            if (res?.success) {
                alert("✅ Category deleted successfully!");
                await fetchCategories(); // refresh
            } else {
                alert(`❌ Failed to delete category: ${res?.message || "Unknown error"}`);
            }
        } catch (err) {
            console.error("❌ Error deleting category:", err?.message || err);
            alert("❌ Something went wrong while deleting.");
        } finally {
            setDeleteDialogOpen(false); // close dialog
            setCategoryToDelete(null);  // reset
        }
    };

    return (
        <div>
            <h1 className=" mb-4 text-2xl font-bold text-gray-800">
                Add Category
            </h1>
            <div className="w-full">

                {/* ✅ Add Category Button + Modal */}
                <AddCategory onCategoryAdded={fetchCategories} />

                <Table className="rounded-lg border border-gray-200 shadow-md">

                    <TableCaption>List of available categories.</TableCaption>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-20 text-center">S.NO</TableHead>
                            <TableHead>Category Photo</TableHead>
                            <TableHead>Category ID</TableHead>
                            <TableHead>Category Name</TableHead>
                            <TableHead className="text-center">Edit</TableHead>
                            <TableHead className="text-center">Delete</TableHead>
                        </TableRow>
                    </TableHeader>

                    <TableBody>
                        {paginatedCategories.map((item, index) => {
                            const rowId = normalizeCategoryId(item?._id) || `row-${currentPage}-${index}`;

                            return (
                            <TableRow key={rowId} className="hover:bg-gray-50">
                                <TableCell className="text-center font-medium">{(currentPage - 1) * itemsPerPage + index + 1}</TableCell>
                                <TableCell className="flex items-center justify-center">
                                    {getCategoryImageUrl(item) ? (
                                        <img
                                            src={getCategoryImageUrl(item)}
                                            alt={item.name}
                                            className="h-12 w-12 rounded-md border object-cover"

                                        />
                                    ) : (
                                        <div className="h-12 w-12 rounded-md border bg-gray-100 flex items-center justify-center text-gray-400 text-xs">?</div>
                                    )}
                                </TableCell>
                                <TableCell>
                                    <span
                                        className="inline-block max-w-55 truncate rounded-md bg-gray-100 px-3 py-1 text-xs font-mono text-gray-700"
                                        title={normalizeCategoryId(item?._id) || ""}
                                    >
                                        {normalizeCategoryId(item?._id) || "N/A"}
                                    </span>
                                </TableCell>
                                <TableCell>{item.name}</TableCell>

                                <TableCell className="text-center">
                                    <button
                                        onClick={() => handleEditClick(item)}
                                        className="rounded-md p-2 hover:bg-blue-100 transition"
                                    >
                                        <Pencil className="h-5 w-5 text-blue-600" />
                                    </button>
                                </TableCell>

                                <TableCell className="text-center">
                                    <button
                                        onClick={() => {
                                            setCategoryToDelete(item);  // store which one to delete
                                            setDeleteDialogOpen(true);  // open confirmation dialog
                                        }}
                                        className="rounded-md p-2 hover:bg-red-100 transition"
                                    >
                                        <Trash2 className="h-5 w-5 text-red-600" />
                                    </button>
                                </TableCell>
                            </TableRow>
                            );
                        })}
                        {paginatedCategories.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={5} className="text-center py-8 text-gray-500">
                                    No categories found
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>

                {totalPages > 1 && (
                    <div className="flex justify-between items-center px-4 py-3 border-t bg-gray-50 rounded-b-lg">
                        <p className="text-sm text-gray-600">
                            Showing {(currentPage - 1) * itemsPerPage + 1} to {Math.min(currentPage * itemsPerPage, categories.length)} of {categories.length}
                        </p>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => goToPage(currentPage - 1)}
                                disabled={currentPage === 1}
                                className="p-2 border rounded-md hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronLeft size={18} />
                            </button>
                            <span className="text-sm font-medium px-2">
                                Page {currentPage} of {totalPages}
                            </span>
                            <button
                                onClick={() => goToPage(currentPage + 1)}
                                disabled={currentPage === totalPages}
                                className="p-2 border rounded-md hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronRight size={18} />
                            </button>
                        </div>
                    </div>
                )}

                {/* ✅ Edit Dialog */}
                <AlertDialog open={open} onOpenChange={setOpen}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>
                                Update Category{selectedCategory ? `: ${selectedCategory.name}` : ""}
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-gray-600">
                                Modify the details and click Update.
                            </AlertDialogDescription>
                        </AlertDialogHeader>

                        <AddCategoryField formData={formData} setFormData={setFormData} />

                        <AlertDialogFooter>
                            <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleUpdateCategory} disabled={loading}>
                                {loading ? "Updating..." : "Update"}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>

            </div>


            {/* ✅ Delete Confirmation Dialog */}
            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Category</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete{" "}
                            <span className="font-semibold text-red-600">
                                {categoryToDelete?.name}
                            </span>
                            ? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={HandleDeleteCategory}
                            disabled={loading}
                            className="bg-red-600 text-white hover:bg-red-700"
                        >
                            {loading ? "Deleting..." : "Delete"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
