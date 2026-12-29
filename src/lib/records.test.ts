import { beforeEach, describe, expect, it, vi } from "vitest";
import { blankStudent, readStudent, studentPayload } from "./students";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("./firebase", () => ({ getFirebase: () => ({ db: {} }) }));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, collection: string, id: string) => `${collection}/${id}`,
  arrayUnion: (id: string) => ({ union: id }),
  arrayRemove: (id: string) => ({ remove: id }),
  runTransaction: async (_db: unknown, callback: (transaction: typeof mocks) => unknown) => callback(mocks),
}));
import { deleteStudent, saveStudent } from "./records";

const user = { email: "teacher@example.com" };
const input = { ...blankStudent(), name: "Alex Student", birthday: "2010-01-01" };
const existing = readStudent("student-1", {
  ...studentPayload(input), teacherId: "original@example.com", schoolId: "school-1", updatedAt: 10,
});
const school = { exists: () => true, data: () => ({ teachers: [user.email], isActive: true }) };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.get.mockImplementation(async (ref: string) => {
    if (ref === "schools/school-1") return school;
    throw new Error("Reads of nonexistent student documents are denied by Firestore rules.");
  });
});

describe("online student transactions", () => {
  it("creates a student without an unauthorized read of a nonexistent document", async () => {
    const id = await saveStudent(user, "school-1", input);
    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(mocks.set).toHaveBeenCalledWith(`students/${id}`, expect.objectContaining({ id, schoolId: "school-1", teacherId: user.email, name: input.name }), { merge: true });
    expect(mocks.update).toHaveBeenCalledWith("schools/school-1", expect.objectContaining({ students: { union: id } }));
  });

  it("preserves the original teacher and merges edits after checking the version", async () => {
    mocks.get.mockResolvedValueOnce(school).mockResolvedValueOnce({ exists: () => true, data: () => existing });
    await saveStudent(user, "school-1", input, existing);
    expect(mocks.set).toHaveBeenCalledWith("students/student-1", expect.objectContaining({ teacherId: existing.teacherId }), { merge: true });
  });

  it("rejects stale edits and revoked membership without writing", async () => {
    mocks.get.mockResolvedValueOnce(school).mockResolvedValueOnce({ exists: () => true, data: () => ({ ...existing, updatedAt: 11 }) });
    await expect(saveStudent(user, "school-1", input, existing)).rejects.toThrow("record changed");
    expect(mocks.set).not.toHaveBeenCalled();
    mocks.get.mockResolvedValueOnce({ exists: () => true, data: () => ({ teachers: [], isActive: true }) });
    await expect(saveStudent(user, "school-1", input)).rejects.toThrow("no longer have access");
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("deletes atomically with school membership metadata and rejects stale deletion", async () => {
    mocks.get.mockResolvedValueOnce({ exists: () => true, data: () => existing });
    await deleteStudent(existing);
    expect(mocks.delete).toHaveBeenCalledWith("students/student-1");
    expect(mocks.update).toHaveBeenCalledWith("schools/school-1", expect.objectContaining({ students: { remove: existing.id } }));
    mocks.delete.mockClear();
    mocks.get.mockResolvedValueOnce({ exists: () => false });
    await expect(deleteStudent(existing)).rejects.toThrow("record changed");
    expect(mocks.delete).not.toHaveBeenCalled();
  });
});
