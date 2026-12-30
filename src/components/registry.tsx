"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { errorMessage, getFirebase } from "@/lib/firebase";
import { deleteStudent, saveStudent } from "@/lib/records";
import { extraFields, filterStudents, readStudent, studentAge, type School, type Student } from "@/lib/students";
import StudentForm from "./student-form";

function Brand() {
  return <div className="brand"><span className="brand-mark" aria-hidden="true">SR</span><div>Student Registry<small>Your academic workspace</small></div></div>;
}

function Loading({ text = "Opening your workspace..." }: { text?: string }) {
  return <div className="empty-state" role="status"><span className="spinner" /><h2>{text}</h2><p>Please wait while we connect to Firebase.</p></div>;
}

function studentUrl(id: string, edit = false) {
  return `/students/${edit ? "edit" : "view"}/?id=${encodeURIComponent(id)}`;
}

export default function Registry({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const pathname = usePathname().replace(/\/$/, "") || "/";

  useEffect(() => {
    try {
      return onAuthStateChanged(getFirebase().auth, setUser, (failure) => setError(errorMessage(failure)));
    } catch (failure) { setError(errorMessage(failure)); }
  }, []);

  useEffect(() => {
    if (user === null && pathname !== "/login" && pathname !== "/support") router.replace("/login");
    if (user && (pathname === "/login" || pathname === "/")) router.replace("/students");
  }, [user, pathname, router]);

  async function login() {
    setBusy(true); setError("");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(getFirebase().auth, provider);
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }

  if (pathname === "/support") return <div className="app-layout">
    <Sidebar user={user} active="support" authError={error} />
    <div className="workspace"><header className="topbar"><span>Teacher workspace <span className="divider">/</span> <strong>Support</strong></span></header>{children}</div>
  </div>;
  if (user) return <><Workspace key={user.uid} user={user} />{children}</>;
  return <><main className="login-layout">
    <section className="login-story"><Brand /><div><span className="eyebrow">LESS ADMIN. MORE TEACHING.</span>
      <h1>Every student.<br />One organized<br />workspace.</h1><p>Your school's records, now easier to manage from your laptop or desktop.</p>
      <div className="story-features"><span>01 &nbsp; Add records with room to work</span><span>02 &nbsp; Find the right student in seconds</span><span>03 &nbsp; Stay connected to your Android app</span></div>
    </div><small>Built for teachers. Designed for clarity.</small></section>
    <section className="login-side"><div className="login-card"><span className="eyebrow">WELCOME TO YOUR REGISTRY</span><h2>Good to see you.</h2>
      <p>Sign in with the Google account assigned to your school to access your students.</p>
      {user === undefined && !error ? <Loading text="Connecting..." /> : <>
        <button className="button google-button" onClick={login} disabled={busy}><span className="google-g" aria-hidden="true">G</span>{busy ? "Signing in..." : "Continue with Google"}</button>
        {error && <div className="alert" role="alert">{error}</div>}
      </>}
      <div className="privacy-note"><strong>Your data stays in Firebase.</strong><p>No student records or login sessions are saved in browser storage. Reloading the page requires signing in again.</p><p><Link href="/support#privacy-policy">Privacy Policy</Link> &middot; <Link href="/support">Support</Link></p></div>
    </div><small className="muted">Student Registry &middot; Teacher workspace</small></section>
  </main>{children}</>;
}

function Sidebar({ user, active, authError = "" }: { user: User | null | undefined; active: "students" | "support"; authError?: string }) {
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setSigningOut(true); setError("");
    try { await signOut(getFirebase().auth); }
    catch (failure) { setError(errorMessage(failure)); setSigningOut(false); }
  }

  return <aside className="sidebar"><Brand /><span className="nav-label">WORKSPACE</span>
    {user && <Link className={`nav-link${active === "students" ? " active" : ""}`} href="/students" aria-current={active === "students" ? "page" : undefined}><span aria-hidden="true">▦</span> Students</Link>}
    <Link className={`nav-link support-link${active === "support" ? " active" : ""}`} href="/support" aria-current={active === "support" ? "page" : undefined}><span aria-hidden="true">?</span> Support</Link>
    <div className="sidebar-note"><strong>A little more organized.</strong><p>Your Android and web apps share the same Firebase records.</p><span className="cloud-tag">Cloud workspace</span></div>
    {user ? <>
      <div className="profile"><span className="avatar">{(user.displayName ?? user.email ?? "T").slice(0, 1).toUpperCase()}</span><div><strong>{user.displayName || "Teacher"}</strong><small>{user.email}</small></div></div>
      <button className="logout" onClick={logout} disabled={signingOut}>{signingOut ? "Signing out..." : "Sign out"}</button>
    </> : user === null || authError ? <Link className="button primary sidebar-signin" href="/login">Sign in</Link> : <small className="sidebar-auth-status" role="status">Checking sign-in...</small>}
    {(error || authError) && <div className="alert" role="alert">{error || authError}</div>}
  </aside>;
}

