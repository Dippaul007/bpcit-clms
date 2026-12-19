import { describe, it, expect } from "vitest";
import { parseScannedCode, generateBarcodeSvg, generateQrDataUrl } from "../services/scanner.service";
import { ApiError } from "../utils/apiError";

describe("Phase 5: Barcode & QR Scanner Tests", () => {
  it("parses plain barcode/copy IDs and normalizes case", () => {
    expect(parseScannedCode("  bpcit-2026-000001  ")).toBe("BPCIT-2026-000001");
  });

  it("extracts copyCode from JSON QR payloads", () => {
    const qr = JSON.stringify({ copyCode: "BPCIT-2026-000002", catalogCode: "BOOK-000001" });
    expect(parseScannedCode(qr)).toBe("BPCIT-2026-000002");
  });

  it("throws ApiError on empty or malformed QR scans", () => {
    expect(() => parseScannedCode("   ")).toThrow(ApiError);
    expect(() => parseScannedCode("{bad-json")).toThrow(ApiError);
  });

  it("generates Code128 SVG and QR DataURL", async () => {
    const svg = generateBarcodeSvg("BPCIT-2026-000001");
    expect(svg).toContain("<svg");

    const qr = await generateQrDataUrl("BPCIT-2026-000001", "BOOK-000001");
    expect(qr.startsWith("data:image/png;base64,")).toBe(true);
  });
});
