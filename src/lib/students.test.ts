import { describe, expect, it } from "vitest";
import { ageFromBirthday, blankStudent, filterStudents, readStudent, studentPayload, validateStudent } from "./students";

const today = new Date(2026, 10, 13);
const validInput = () => ({ ...blankStudent(), name: "  Alex Student  ", birthday: "2010-11-14" });
const student = (overrides = {}) => readStudent("student-1", {
  ...studentPayload(validInput(), today), teacherId: "teacher@example.com", schoolId: "school-1", updatedAt: 1, ...overrides,
});

describe("student form and Android-compatible data", () => {
  it("calculates age at the birthday boundary rather than trusting a stale saved age", () => {
    expect(ageFromBirthday("2008-11-14", today)).toBe(17);
    expect(ageFromBirthday("2008-11-13", today)).toBe(18);
    expect(ageFromBirthday("2008-11-12", today)).toBe(18);
  });

  it.each(["2025-02-29", "2026-04-31", "2026-13-01", "not-a-date"])("rejects invalid birthday %s", (birthday) => {
    expect(validateStudent({ ...validInput(), birthday }, today).birthday).toBe("Date of birth must use YYYY-MM-DD format.");
  });

  it("rejects a future birthday through the derived age, as Android does", () => {
    expect(validateStudent({ ...validInput(), birthday: "2026-11-14" }, today).age).toBe("Select date of birth to auto-calculate age.");
  });

  it("accepts leap days and requires a birthday instead of manual age", () => {
    expect(ageFromBirthday("2008-02-29", today)).toBe(18);
    expect(validateStudent({ ...blankStudent(), name: "Alex", age: "15" }, today).birthday).toBeDefined();
    expect(validateStudent({ ...validInput(), birthday: "2023-11-13" }, today)).toEqual({});
    expect(validateStudent({ ...validInput(), birthday: "1906-11-13" }, today)).toEqual({});
  });

  it.each(["2023-11-14", "1905-11-13"])("rejects birthdays outside the Android age range: %s", (birthday) => {
    expect(validateStudent({ ...validInput(), birthday }, today).age).toBeDefined();
  });

  it("validates names, email, phone and optional dates", () => {
    const errors = validateStudent({ ...validInput(), name: " ", email: "bad", fatherPhone: "abc", admissionDate: "2026-02-30" }, today);
    expect(errors).toMatchObject({ name: expect.any(String), email: expect.any(String), fatherPhone: expect.any(String), admissionDate: expect.any(String) });
  });

  it("trims input, derives age, defaults section, and preserves Android metadata", () => {
    expect(studentPayload({ ...validInput(), age: "99", section: " ", fatherName: "  Parent  ", apparId: " 1234 5678 9012 ", bloodGroup: " ab+ " }, today))
      .toMatchObject({ name: "Alex Student", age: 15, section: "A", fatherName: "Parent", apparId: "123456789012", bloodGroup: "AB+" });
    expect(() => studentPayload({ ...validInput(), name: "" }, today)).toThrow();
  });

  it("enforces Android-specific phone, identity, stream and notes limits", () => {
    expect(validateStudent({ ...validInput(), contact: "123456", aadhaarNumber: "123", apparId: "123", penId: "123", bloodGroup: "X", studentClass: "11", notes: "a".repeat(301) }, today))
      .toMatchObject({ contact: expect.any(String), aadhaarNumber: expect.any(String), apparId: expect.any(String), penId: expect.any(String), bloodGroup: expect.any(String), major: expect.any(String), notes: expect.any(String) });
    expect(validateStudent({ ...validInput(), contact: "98765 43210", aadhaarNumber: "123456789012", apparId: "123456789012", penId: "12345678901", studentClass: "12", major: "Maths", notes: "a".repeat(300) }, today)).toEqual({});
  });

  it("reads legacy parent contact without silently accepting malformed records", () => {
    expect(student({ fatherPhone: "", parentContact: "1234567890" }).fatherPhone).toBe("1234567890");
    expect(() => student({ age: "15" })).toThrow(/invalid required fields/);
    expect(() => student({ notes: 123 })).toThrow(/invalid notes/);
  });
});

describe("student directory search and filters", () => {
  const students = [
    student({ name: "Zara", birthday: "2010-01-01", email: "zara@example.com", contact: "+91 9876543210", studentClass: "10", admissionNumber: "ADM42" }),
    student({ name: "Alex", birthday: "2000-01-01", studentClass: "12", contact: "", email: "" }),
  ];
  it("searches name, email, phone and admission number case-insensitively", () => {
    for (const term of [" ZARA ", "zara@", "98765", "adm42"]) expect(filterStudents(students, term, "all", "")).toHaveLength(1);
  });
  it("combines age and class filters and sorts names", () => {
    expect(filterStudents(students, "", "all", "").map((item) => item.name)).toEqual(["Alex", "Zara"]);
    expect(filterStudents(students, "", "under18", "10").map((item) => item.name)).toEqual(["Zara"]);
    expect(filterStudents(students, "", "adult", "10")).toEqual([]);
    expect(filterStudents(students, "absent", "all", "")).toEqual([]);
  });
});

describe("Android validation parity", () => {
  it("uses Android messages and rules for required, identity and contact fields", () => {
    expect(validateStudent(blankStudent(), today)).toMatchObject({
      name: "Full name is required.", birthday: "Date of birth is required.", age: "Select date of birth to auto-calculate age.",
    });
    expect(validateStudent({ ...validInput(), name: "A", fatherName: "B", motherName: "C", bankNameAddress: "SBI", email: "a@b", admissionDate: "2026-02-30" }, today)).toEqual({
      name: "Enter a valid full name.", fatherName: "Enter a valid father's name.", motherName: "Enter a valid mother's name.",
      bankNameAddress: "Enter bank name and address.", email: "Enter a valid email address.", admissionDate: "Admission date must use YYYY-MM-DD format.",
    });
    expect(validateStudent({ ...validInput(), birthday: "2024-01-01" }, today).age).toBe("Date of birth results in an invalid age.");
  });

  it("allows a future admission date and clears the stream outside classes 11 and 12", () => {
    expect(validateStudent({ ...validInput(), admissionDate: "2027-04-01" }, today)).toEqual({});
    expect(studentPayload({ ...validInput(), studentClass: "10", major: "Maths" }, today).major).toBe("");
  });
});

