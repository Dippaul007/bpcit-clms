export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "BPCIT Central Library Management System API",
    version: "1.0.0",
    description:
      "REST API for Bipradas Pal Chowdhury Institute of Technology College Library Management System.",
  },
  servers: [{ url: "/api/v1", description: "API v1" }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/health": { get: { summary: "Health check", security: [] } },
    "/auth/register": { post: { summary: "Student registration (pending approval)", security: [] } },
    "/auth/login": { post: { summary: "Login and obtain JWT pair", security: [] } },
    "/auth/refresh": { post: { summary: "Rotate refresh token", security: [] } },
    "/auth/me": { get: { summary: "Get authenticated user profile" } },
    "/books": {
      get: { summary: "Search & filter book catalog" },
      post: { summary: "Add new book catalog title + initial physical copies" },
    },
    "/books/{id}/copies": { post: { summary: "Add physical copies with collision-safe IDs" } },
    "/scanner/identify": { post: { summary: "Identify physical copy via barcode/QR/manual ID" } },
    "/scanner/labels/{catalogId}": { get: { summary: "Generate Code128 + QR printable labels" } },
    "/circulation/issue": { post: { summary: "Issue a physical copy to a student/faculty" } },
    "/circulation/return": { post: { summary: "Return a physical copy & calculate overdue fine" } },
    "/circulation/{id}/renew": { post: { summary: "Renew an active borrowed book" } },
    "/reservations": {
      get: { summary: "List reservations" },
      post: { summary: "Reserve a book" },
    },
    "/fines": { get: { summary: "List fines" } },
    "/fines/{id}/payments": { post: { summary: "Record fine payment & generate receipt" } },
    "/analytics/overview": { get: { summary: "Library analytics & department usage" } },
    "/analytics/export": { get: { summary: "Export inventory report (csv, xlsx, pdf)" } },
    "/settings": {
      get: { summary: "Get library policies, holidays, and audit logs" },
      put: { summary: "Update configurable library policies" },
    },
  },
};
