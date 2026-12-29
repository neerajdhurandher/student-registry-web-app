import type { User } from "firebase/auth";
import { arrayRemove, arrayUnion, doc, runTransaction } from "firebase/firestore";
import { getFirebase } from "./firebase";
import { studentPayload, type Student, type StudentInput } from "./students";

export async function saveStudent(user: Pick<User, "email">, schoolId: string, input: StudentInput, existing?: Student) {
  const { db } = getFirebase();
  const id = existing?.id ?? crypto.randomUUID();
  const payload = studentPayload(input);
  await runTransaction(db, async (transaction) => {
    const schoolRef = doc(db, "schools", schoolId);
    const studentRef = doc(db, "students", id);
    const school = await transaction.get(schoolRef);
    if (!user.email || !school.exists() || school.data().isActive === false || !school.data().teachers?.includes(user.email)) {
      throw new Error("You no longer have access to this school.");
    }
    if (existing) {
      const record = await transaction.get(studentRef);
      if (!record.exists() || record.data().schoolId !== schoolId || record.data().updatedAt !== existing.updatedAt) {
        throw new Error("This record changed or was deleted. Return to the student list and reopen it before editing.");
      }
    }
    transaction.set(studentRef, {
      ...payload, id, schoolId, teacherId: existing?.teacherId ?? user.email, updatedAt: Date.now(),
    }, { merge: true });
    transaction.update(schoolRef, { students: arrayUnion(id), updatedAt: Date.now() });
  });
  return id;
}

export async function deleteStudent(student: Student) {
  const { db } = getFirebase();
  await runTransaction(db, async (transaction) => {
    const ref = doc(db, "students", student.id);
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists() || snapshot.data().updatedAt !== student.updatedAt || snapshot.data().schoolId !== student.schoolId) {
      throw new Error("This record changed or was deleted. Reopen it before deleting.");
    }
    transaction.delete(ref);
    transaction.update(doc(db, "schools", student.schoolId), { students: arrayRemove(student.id), updatedAt: Date.now() });
  });
}
