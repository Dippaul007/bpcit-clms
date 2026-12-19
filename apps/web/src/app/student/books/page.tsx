"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Search, BookOpen, MapPin, Filter } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface BookItem {
  id: string;
  catalogCode: string;
  title: string;
  isbn13?: string;
  edition?: string;
  publicationYear?: number;
  subject?: string;
  publisher?: { name: string };
  department?: { id: string; code: string; name: string };
  defaultShelf?: { code: string; rackNumber: string; floor: string };
  authors: Array<{ author: { name: string } }>;
  categories: Array<{ category: { id: string; name: string } }>;
  inventory: {
    totalCopies: number;
    availableCopies: number;
    issuedCopies: number;
    reservedCopies: number;
  };
}

interface MetadataResponse {
  departments: Array<{ id: string; code: string; name: string }>;
  categories: Array<{ id: string; name: string }>;
}

export default function StudentBookCatalogPage() {
  const [books, setBooks] = useState<BookItem[]>([]);
  const [meta, setMeta] = useState<MetadataResponse | null>(null);
  const [q, setQ] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<MetadataResponse>("/metadata/all")
      .then((res) => setMeta(res.data))
      .catch(() => {});
  }, []);

  const fetchBooks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (departmentId) params.set("departmentId", departmentId);
      if (categoryId) params.set("categoryId", categoryId);
      if (availableOnly) params.set("availableOnly", "true");

      const res = await apiFetch<BookItem[]>(`/books?${params.toString()}`);
      setBooks(res.data);
    } catch {
      setBooks([]);
    } finally {
      setLoading(false);
    }
  }, [q, departmentId, categoryId, availableOnly]);

  useEffect(() => {
    const timer = setTimeout(fetchBooks, 250);
    return () => clearTimeout(timer);
  }, [fetchBooks]);

  return (
    <PortalLayout allowedRoles={["STUDENT", "FACULTY"]} portalTitle="Student Portal">
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Library Book Catalog</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Search by title, author, ISBN, subject, or catalog ID
          </p>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search title, ISBN, author, subject..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-navy-700 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">All Departments</option>
            {meta?.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">All Categories</option>
            {meta?.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 md:col-span-4">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-navy-700"
            />
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            Show only books with available copies
          </label>
        </div>

        {/* Book Grid */}
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Searching catalog...</div>
        ) : books.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500 dark:border-slate-700">
            No matching books found.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {books.map((book) => (
              <div
                key={book.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded bg-navy-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-navy-800 dark:bg-navy-900/50 dark:text-blue-300">
                      {book.catalogCode}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        book.inventory.availableCopies > 0
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {book.inventory.availableCopies} / {book.inventory.totalCopies} Available
                    </span>
                  </div>

                  <h3 className="mt-3 flex items-start gap-2 text-base font-bold text-slate-900 dark:text-white">
                    <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-navy-700 dark:text-blue-400" />
                    {book.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    By {book.authors.map((a) => a.author.name).join(", ")}
                  </p>
                  {book.publisher && (
                    <p className="mt-0.5 text-xs text-slate-500">
                      {book.publisher.name} {book.edition ? `• ${book.edition}` : ""}
                    </p>
                  )}
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
                  {book.defaultShelf && (
                    <p className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      Shelf {book.defaultShelf.code} ({book.defaultShelf.rackNumber})
                    </p>
                  )}
                  {book.isbn13 && <p className="mt-0.5 font-mono">ISBN-13: {book.isbn13}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
