// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Registry from "./registry";
import SupportPage from "@/app/support/page";

const mocks = vi.hoisted(() => ({
  onAuthStateChanged: vi.fn(),
  signOut: vi.fn(),
  replace: vi.fn(),
  pathname: "/support",
  params: new URLSearchParams(),
  onSnapshot: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useSearchParams: () => mocks.params,
  useRouter: () => ({ replace: mocks.replace, push: vi.fn() }),
}));

vi.mock("firebase/firestore", () => ({
  collection: (_db: object, name: string) => name,
  query: (name: string) => name,
  where: vi.fn(),
  onSnapshot: mocks.onSnapshot,
}));

vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: vi.fn(),
  onAuthStateChanged: mocks.onAuthStateChanged,
  signInWithPopup: vi.fn(),
  signOut: mocks.signOut,
}));

vi.mock("@/lib/firebase", () => ({
  getFirebase: () => ({ auth: {} }),
  errorMessage: (error: Error) => error.message,
}));

beforeEach(() => {
  mocks.onAuthStateChanged.mockReset().mockReturnValue(vi.fn());
  mocks.signOut.mockReset();
  mocks.replace.mockReset();
  mocks.pathname = "/support";
  mocks.params = new URLSearchParams();
  mocks.onSnapshot.mockReset().mockImplementation((name, _options, callback) => {
    const record = name === "schools" ? { name: "Example School", isActive: true } : {
      name: "Example Student", schoolId: "school-1", teacherId: "teacher@example.com",
      age: 16, birthday: "2010-01-01", updatedAt: 1,
    };
    callback({ metadata: { fromCache: false }, docs: [{ id: name === "schools" ? "school-1" : "student & one", data: () => record }] });
    return vi.fn();
  });
});
afterEach(cleanup);

function setAuthUser(user: object | null) {
  act(() => mocks.onAuthStateChanged.mock.calls[0][1](user));
}

describe("public support sidebar", () => {
  it("shows sign-in without user details and leaves support public", () => {
    render(<Registry><SupportPage /></Registry>);
    expect(screen.getByRole("status").textContent).toContain("Checking sign-in");
    expect(screen.queryByRole("link", { name: "Students" })).toBeNull();
    setAuthUser(null);

    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    expect(screen.queryByRole("link", { name: "Students" })).toBeNull();
    expect(screen.getByRole("link", { name: "Support" }).getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
    expect(screen.queryByText("Portfolio:")).toBeNull();
    expect(screen.getByRole("heading", { name: "Privacy Policy" }).closest("section")?.id).toBe("privacy-policy");
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  describe("static student routes", () => {
    function login() {
      setAuthUser({ uid: "teacher-1", displayName: "Example Teacher", email: "teacher@example.com", emailVerified: true });
    }

    it("keeps trailing-slash support public", () => {
      mocks.pathname = "/support/";
      render(<Registry><SupportPage /></Registry>);
      setAuthUser(null);
      expect(screen.getByRole("link", { name: "Support" }).getAttribute("aria-current")).toBe("page");
      expect(mocks.replace).not.toHaveBeenCalled();
    });

    it("links the student list to a static detail page with an encoded ID", async () => {
      mocks.pathname = "/students/";
      render(<Registry>{null}</Registry>);
      login();
      const link = await screen.findByRole("link", { name: "View Example Student" });
      expect(link.getAttribute("href")?.replace("/?", "?")).toBe("/students/view?id=student%20%26%20one");
    });

    it("reads the query ID on detail and edit pages without dynamic routes", async () => {
      mocks.pathname = "/students/view/";
      mocks.params = new URLSearchParams({ id: "student & one" });
      const { rerender } = render(<Registry>{null}</Registry>);
      login();
      expect((await screen.findByRole("link", { name: "Edit details" })).getAttribute("href")?.replace("/?", "?")).toBe("/students/edit?id=student%20%26%20one");

      mocks.pathname = "/students/edit/";
      rerender(<Registry>{null}</Registry>);
      expect((await screen.findByLabelText(/Full name/)).getAttribute("value")).toBe("Example Student");
      expect(screen.getByRole("link", { name: /Back to student$/ }).getAttribute("href")?.replace("/?", "?")).toBe("/students/view?id=student%20%26%20one");
    });

    it("shows a missing-record message for unknown or missing query IDs", async () => {
      mocks.pathname = "/students/view/";
      mocks.params = new URLSearchParams({ id: "missing" });
      const { rerender } = render(<Registry>{null}</Registry>);
      login();
      expect(await screen.findByRole("heading", { name: "Student not found" })).toBeTruthy();
      mocks.params = new URLSearchParams();
      rerender(<Registry>{null}</Registry>);
      expect(screen.getByRole("heading", { name: "Student not found" })).toBeTruthy();
    });
  });

  it("shows the signed-in user and switches to sign-in after logout", async () => {
    mocks.signOut.mockImplementation(async () => setAuthUser(null));
    render(<Registry><SupportPage /></Registry>);
    setAuthUser({ uid: "teacher-1", displayName: "Example Teacher", email: "teacher@example.com" });

    expect(screen.getByText("teacher@example.com")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Students" }).getAttribute("href")).toBe("/students");
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy());
    expect(screen.queryByText("teacher@example.com")).toBeNull();
    expect(screen.queryByRole("link", { name: "Students" })).toBeNull();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("shows sign-out failures without hiding the signed-in user", async () => {
    mocks.signOut.mockRejectedValue(new Error("Sign-out failed"));
    render(<Registry><SupportPage /></Registry>);
    setAuthUser({ uid: "teacher-1", displayName: "Example Teacher", email: "teacher@example.com" });
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Sign-out failed");
    expect(screen.getByText("teacher@example.com")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign out" }).hasAttribute("disabled")).toBe(false);
  });
});
