import { activeHref, initials, isActive, pageSubtitle, pageTitle } from "../nav";

describe("isActive", () => {
  it("cocok persis dan untuk sub-halaman", () => {
    expect(isActive("/transactions", "/transactions")).toBe(true);
    expect(isActive("/transactions/upload", "/transactions")).toBe(true);
  });

  it("tidak cocok untuk prefix yang hanya mirip", () => {
    expect(isActive("/goalsx", "/goals")).toBe(false);
    expect(isActive("/dashboard", "/goals")).toBe(false);
  });
});

describe("pageTitle", () => {
  it("memakai label menu yang aktif", () => {
    expect(pageTitle("/dashboard")).toBe("Dashboard");
    expect(pageTitle("/goals")).toBe("Target");
    expect(pageTitle("/goals/new")).toBe("Target baru");
    expect(pageTitle("/goals/abc-123/edit")).toBe("Ubah target");
    expect(pageTitle("/transactions/new")).toBe("Catat transaksi");
    expect(pageTitle("/transactions/t1/edit")).toBe("Ubah transaksi");
    expect(pageTitle("/lain")).toBeUndefined();
  });
});

describe("initials", () => {
  it("huruf depan nama pertama dan terakhir", () => {
    expect(initials("Razaqi Alkautsar")).toBe("RA");
    expect(initials("  budi  santoso  wijaya ")).toBe("BW");
    expect(initials("razaqi")).toBe("R");
    expect(initials("")).toBe("?");
  });
});

describe("activeHref", () => {
  it("memilih menu paling spesifik", () => {
    expect(activeHref("/transactions/upload")).toBe("/transactions/upload");
    expect(activeHref("/transactions/new")).toBe("/transactions");
    expect(activeHref("/alerts")).toBe("/alerts");
    expect(activeHref("/lain")).toBeUndefined();
  });
});

describe("pageSubtitle", () => {
  it("punya kalimat bantu untuk setiap halaman", () => {
    expect(pageSubtitle("/dashboard")).toBeTruthy();
    expect(pageSubtitle("/goals/abc/edit")).toBeTruthy();
    expect(pageSubtitle("/lain")).toBeUndefined();
  });
});
