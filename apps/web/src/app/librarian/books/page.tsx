"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Plus, Search, CopyPlus, Eye, X, Loader2, ScanBarcode, Trash2 } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface BookItem {
  id: string;
  catalogCode: string;
  title: string;
  isbn13?: string;
  edition?: string;
  authors: Array<{ author: { name: string } }>;
  department?: { code: string; name: string };
  inventory: {
    totalCopies: number;
    availableCopies: number;
    issuedCopies: number;
    reservedCopies: number;
  };
}

interface MetadataAll {
  departments: Array<{ id: string; code: string; name: string }>;
  authors: Array<{ id: string; name: string }>;
  publishers: Array<{ id: string; name: string }>;
  categories: Array<{ id: string; name: string }>;
  branches: Array<{
    id: string;
    name: string;
    shelves: Array<{ id: string; code: string; rackNumber: string }>;
  }>;
}

interface BookDetailCopy {
  id: string;
  copyCode: string;
  status: string;
  condition: string;
  shelf?: { code: string; rackNumber: string } | null;
}

export default function LibrarianBooksPage() {
  const [books, setBooks] = useState<BookItem[]>([]);
  const [meta, setMeta] = useState<MetadataAll | null>(null);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  // Modals
  const [showAddBook, setShowAddBook] = useState(false);
  const [addCopiesTarget, setAddCopiesTarget] = useState<BookItem | null>(null);
  const [inspectCopies, setInspectCopies] = useState<{
    title: string;
    copies: BookDetailCopy[];
  } | null>(null);

  // Add Book Form State
  const [title, setTitle] = useState("");
  const [isbn13, setIsbn13] = useState("");
  const [edition, setEdition] = useState("");
  const [authorId, setAuthorId] = useState("");
  const [newAuthorName, setNewAuthorName] = useState("");
  const [publisherId, setPublisherId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [shelfId, setShelfId] = useState("");
  const [initialQty, setInitialQty] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add Copies State
  const [copyQty, setCopyQty] = useState(1);

  const handleDeleteBook = async (book: BookItem) => {
    const confirmed = window.confirm(
      `Remove "${book.title}" (${book.catalogCode}) from the active library inventory?\n\nBooks with currently issued or reserved copies cannot be removed. Historical records will be preserved.`
    );
    if (!confirmed) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/books/${book.id}`, { method: "DELETE" });
      await loadBooks();
    } catch (err) {
      window.alert(
        err instanceof Error ? err.message : "Could not delete book from inventory."
      );
    }
  };

  const loadMetadata = useCallback(async () => {
    const res = await apiFetch<MetadataAll>("/metadata/all");
    setMeta(res.data);
    if (res.data.branches[0]) {
      setBranchId(res.data.branches[0].id);
      if (res.data.branches[0].shelves[0]) {
        setShelfId(res.data.branches[0].shelves[0].id);
      }
    }
  }, []);

  const loadBooks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      const res = await apiFetch<BookItem[]>(`/books?${params.toString()}`);
      setBooks(res.data);
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    loadMetadata().catch(() => {});
  }, [loadMetadata]);

  useEffect(() => {
    const t = setTimeout(loadBooks, 250);
    return () => clearTimeout(t);
  }, [loadBooks]);

  const handleCreateBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      let resolvedAuthorId = authorId;
      if (!resolvedAuthorId && newAuthorName.trim()) {
        const aRes = await apiFetch<{ id: string }>("/metadata/authors", {
          method: "POST",
          body: JSON.stringify({ name: newAuthorName.trim() }),
        });
        resolvedAuthorId = aRes.data.id;
      }
      if (!resolvedAuthorId) {
        throw new Error("Please select an author or enter a new author name.");
      }

      await apiFetch("/books", {
        method: "POST",
        body: JSON.stringify({
          title,
          isbn13: isbn13 || undefined,
          edition: edition || undefined,
          authorIds: [resolvedAuthorId],
          categoryIds: categoryId ? [categoryId] : [],
          publisherId: publisherId || undefined,
          departmentId: departmentId || undefined,
          defaultShelfId: shelfId || undefined,
          initialCopies: {
            quantity: Number(initialQty),
            branchId,
            shelfId: shelfId || undefined,
          },
        }),
      });

      setShowAddBook(false);
      setTitle("");
      setIsbn13("");
      setEdition("");
      setNewAuthorName("");
      await Promise.all([loadBooks(), loadMetadata()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create book");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddCopies = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addCopiesTarget || !branchId) return;
    setSubmitting(true);
    try {
      await apiFetch(`/books/${addCopiesTarget.id}/copies`, {
        method: "POST",
        body: JSON.stringify({
          quantity: Number(copyQty),
          branchId,
          shelfId: shelfId || undefined,
        }),
      });
      setAddCopiesTarget(null);
      setCopyQty(1);
      await loadBooks();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to add copies");
    } finally {
      setSubmitting(false);
    }
  };

  const handleInspectCopies = async (bookId: string) => {
    const res = await apiFetch<{ title: string; copies: BookDetailCopy[] }>(`/books/${bookId}`);
    setInspectCopies({ title: res.data.title, copies: res.data.copies });
  };

  return (
    <PortalLayout allowedRoles={["LIBRARIAN", "ADMIN", "SUPER_ADMIN"]} portalTitle="Librarian Portal">
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Book Catalog & Physical Inventory
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Manage catalog titles and collision-safe physical copies
            </p>
          </div>
          <button
            onClick={() => setShowAddBook(true)}
            className="flex items-center gap-2 rounded-lg bg-navy-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-700"
          >
            <Plus className="h-4 w-4" />
            Add New Book
          </button>
        </div>

        {/* Search */}
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by title, ISBN, catalog ID, or copy ID..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3">Catalog ID</th>
                <th className="px-4 py-3">Title & Author</th>
                <th className="px-4 py-3">Dept</th>
                <th className="px-4 py-3">Copies (Avail / Total)</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Loading inventory...
                  </td>
                </tr>
              ) : books.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No books found.
                  </td>
                </tr>
              ) : (
                books.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-navy-700 dark:text-blue-400">
                      {b.catalogCode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{b.title}</p>
                      <p className="text-xs text-slate-500">
                        {b.authors.map((a) => a.author.name).join(", ")}
                        {b.isbn13 ? ` • ISBN: ${b.isbn13}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">{b.department?.code ?? "General"}</td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-emerald-600">
                        {b.inventory.availableCopies}
                      </span>{" "}
                      / {b.inventory.totalCopies}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          onClick={() => handleInspectCopies(b.id)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Copies
                        </button>
                        <Link
                          href={`/librarian/labels/${b.id}`}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <ScanBarcode className="h-3.5 w-3.5" />
                          Barcodes
                        </Link>
                        <button
                          onClick={() => setAddCopiesTarget(b)}
                          className="inline-flex items-center gap-1 rounded bg-navy-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-navy-700"
                        >
                          <CopyPlus className="h-3.5 w-3.5" />
                          Add Copies
                        </button>
                        <button
                          onClick={() => handleDeleteBook(b)}
                          title="Delete book from inventory"
                          className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Add Book Modal */}
        {showAddBook && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-bold">Add New Book to Catalog</h3>
                <button onClick={() => setShowAddBook(false)}>
                  <X className="h-5 w-5" />
                </button>
              </div>
              {errorMsg && (
                <p className="mb-3 rounded bg-red-50 p-2 text-xs text-red-700">{errorMsg}</p>
              )}
              <form onSubmit={handleCreateBook} className="space-y-3 text-sm">
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Book Title *"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    value={isbn13}
                    onChange={(e) => setIsbn13(e.target.value)}
                    placeholder="ISBN-13"
                    className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    value={edition}
                    onChange={(e) => setEdition(e.target.value)}
                    placeholder="Edition (e.g. 4th Ed)"
                    className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={authorId}
                    onChange={(e) => setAuthorId(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Select Existing Author</option>
                    {meta?.authors.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newAuthorName}
                    onChange={(e) => setNewAuthorName(e.target.value)}
                    placeholder="Or New Author Name"
                    className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Department (Optional)</option>
                    {meta?.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Category (Optional)</option>
                    {meta?.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={publisherId}
                    onChange={(e) => setPublisherId(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Publisher (Optional)</option>
                    {meta?.publishers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={initialQty}
                    onChange={(e) => setInitialQty(Number(e.target.value))}
                    placeholder="Initial Copies"
                    className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy-800 py-2.5 font-semibold text-white hover:bg-navy-700 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Book & Generate Copy IDs
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Add Copies Modal */}
        {addCopiesTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-bold">Add Physical Copies</h3>
                <button onClick={() => setAddCopiesTarget(null)}>
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mb-4 text-xs text-slate-500">{addCopiesTarget.title}</p>
              <form onSubmit={handleAddCopies} className="space-y-3 text-sm">
                <label className="block text-xs font-medium">Number of new physical copies</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={copyQty}
                  onChange={(e) => setCopyQty(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-navy-800 py-2 font-semibold text-white hover:bg-navy-700"
                >
                  {submitting ? "Generating IDs..." : "Generate & Add Copies"}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Inspect Physical Copies Modal */}
        {inspectCopies && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-bold">Physical Copies — {inspectCopies.title}</h3>
                <button onClick={() => setInspectCopies(null)}>
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2">Copy ID</th>
                      <th className="py-2">Status</th>
                      <th className="py-2">Condition</th>
                      <th className="py-2">Shelf</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {inspectCopies.copies.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 font-mono text-xs font-semibold">{c.copyCode}</td>
                        <td className="py-2 text-xs">{c.status}</td>
                        <td className="py-2 text-xs">{c.condition}</td>
                        <td className="py-2 text-xs">{c.shelf?.code ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
