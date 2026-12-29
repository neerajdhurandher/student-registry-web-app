// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Registry from "./registry";
import SupportPage from "@/app/support/page";

const mocks = vi.hoisted(() => ({
  onAuthStateChanged: vi.fn(),
  signOut: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/support",
  useRouter: () => ({ replace: mocks.replace, push: vi.fn() }),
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
