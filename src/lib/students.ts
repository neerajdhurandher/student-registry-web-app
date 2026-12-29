export const extraFields = [
  ["fatherName", "Father's name"], ["fatherPhone", "Father's phone"],
  ["motherName", "Mother's name"], ["motherPhone", "Mother's phone"],
  ["admissionNumber", "Admission number"], ["admissionDate", "Admission date"],
  ["aadhaarNumber", "Aadhaar number"], ["apparId", "APPAR ID"], ["penId", "PEN ID"],
  ["religion", "Religion"], ["caste", "Caste"], ["bloodGroup", "Blood group"],
  ["bankNameAddress", "Bank name and address"],
] as const;

export const textFields = [
  "name", "birthday", "contact", "email", "notes", "studentClass", "section", "major",
  ...extraFields.map(([key]) => key),
] as const;

export type StudentInput = Record<(typeof textFields)[number], string> & { age: string };
export type Student = Omit<StudentInput, "age"> & {
  id: string; schoolId: string; teacherId: string; age: number; updatedAt: number;
};
export type School = { id: string; name: string; address: string; isActive: boolean };
export type FieldErrors = Partial<Record<keyof StudentInput, string>>;

export const academicClasses = Array.from({ length: 12 }, (_, index) => String(index + 1));
export const academicMajors = ["Maths", "Biology", "Commerce", "Arts", "Home Science"];
export const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
// Mirrors android.util.Patterns.EMAIL_ADDRESS used by the Android form.
const androidEmailPattern = /^[a-zA-Z0-9+._%-]{1,256}@[a-zA-Z0-9][a-zA-Z0-9-]{0,64}(\.[a-zA-Z0-9][a-zA-Z0-9-]{0,25})+$/;

export const classRequiresMajor = (studentClass: string) => ["11", "12"].includes(studentClass.trim());

export const inputSanitizers: Partial<Record<keyof StudentInput, (value: string) => string>> = {
  contact: (value) => value.replace(/\D/g, "").slice(0, 10),
  fatherPhone: (value) => value.replace(/\D/g, "").slice(0, 10),
  motherPhone: (value) => value.replace(/\D/g, "").slice(0, 10),
  aadhaarNumber: (value) => value.replace(/\D/g, "").slice(0, 12),
  apparId: (value) => value.replace(/\D/g, "").slice(0, 12),
  penId: (value) => value.replace(/\D/g, "").slice(0, 11),
  admissionNumber: (value) => value.replace(/\D/g, ""),
  section: (value) => value.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2),
  notes: (value) => value.slice(0, 300),
};

export function blankStudent(): StudentInput {
  return Object.fromEntries([...textFields.map((key) => [key, key === "section" ? "A" : ""]), ["age", ""]]) as StudentInput;
}

export function todayISO(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function ageFromBirthday(birthday: string, today = new Date()): number | null {
  if (!isValidISODate(birthday) || birthday > todayISO(today)) return null;
  const [year, month, day] = birthday.split("-").map(Number);
  return today.getFullYear() - year - (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day) ? 1 : 0);
}

const hasPhoneDigits = (value: string) => value.replace(/\D/g, "").length === 10;
const shortName = (value: string) => value.trim().length > 0 && value.trim().length < 2;