function Workspace({ user }: { user: User }) {
  const [schools, setSchools] = useState<School[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    if (!user.email || !user.emailVerified) {
      setError("A verified Google email address is required to access school records."); setLoading(false); return;
    }
    return onSnapshot(query(collection(getFirebase().db, "schools"), where("teachers", "array-contains", user.email)),
      { includeMetadataChanges: true }, (snapshot) => {
        if (snapshot.metadata.fromCache) return;
        try {
          const next = snapshot.docs.map((record) => {
            const data = record.data();
            if (typeof data.name !== "string") throw new Error(`School ${record.id} has an invalid name. Contact an administrator.`);
            return { id: record.id, name: data.name, address: typeof data.address === "string" ? data.address : "", isActive: data.isActive !== false };
          }).filter((school) => school.isActive).sort((a, b) => a.name.localeCompare(b.name));
          setSchools(next); setLoading(false); setError("");
        } catch (failure) { setSchools([]); setError(errorMessage(failure)); setLoading(false); }
      }, (failure) => { setSchools([]); setError(errorMessage(failure)); setLoading(false); });
  }, [user]);

  const school = schools.find((item) => item.id === selectedId) ?? schools[0];
  return <div className="app-layout">
    <Sidebar user={user} active="students" />
    <div className="workspace"><header className="topbar"><span>Teacher workspace <span className="divider">/</span> <strong>Students</strong></span>
      {schools.length > 0 && <label className="school-select"><span>School</span><select value={school?.id ?? ""} onChange={(event) => { setSelectedId(event.target.value); router.push("/students"); }}>
        {schools.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
    </header><main className="content">
      {error ? <div className="alert" role="alert">{error}</div> : loading ? <Loading text="Loading your schools..." /> :
        !school ? <div className="panel empty-state"><span className="empty-icon" aria-hidden="true">SR</span><h2>No school assigned yet</h2>
          <p>Ask your school administrator to add <strong>{user.email}</strong> to an active school&apos;s teacher list in the Android app or Firebase.</p></div> :
          <Suspense fallback={<Loading text="Loading student page..." />}><SchoolWorkspace key={school.id} school={school} user={user} /></Suspense>}
    </main></div>
  </div>;
}

function SchoolWorkspace({ school, user }: { school: School; user: User }) {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [ageGroup, setAgeGroup] = useState("all");
  const [classFilter, setClassFilter] = useState("");
  const [notice, setNotice] = useState("");
  const [online, setOnline] = useState(true);
  const [retry, setRetry] = useState(0);
  const pathname = usePathname().replace(/\/$/, "") || "/";
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update(); window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  useEffect(() => {
    setLoading(true); setError("");
    return onSnapshot(query(collection(getFirebase().db, "students"), where("schoolId", "==", school.id)),
      { includeMetadataChanges: true }, (snapshot) => {
        if (snapshot.metadata.fromCache) return;
        try { setStudents(snapshot.docs.map((record) => readStudent(record.id, record.data()))); setError(""); }
        catch (failure) { setStudents([]); setError(errorMessage(failure)); }
        setLoading(false);
      }, (failure) => { setStudents([]); setError(errorMessage(failure)); setLoading(false); });
  }, [school.id, retry]);

  const id = searchParams.get("id");
  const isNew = pathname === "/students/new";
  const student = students.find((item) => item.id === id);
  const isList = pathname === "/students" || pathname === "/" || pathname === "/login";
  const isEdit = pathname === "/students/edit";
  const validRoute = isList || isNew || pathname === "/students/view" || isEdit;
  const filtered = filterStudents(students, search, ageGroup, classFilter);
  const under18 = students.filter((item) => studentAge(item) < 18).length;

  return <>
    {!online && <div className="alert" role="alert">You are offline. Displayed records may be out of date. Reconnect to add, edit, or delete students.</div>}
    {notice && <div className="notice" role="status">{notice}<button aria-label="Dismiss notification" onClick={() => setNotice("")}>×</button></div>}
    {error ? <div className="alert" role="alert">{error}<button className="button secondary" onClick={() => setRetry((value) => value + 1)}>Retry</button></div> :
      loading ? <Loading text="Loading student records..." /> :
      !validRoute ? <div className="panel empty-state"><h2>Page not found</h2><Link href="/students">Back to students</Link></div> :
      isList ? <>
        <div className="page-heading"><div><span className="eyebrow">{school.name}</span><h1>Students <span className="count-badge">{students.length}</span></h1><p>A clear view of every student. A little less paperwork.</p></div><Link href="/students/new" className="button primary"><span aria-hidden="true">+</span> Add student</Link></div>
        <div className="stats-grid"><Stat label="Total students" value={students.length} caption="In your school registry" /><Stat label="Under 18" value={under18} caption="Younger learners" /><Stat label="18 and above" value={students.length - under18} caption="Adult students" /></div>
        <section className="panel directory"><div className="directory-header"><div><h2>Student directory</h2><p>Find, review, and manage student information.</p></div><span className="cloud-tag">Firebase connected</span></div>
          <div className="toolbar"><label className="search-field"><span className="sr-only">Search students</span><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, phone, email or admission no." /></label>
            <label><span className="sr-only">Age group</span><select value={ageGroup} onChange={(event) => setAgeGroup(event.target.value)}><option value="all">All ages</option><option value="under18">Under 18</option><option value="adult">18 and above</option></select></label>
            <label><span className="sr-only">Class filter</span><select value={classFilter} onChange={(event) => setClassFilter(event.target.value)}><option value="">All classes</option>{[...new Set(students.map((item) => item.studentClass).filter(Boolean))].sort().map((value) => <option key={value}>{value}</option>)}</select></label>
          </div>
          {!filtered.length ? <div className="empty-state"><span className="empty-icon" aria-hidden="true">SR</span><h2>{students.length ? "No matching students" : "Your registry starts here"}</h2><p>{students.length ? "Try another search or clear your filters." : "Add your first student to get started. Records will appear here and in your Android app after it refreshes."}</p>
            {students.length ? <button className="button secondary" onClick={() => { setSearch(""); setAgeGroup("all"); setClassFilter(""); }}>Clear filters</button> : <Link href="/students/new" className="button primary">Add your first student</Link>}</div> :
            <div className="table-scroll"><table><thead><tr><th>Student</th><th>Class / section</th><th>Age</th><th>Contact</th><th>Admission no.</th><th><span className="sr-only">View record</span></th></tr></thead><tbody>
              {filtered.map((item) => <tr key={item.id}><td><Link className="student-link" href={studentUrl(item.id)}><span className="avatar student-avatar">{item.name.slice(0, 1).toUpperCase()}</span><span><strong>{item.name}</strong><small>{item.email || "No email added"}</small></span></Link></td>
                <td>{item.studentClass || "—"} {item.studentClass && item.section && <span className="section-badge">{item.section}</span>}</td><td>{studentAge(item)} <small>years</small></td><td>{item.contact || "—"}</td><td>{item.admissionNumber || "—"}</td><td><Link className="view-link" href={studentUrl(item.id)} aria-label={`View ${item.name}`}>View →</Link></td></tr>)}
            </tbody></table></div>}
          <div className="table-footer">Showing {filtered.length} of {students.length} students<span>School records &middot; Cloud only</span></div>
        </section>
      </> : isNew || (student && isEdit) ? <>
        <Link className="back-link" href={isNew ? "/students" : studentUrl(student!.id)}>← {isNew ? "Back to students" : "Back to student"}</Link>
        <div className="page-heading"><div><span className="eyebrow">{school.name}</span><h1>{isNew ? "Add a student" : "Edit student"}</h1><p>{isNew ? "A new record, a fresh start. Let's get the details right." : "Keep your student's information up to date."}</p></div></div>
        <StudentForm key={isNew ? "new" : student!.id} student={isNew ? undefined : student} onSave={async (input, original) => {
          if (!navigator.onLine) throw new Error("Reconnect to the internet before saving.");
          const savedId = await saveStudent(user, school.id, input, original);
          setNotice(isNew ? "Student added successfully." : "Student details updated.");
          router.push(isNew ? "/students" : studentUrl(savedId));
        }} />
      </> : student ? <StudentDetails key={student.id} student={student} online={online} onDeleted={() => { setNotice("Student deleted."); router.push("/students"); }} /> :
        <div className="panel empty-state"><h2>Student not found</h2><p>This record may have been removed or belongs to another school.</p><Link href="/students" className="button secondary">Back to students</Link></div>}
  </>;
}

function Stat({ label, value, caption }: { label: string; value: number; caption: string }) {
  return <div className="stat-card"><span>{label}</span><strong>{value}</strong><small>{caption}</small></div>;
}

function StudentDetails({ student, online, onDeleted }: { student: Student; online: boolean; onDeleted: () => void }) {
  const [pendingDeletion, setPendingDeletion] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (pendingDeletion && !dialog.current?.open) dialog.current?.showModal();
  }, [pendingDeletion]);

  async function remove(target: Student) {
    setDeleting(true); setError("");
    try {
      if (!navigator.onLine) throw new Error("Reconnect to the internet before deleting.");
      await deleteStudent(target); onDeleted();
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setDeleting(false); }
  }

  const fields = [
    ["Birthday", student.birthday], ["Age", `${studentAge(student)} years`], ["Contact", student.contact],
    ["Email", student.email], ["Class", student.studentClass], ["Section", student.section],
    ["Stream / major", student.major], ...extraFields.map(([key, label]) => [label, student[key]]),
  ];
  return <>
    <Link className="back-link" href="/students">← Back to students</Link>
    <div className="page-heading"><div><span className="eyebrow">STUDENT RECORD</span><h1>{student.name}</h1><p>All the details, in one place.</p></div><div className="actions"><button className="button danger-outline" onClick={() => setPendingDeletion(student)} disabled={!online}>Delete student</button><Link className="button primary" href={studentUrl(student.id, true)}>Edit details</Link></div></div>
    <section className="panel detail-panel"><div className="detail-title"><span className="avatar large-avatar">{student.name.slice(0, 1).toUpperCase()}</span><div><h2>{student.name}</h2><p>{student.studentClass ? `Class ${student.studentClass} · ${student.section}` : "Student profile"}</p></div></div>
      <dl className="details-grid">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>)}</dl>
      <div className="detail-notes"><h3>Notes</h3><p>{student.notes || "No notes added yet."}</p></div>
      <small className="muted">Last updated {new Date(student.updatedAt).toLocaleString()}</small>
    </section>
    {pendingDeletion && <dialog ref={dialog} className="modal panel" aria-labelledby="delete-title" onCancel={(event) => {
      if (deleting) event.preventDefault();
      else { setPendingDeletion(null); setError(""); }
    }}>
      <h2 id="delete-title">Delete {pendingDeletion.name}?</h2><p>This permanently deletes the student from Firebase and the shared school registry. This cannot be undone.</p>
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="actions"><button autoFocus className="button secondary" disabled={deleting} onClick={() => { setPendingDeletion(null); setError(""); }}>Keep student</button><button className="button danger" disabled={deleting} onClick={() => remove(pendingDeletion)}>{deleting ? "Deleting..." : "Delete permanently"}</button></div>
    </dialog>}
  </>;
}
