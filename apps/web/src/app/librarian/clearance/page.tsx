"use client";

import React from "react";
import { PortalLayout } from "@/components/PortalLayout";
import { ClearanceConsole } from "@/components/ClearanceConsole";

export default function LibrarianClearancePage() {
  return (
    <PortalLayout allowedRoles={["LIBRARIAN", "ADMIN", "SUPER_ADMIN"]} portalTitle="Librarian Portal">
      <ClearanceConsole isAdmin={false} />
    </PortalLayout>
  );
}
