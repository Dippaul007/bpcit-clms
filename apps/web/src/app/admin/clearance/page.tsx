"use client";

import React from "react";
import { PortalLayout } from "@/components/PortalLayout";
import { ClearanceConsole } from "@/components/ClearanceConsole";

export default function AdminClearancePage() {
  return (
    <PortalLayout allowedRoles={["SUPER_ADMIN", "ADMIN"]} portalTitle="Admin Portal">
      <ClearanceConsole isAdmin={true} />
    </PortalLayout>
  );
}