// Same checks and messages as validateStudentForm in the Android MainViewModel.
export function validateStudent(input: StudentInput, today = new Date()): FieldErrors {
  const errors: FieldErrors = {};
  const name = input.name.trim();
  if (!name) errors.name = "Full name is required.";
  else if (name.length < 2) errors.name = "Enter a valid full name.";
  const birthday = input.birthday.trim();
  const age = ageFromBirthday(birthday, today);
  if (age === null) errors.age = "Select date of birth to auto-calculate age.";
  else if (age < 3 || age > 120) errors.age = "Date of birth results in an invalid age.";
  if (!birthday) errors.birthday = "Date of birth is required.";
  else if (!isValidISODate(birthday)) errors.birthday = "Date of birth must use YYYY-MM-DD format.";
  const phoneLabels = { contact: "student contact number", fatherPhone: "father's phone number", motherPhone: "mother's phone number" } as const;
  for (const [key, label] of Object.entries(phoneLabels) as [keyof typeof phoneLabels, string][]) {
    if (input[key].trim() && !hasPhoneDigits(input[key])) errors[key] = `Enter a valid 10 digit ${label}.`;
  }
  const idRules = [["aadhaarNumber", 12, "Aadhaar number"], ["apparId", 12, "APPAR ID"], ["penId", 11, "PEN ID"]] as const;
  for (const [key, count, label] of idRules) {
    if (input[key].trim() && input[key].replace(/\D/g, "").length !== count) errors[key] = `${label} must be exactly ${count} digits.`;
  }
  if (shortName(input.fatherName)) errors.fatherName = "Enter a valid father's name.";
  if (shortName(input.motherName)) errors.motherName = "Enter a valid mother's name.";
  if (input.bloodGroup.trim() && !bloodGroups.includes(input.bloodGroup.trim().toUpperCase())) errors.bloodGroup = "Enter a valid blood group like A+, B+, AB+, or O-.";
  if (input.admissionDate.trim() && !isValidISODate(input.admissionDate.trim())) errors.admissionDate = "Admission date must use YYYY-MM-DD format.";
  if (input.bankNameAddress.trim() && input.bankNameAddress.trim().length < 5) errors.bankNameAddress = "Enter bank name and address.";
  if (input.email.trim() && !androidEmailPattern.test(input.email.trim())) errors.email = "Enter a valid email address.";
  if (input.notes.trim().length > 300) errors.notes = "Notes cannot exceed 300 characters.";
  if (classRequiresMajor(input.studentClass) && !input.major.trim()) errors.major = "Select a major for Class 11 and 12 students.";
  // Web-only storage guard; Firestore rules also cap these fields.
  for (const key of textFields) {
    if (key !== "notes" && input[key].length > 250) errors[key] ??= "Use at most 250 characters.";
  }
  return errors;
}

export function studentPayload(input: StudentInput, today = new Date()) {
  const errors = validateStudent(input, today);
  if (Object.keys(errors).length) throw new Error("Please correct the highlighted student fields.");
  return {
    ...Object.fromEntries(textFields.map((key) => [key, input[key].trim()])),
    age: ageFromBirthday(input.birthday, today)!,
    section: input.section.trim() || "A",
    major: classRequiresMajor(input.studentClass) ? input.major.trim() : "",
    bloodGroup: input.bloodGroup.trim().toUpperCase(),
    ...Object.fromEntries((["aadhaarNumber", "apparId", "penId"] as const).map((key) => [key, input[key].replace(/\D/g, "")])),
  };
}

export function readStudent(id: string, data: Record<string, unknown>): Student {
  if (typeof data.name !== "string" || !data.name.trim() || typeof data.schoolId !== "string" ||
      typeof data.teacherId !== "string" || typeof data.age !== "number" || !Number.isInteger(data.age) ||
      data.age < 0 || data.age > 120 || typeof data.updatedAt !== "number") {
    throw new Error(`Student record ${id} has invalid required fields. Ask an administrator to correct it.`);
  }
  const input = blankStudent();
  for (const key of textFields) {
    const value = data[key];
    if (value !== undefined && typeof value !== "string") throw new Error(`Student record ${id} has an invalid ${key} field.`);
    input[key] = typeof value === "string" ? value : "";
  }
  if (!input.fatherPhone && typeof data.parentContact === "string") input.fatherPhone = data.parentContact;
  return { ...input, id, schoolId: data.schoolId, teacherId: data.teacherId, age: data.age, updatedAt: data.updatedAt };
}

export function studentAge(student: Student, today = new Date()) {
  return ageFromBirthday(student.birthday, today) ?? student.age;
}

export function filterStudents(students: Student[], search: string, ageGroup: string, studentClass: string) {
  const term = search.trim().toLowerCase();
  return students.filter((student) => {
    const age = studentAge(student);
    return (!term || [student.name, student.email, student.contact, student.admissionNumber].some((value) => value.toLowerCase().includes(term))) &&
      (ageGroup === "all" || (ageGroup === "under18" ? age < 18 : age >= 18)) &&
      (!studentClass || student.studentClass === studentClass);
  }).sort((a, b) => a.name.localeCompare(b.name));
}
