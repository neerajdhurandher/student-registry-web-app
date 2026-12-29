import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { blankStudent, studentPayload } from "./students";

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)("school-scoped Firestore rules", () => {
  let environment: RulesTestEnvironment;
  const teacherEmail = "teacher@example.com";
  const payload = {
    ...studentPayload({ ...blankStudent(), name: "Alex Student", birthday: "2010-01-01" }),
    id: "student-1", schoolId: "school-1", teacherId: teacherEmail, updatedAt: 1,
  };
  const dbFor = (email = teacherEmail, verified = true) => environment.authenticatedContext(email, { email, email_verified: verified }).firestore();

  beforeAll(async () => {
    environment = await initializeTestEnvironment({
      projectId: "demo-student-registry",
      firestore: { rules: readFileSync("firestore.rules", "utf8") },
    });
  });
  beforeEach(async () => {
    await environment.clearFirestore();
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await db.doc("schools/school-1").set({ name: "Test School", teachers: [teacherEmail], students: ["student-1"], updatedAt: 1 });
      await db.doc("schools/school-2").set({ name: "Other School", teachers: ["other@example.com"], isActive: true, students: [], updatedAt: 1 });
      await db.doc("students/student-1").set(payload);
    });
  });
  afterAll(async () => { await environment?.cleanup(); });

  it("denies unauthenticated, unverified and unassigned access", async () => {
    for (const db of [environment.unauthenticatedContext().firestore(), dbFor(teacherEmail, false), dbFor("outsider@example.com")]) {
      await assertFails(db.doc("schools/school-1").get());
      await assertFails(db.doc("students/student-1").get());
      await assertFails(db.doc("students/student-1").delete());
    }
  });

  it("permits the exact membership and student queries used by the web app", async () => {
    const db = dbFor();
    await assertSucceeds(db.collection("schools").where("teachers", "array-contains", teacherEmail).get());
    await assertSucceeds(db.collection("students").where("schoolId", "==", "school-1").get());
    await assertFails(db.collection("schools").get());
    await assertFails(db.collection("students").get());
    await assertFails(db.collection("students").where("schoolId", "==", "school-2").get());
  });

  it("creates a new record transactionally without reading the nonexistent student", async () => {
    const db = dbFor();
    await assertFails(db.doc("students/new-student").get());
    await assertSucceeds(db.runTransaction(async (transaction) => {
      const school = db.doc("schools/school-1");
      await transaction.get(school);
      transaction.set(db.doc("students/new-student"), { ...payload, id: "new-student" });
      transaction.update(school, { students: ["student-1", "new-student"], updatedAt: 2 });
    }));
  });

  it("allows editing and deleting an assigned school's student", async () => {
    const db = dbFor();
    await assertSucceeds(db.doc("students/student-1").update({ name: "Alex Updated", updatedAt: 2 }));
    await assertSucceeds(db.runTransaction(async (transaction) => {
      const ref = db.doc("students/student-1");
      await transaction.get(ref);
      transaction.delete(ref);
      transaction.update(db.doc("schools/school-1"), { students: [], updatedAt: 3 });
    }));
  });

  it("prevents ownership changes, school moves and membership escalation", async () => {
    const db = dbFor();
    await assertFails(db.doc("students/student-1").update({ teacherId: "other@example.com" }));
    await assertFails(db.doc("students/student-1").update({ schoolId: "school-2" }));
    await assertFails(db.doc("students/new-student").set({ ...payload, id: "new-student", teacherId: "other@example.com" }));
    await assertFails(db.doc("schools/school-2").update({ teachers: [teacherEmail] }));
    await assertFails(db.doc("schools/school-1").update({ teachers: [teacherEmail, "outsider@example.com"] }));
    await assertFails(db.doc("schools/new-school").set({ teachers: [teacherEmail], name: "Self-assigned" }));
  });

  it("denies student access when school membership is revoked or the school is inactive", async () => {
    await environment.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc("schools/school-1").update({ isActive: false });
    });
    await assertFails(dbFor().doc("students/student-1").get());
    await assertFails(dbFor().doc("students/student-1").update({ name: "Changed" }));
    await environment.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc("schools/school-1").update({ isActive: true, teachers: [] });
    });
    await assertFails(dbFor().doc("students/student-1").get());
  });

  it("rejects invalid record types and Android age and notes limits", async () => {
    const ref = dbFor().doc("students/student-1");
    for (const change of [{ age: 2 }, { age: 121 }, { age: "15" }, { birthday: "" }, { name: "" }, { notes: "x".repeat(301) }]) {
      await assertFails(ref.update(change));
    }
  });
});
