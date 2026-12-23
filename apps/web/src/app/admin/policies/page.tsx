"use client";

import React, { useEffect, useState } from "react";
import { Settings, Save, CalendarPlus, CheckCircle2 } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface SettingRow {
  key: string;
  value: string;
  description?: string;
}

interface HolidayRow {
  id: string;
  date: string;
  name: string;
}

export default function AdminPoliciesPage() {
  const [settings, setSettings] = useState<SettingRow[]>([]);
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await apiFetch<{ settings: SettingRow[]; holidays: HolidayRow[] }>("/settings");
    setSettings(res.data.settings);
    setHolidays(res.data.holidays);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/settings", {
      method: "PUT",
      body: JSON.stringify({
        settings: settings.map((s) => ({ key: s.key, value: s.value })),
      }),
    });
    setSavedMsg("Library policies saved successfully.");
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/settings/holidays", {
      method: "POST",
      body: JSON.stringify({ date: holidayDate, name: holidayName }),
    });
    setHolidayDate("");
    setHolidayName("");
    await load();
  };

  return (
    <PortalLayout allowedRoles={["SUPER_ADMIN", "ADMIN"]} portalTitle="Super Admin Portal">
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <Settings className="h-6 w-6 text-navy-700 dark:text-blue-400" />
          <h2 className="text-xl font-bold">Configurable Library Policies & Holidays</h2>
        </div>

        {savedMsg && (
          <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            {savedMsg}
          </div>
        )}

        <form
          onSubmit={handleSaveSettings}
          className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {settings.map((s, idx) => (
              <div key={s.key}>
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  {s.key.replace(/_/g, " ")}
                </label>
                {s.description && <p className="mb-1 text-xs text-slate-400">{s.description}</p>}
                <input
                  value={s.value}
                  onChange={(e) => {
                    const copy = [...settings];
                    copy[idx] = { ...s, value: e.target.value };
                    setSettings(copy);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            ))}
          </div>
          <button
            type="submit"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-navy-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-700"
          >
            <Save className="h-4 w-4" /> Save All Policies
          </button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-3 flex items-center gap-2 font-semibold">
            <CalendarPlus className="h-4 w-4 text-navy-700" /> Library Holidays
          </h3>
          <form onSubmit={handleAddHoliday} className="mb-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="date"
              required
              value={holidayDate}
              onChange={(e) => setHolidayDate(e.target.value)}
              className="rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              required
              value={holidayName}
              onChange={(e) => setHolidayName(e.target.value)}
              placeholder="Holiday Name (e.g. Saraswati Puja)"
              className="flex-1 rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="submit"
              className="rounded-lg bg-navy-800 px-4 py-2 text-sm font-semibold text-white"
            >
              Add Holiday
            </button>
          </form>
          <ul className="divide-y text-sm dark:divide-slate-800">
            {holidays.map((h) => (
              <li key={h.id} className="flex justify-between py-2">
                <span>{h.name}</span>
                <span className="font-mono text-xs text-slate-500">
                  {new Date(h.date).toLocaleDateString("en-IN")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </PortalLayout>
  );
}
