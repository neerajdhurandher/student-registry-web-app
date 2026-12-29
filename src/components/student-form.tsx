"use client";

import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  academicClasses, academicMajors, ageFromBirthday, blankStudent, bloodGroups, classRequiresMajor,
  inputSanitizers, todayISO, validateStudent, type Student, type StudentInput,
} from "@/lib/students";
import { errorMessage } from "@/lib/firebase";

type Key = keyof StudentInput;
type FormState = { input: StudentInput; visibleError: (key: Key) => string | undefined; update: (key: Key, value: string) => void };
const FormContext = createContext<FormState | null>(null);
type FieldOptions = {
  type?: string; required?: boolean; placeholder?: string; hint?: string;
  inputMode?: "numeric" | "tel" | "email"; wide?: boolean; disabled?: boolean;
};

export default function StudentForm({ student, onSave }: {
  student?: Student;
  onSave: (input: StudentInput, original?: Student) => Promise<void>;
}) {
  const [original] = useState(student);
  const [input, setInput] = useState<StudentInput>(() => student ? { ...student, age: String(student.age) } : blankStudent());
  const [attemptedSave, setAttemptedSave] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const errors = validateStudent(input);
  // Like Android, show an error once the field has a value or after a save attempt.
  const visibleError = (key: Key) => errors[key] && (attemptedSave || input[key].trim()) ? errors[key] : undefined;

  function update(key: Key, raw: string) {
    const value = inputSanitizers[key]?.(raw) ?? raw;
    setInput((previous) => {
      const next = { ...previous, [key]: value };
      if (key === "birthday") next.age = String(ageFromBirthday(value) ?? "");
      if (key === "studentClass" && !classRequiresMajor(value)) next.major = "";
      return next;
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setAttemptedSave(true);
    setError("");
    if (Object.keys(errors).length) {
      setError(Object.values(errors)[0] ?? "Please correct the highlighted fields before saving.");
      return;
    }
    setSaving(true);
    try { await onSave(input, original); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setSaving(false); }
  }

  const select = (name: Key, placeholder: string, values: string[], label = (value: string) => value) =>
    <select id={name} name={name} value={input[name]} onChange={(event) => update(name, event.target.value)}
      aria-invalid={!!visibleError(name)} aria-describedby={visibleError(name) ? `${name}-error` : `${name}-hint`}>
      <option value="">{placeholder}</option>
      {input[name] && !values.includes(input[name]) && <option value={input[name]}>{input[name] === "Pass" ? "Pass (Graduated)" : input[name]}</option>}
      {values.map((value) => <option key={value} value={value}>{label(value)}</option>)}
    </select>;

  return <FormContext.Provider value={{ input, visibleError, update }}><form className="panel student-form" onSubmit={submit} noValidate>
    <p className="form-intro">Fill in student credentials for registration. Fields marked with <span className="required">*</span> are required for enrollment.</p>
    <fieldset disabled={saving}>
      <Section step="01" title="Identity details">
        <Field name="name" label="Full name" options={{ required: true, placeholder: "e.g., Sunil Kumar", hint: "Legal first and family name", wide: true }} />
        <Field name="birthday" label="Date of birth" options={{ type: "date", required: true, hint: "Format: YYYY-MM-DD" }} />
        <Field name="age" label="Age" options={{ required: true, disabled: true, hint: "Auto-calculated from date of birth" }} />
      </Section>

      <Section step="02" title="Academic class">
        <Field name="studentClass" label="Class" options={{ hint: "Current class or grade" }}>
          {select("studentClass", "Select class", academicClasses, (value) => `Class ${value}`)}
        </Field>
        <Field name="section" label="Section" options={{ placeholder: "e.g., A", hint: "Classroom section" }} />
        {classRequiresMajor(input.studentClass) && <Field name="major" label="Major / stream" options={{ required: true, hint: "Stream selected for Class 11 & 12 students" }}>
          {select("major", "Select major", academicMajors)}
        </Field>}
      </Section>

      <Section step="03" title="Contact channels">
        <Field name="contact" label="Student contact number" options={{ type: "tel", inputMode: "numeric", placeholder: "10-digit mobile number", hint: "Student personal 10-digit mobile number" }} />
        <Field name="email" label="Email address" options={{ type: "email", inputMode: "email", placeholder: "student@school.edu", hint: "School or family contact email" }} />
        <Field name="fatherPhone" label="Father's phone number" options={{ type: "tel", inputMode: "numeric", placeholder: "10-digit mobile number", hint: "Father's 10-digit mobile number" }} />
        <Field name="motherPhone" label="Mother's phone number" options={{ type: "tel", inputMode: "numeric", placeholder: "10-digit mobile number", hint: "Mother's 10-digit mobile number" }} />
      </Section>

      <Section step="04" title="Academic & identity IDs">
        <Field name="aadhaarNumber" label="Student Aadhaar card no." options={{ inputMode: "numeric", placeholder: "12-digit Aadhaar number" }} />
        <Field name="apparId" label="APPAR ID" options={{ inputMode: "numeric", placeholder: "12-digit APPAR ID" }} />
        <Field name="penId" label="PEN ID" options={{ inputMode: "numeric", placeholder: "11-digit PEN ID" }} />
        <Field name="admissionNumber" label="Admission no." options={{ inputMode: "numeric", placeholder: "Enter admission number" }} />
        <Field name="admissionDate" label="Date of admission" options={{ type: "date", hint: "Format: YYYY-MM-DD" }} />
      </Section>

      <Section step="05" title="Family & personal details">
        <Field name="fatherName" label="Father's name" options={{ placeholder: "Enter father's name" }} />
        <Field name="motherName" label="Mother's name" options={{ placeholder: "Enter mother's name" }} />
        <Field name="religion" label="Religion" />
        <Field name="caste" label="Caste" />
        <Field name="bloodGroup" label="Blood group" options={{ placeholder: "e.g., O+" }}>
          <input id="bloodGroup" name="bloodGroup" list="blood-groups" value={input.bloodGroup} placeholder="e.g., O+" maxLength={250}
            onChange={(event) => update("bloodGroup", event.target.value)} aria-invalid={!!visibleError("bloodGroup")}
            aria-describedby={visibleError("bloodGroup") ? "bloodGroup-error" : undefined} />
        </Field>
        <datalist id="blood-groups">{bloodGroups.map((value) => <option key={value} value={value} />)}</datalist>
      </Section>

      <Section step="06" title="Bank information">
        <Field name="bankNameAddress" label="Bank name & address" options={{ wide: true }}>
          <textarea id="bankNameAddress" name="bankNameAddress" rows={3} maxLength={250} value={input.bankNameAddress}
            placeholder="Enter bank name, branch, and address" onChange={(event) => update("bankNameAddress", event.target.value)}
            aria-invalid={!!visibleError("bankNameAddress")} aria-describedby={visibleError("bankNameAddress") ? "bankNameAddress-error" : undefined} />
        </Field>
      </Section>

      <Section step="07" title="Notes & observations" trailing={<small>{input.notes.length} / 300</small>}>
        <Field name="notes" label="Notes" options={{ wide: true, hint: "Confidential educator notes · Private" }}>
          <textarea id="notes" name="notes" rows={4} maxLength={300} value={input.notes}
            placeholder="Add classroom observations, medical notes, or guardian preferences..."
            onChange={(event) => update("notes", event.target.value)} aria-invalid={!!visibleError("notes")}
            aria-describedby={visibleError("notes") ? "notes-error" : "notes-hint"} />
        </Field>
      </Section>
    </fieldset>
    {error && <div className="alert" role="alert">{error}</div>}
    <div className="form-footer"><span className="muted">Saved securely to your school in Firebase.</span><div className="actions">
      {!saving && <Link className="button secondary" href={student ? `/students/${student.id}` : "/students"}>Cancel</Link>}
      <button className="button primary" disabled={saving}>{saving ? "Saving to Firebase..." : student ? "Update student" : "Save student"}</button>
    </div></div>
  </form></FormContext.Provider>;
}

function Field({ name, label, options = {}, children }: { name: Key; label: string; options?: FieldOptions; children?: ReactNode }) {
  const { input, visibleError, update } = useContext(FormContext)!;
  const fieldError = visibleError(name);
  const describedBy = fieldError ? `${name}-error` : options.hint ? `${name}-hint` : undefined;
  return <div className={`field ${options.wide ? "span-two" : ""}`}>
    <label htmlFor={name}>{label}{options.required && <span className="required"> *</span>}</label>
    {children ?? <input id={name} name={name} type={options.type ?? "text"} value={input[name]}
      onChange={(event) => update(name, event.target.value)} required={options.required}
      disabled={options.disabled} placeholder={options.placeholder} inputMode={options.inputMode}
      max={name === "birthday" ? todayISO() : undefined} maxLength={250}
      aria-invalid={!!fieldError} aria-describedby={describedBy} />}
    {fieldError ? <small id={`${name}-error`} className="field-error">{fieldError}</small>
      : options.hint && <small id={`${name}-hint`}>{options.hint}</small>}
  </div>;
}

function Section({ step, title, trailing, children }: { step: string; title: string; trailing?: ReactNode; children: ReactNode }) {
  return <section className="form-section">
    <div className="section-heading"><span className="step">{step}</span><h2>{title}</h2>{trailing && <span className="section-trailing">{trailing}</span>}</div>
    <div className="form-grid">{children}</div>
  </section>;
}
