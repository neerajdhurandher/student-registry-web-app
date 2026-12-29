import type { Metadata } from "next";
const contactEmail = "abc@gmail.com";

export const metadata: Metadata = {
  title: "Support | Student Registry",
  description: "About Student Registry, its privacy policy, and how to get in touch.",
};

export default function SupportPage() {
  return <main className="content support-page">
    <h1>Support</h1>
    <nav className="support-nav" aria-label="Support sections"><a href="#about">About</a><a href="#privacy-policy">Privacy Policy</a><a href="#contact">Contact</a></nav>

    <section id="about" className="panel support-section">
      <h2>About</h2>
      <p>Student Registry helps teachers keep their school&apos;s student records organized. It is available as an Android app and as this web app for laptops and desktop computers, and both share the same cloud records.</p>
      <h3>Android app features</h3>
      <ul>
        <li>Add, edit, search, and filter student records</li>
        <li>Cloud sync for your school&apos;s records</li>
        <li>Export student lists and share student details</li>
        <li>Birthday reminders</li>
      </ul>
      <h3>Android app link</h3>
      <p>The store listing is coming soon.</p>
    </section>

    <section id="privacy-policy" className="panel support-section">
      <h2>Privacy Policy</h2>
      <small>Last updated: <time dateTime="2026-12-29">29 December 2026</time></small>

      <h3>Information we handle</h3>
      <ul>
        <li><strong>Your account:</strong> Google Sign-In is used for authentication. We receive your name, email address, and basic Google profile details. We never see your Google password.</li>
        <li><strong>Student records:</strong> the details teachers enter, such as name, date of birth, age, phone, email, class, and notes. Records can also include optional sensitive details: parents&apos; names and phone numbers, address, Aadhaar, APPAR and PEN IDs, admission number, religion, caste, blood group, and bank details.</li>
        <li><strong>School records:</strong> school name, address, and the email addresses of assigned teachers.</li>
      </ul>

      <h3>How it is used and stored</h3>
      <ul>
        <li>Data is used only to provide the registry to you and your school.</li>
        <li>It is stored in Google Cloud Firestore, encrypted in transit and at rest.</li>
        <li>It is not sold or used for advertising.</li>
        <li>Teachers assigned to a school can view, change, and delete that school&apos;s student records. School administrators manage who is assigned.</li>
      </ul>

      <h3>Web app</h3>
      <ul>
        <li>Student records and your login session are kept in memory only, not in browser storage. Reloading the page signs you out of the app; Google may still remember your Google account.</li>
        <li>The web app does not include analytics or advertising trackers.</li>
        <li>Fonts are loaded from Google Fonts, so your browser sends Google standard request information such as your IP address. Our hosting provider may also keep standard server logs.</li>
      </ul>

      <h3>Android app</h3>
      <ul>
        <li>Records are also saved on your device, and may be included in your device&apos;s backup.</li>
        <li>Firebase Analytics collects app usage and device information.</li>
        <li>Internet and network permissions are used for sign-in and sync. The notification permission is used for reminders such as birthdays.</li>
        <li>Files you export and details you share leave the app, and you are responsible for where they go.</li>
      </ul>

      <h3>Retention, deletion, and your responsibilities</h3>
      <ul>
        <li>Records are kept until a teacher or administrator deletes them. An Android device holding an older copy may upload a deleted record again when it syncs.</li>
        <li>Schools and teachers should collect only what they need and obtain any consent required, including from parents or guardians for children&apos;s information.</li>
        <li>To ask for access, correction, or deletion, contact your school or email <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.</li>
      </ul>
      <p>These protections help keep your data safe and secure.</p>
    </section>

    <section id="contact" className="panel support-section">
      <h2>Contact</h2>
      <p>Email: <a href={`mailto:${contactEmail}`}>{contactEmail}</a></p>
    </section>
    <footer className="support-footer"><small>Made with ❤️ by Neeraj Dhurandher</small></footer>
  </main>;
}
