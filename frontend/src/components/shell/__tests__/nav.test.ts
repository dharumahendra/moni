import { initials, isActive, pageTitle } from "../nav";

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
    expect(pageTitle("/goals/new")).toBe("Target");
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
