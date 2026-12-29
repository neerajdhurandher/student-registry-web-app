// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import StudentForm from "./student-form";
import { blankStudent, readStudent, studentPayload } from "@/lib/students";

afterEach(cleanup);

describe("student entry form", () => {
  it("keeps the version opened for editing when a live update arrives", async () => {
    const original = readStudent("student-1", {
      ...studentPayload({ ...blankStudent(), name: "Alex Student", birthday: "2010-01-01" }),
      schoolId: "school-1", teacherId: "teacher@example.com", updatedAt: 1,
    });
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(<StudentForm student={original} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "My edit" } });
    rerender(<StudentForm student={{ ...original, name: "Someone else's edit", updatedAt: 2 }} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Update student" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: "My edit" }), original));
  });

  it("requires a birthday and derives a non-editable age", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<StudentForm onSave={onSave} />);
    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "Alex Student" } });
    fireEvent.click(screen.getByRole("button", { name: "Save student" }));
    expect(screen.getByText("Date of birth is required.")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Date of birth/), { target: { value: "2010-01-01" } });
    expect(screen.getByLabelText(/^Age/).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Save student" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ birthday: "2010-01-01", age: expect.any(String) }), undefined));
  });

  it("shows Firebase save failures and preserves the entered record for retry", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("Permission denied by Firebase."));
    render(<StudentForm onSave={onSave} />);
    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "Alex Student" } });
    fireEvent.change(screen.getByLabelText(/Date of birth/), { target: { value: "2010-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Save student" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Permission denied by Firebase."));
    expect(screen.getByLabelText(/Full name/).getAttribute("value")).toBe("Alex Student");
    expect(screen.getByRole("button", { name: "Save student" }).hasAttribute("disabled")).toBe(false);
  });

  it("restricts numeric fields like the Android inputs and validates as the user types", () => {
    render(<StudentForm onSave={vi.fn()} />);
    const contact = screen.getByLabelText(/Student contact number/);
    fireEvent.change(contact, { target: { value: "+91 98-765" } });
    expect(contact.getAttribute("value")).toBe("9198765");
    expect(screen.getByText("Enter a valid 10 digit student contact number.")).toBeTruthy();
    fireEvent.change(contact, { target: { value: "98765432101234" } });
    expect(contact.getAttribute("value")).toBe("9876543210");
    expect(screen.queryByText("Enter a valid 10 digit student contact number.")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Aadhaar/), { target: { value: "1234-5678-9012-99" } });
    expect(screen.getByLabelText(/Aadhaar/).getAttribute("value")).toBe("123456789012");
    fireEvent.change(screen.getByLabelText(/^PEN ID/), { target: { value: "123456789012" } });
    expect(screen.getByLabelText(/^PEN ID/).getAttribute("value")).toBe("12345678901");
    fireEvent.change(screen.getByLabelText(/^Section/), { target: { value: "b-12" } });
    expect(screen.getByLabelText(/^Section/).getAttribute("value")).toBe("B1");
    fireEvent.change(screen.getByLabelText(/^Admission no/), { target: { value: "AD-42" } });
    expect(screen.getByLabelText(/^Admission no/).getAttribute("value")).toBe("42");
  });

  it("requires a stream only for classes 11 and 12 and clears it when the class changes", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<StudentForm onSave={onSave} />);
    expect(screen.queryByLabelText(/Major/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Class/), { target: { value: "11" } });
    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "Alex Student" } });
    fireEvent.change(screen.getByLabelText(/Date of birth/), { target: { value: "2010-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Save student" }));
    expect(screen.getAllByText("Select a major for Class 11 and 12 students.").length).toBeGreaterThan(0);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Major/), { target: { value: "Maths" } });
    fireEvent.change(screen.getByLabelText(/^Class/), { target: { value: "10" } });
    expect(screen.queryByLabelText(/Major/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save student" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ studentClass: "10", major: "" }), undefined));
  });
});
