import { Link } from "react-router-dom";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/site";
import { LegalLayout, LegalSection } from "./LegalLayout";

const PrivacyPage = () => (
  <LegalLayout title="Privacy Policy">
    <LegalSection title="Overview">
      <p>
        Markable ({SITE_URL}) is a Markdown editor with live preview, shared editing sessions and PDF export. This policy explains what
        information Markable handles, why, and the choices you have. We collect only what the service needs, and we do not sell your data or
        show ads.
      </p>
    </LegalSection>

    <LegalSection title="Using Markable without an account">
      <p>You do not need an account to write, share or join a session. Without signing in:</p>
      <ul>
        <li>
          <strong>Your documents</strong> are stored on our server so that people with the session link can edit together. They are deleted
          automatically after 1 to 3 days without activity (24 hours by default).
        </li>
        <li>
          <strong>A copy on your device</strong> (browser storage, IndexedDB and localStorage) lets the editor work offline and remember your
          display name and recent state.
        </li>
        <li>
          <strong>Session passwords</strong>, if you set one, are stored only as a salted hash. We cannot read them.
        </li>
        <li>
          <strong>Network details</strong> such as your IP address are used briefly in server memory to limit abuse (rate limiting). We do
          not store them in our database. Our hosting providers may keep standard server logs that include IP addresses.
        </li>
      </ul>
    </LegalSection>

    <LegalSection title="Connecting AI assistants">
      <p>
        You can create a key for an AI app and choose which of your permanent sessions it may read or edit. What it reads goes to the company
        behind the app, under its own privacy policy. We store a name for the key, a hash of it, the sessions you chose, when it was last used
        and what the app calls itself. You can change the choice or remove the key at any time, and everyone in a session sees the assistant
        listed while it is working there.
      </p>
    </LegalSection>

    <LegalSection title="Signing in with Google">
      <p>
        Signing in is optional and is only needed to keep a session from expiring (&quot;Never&quot; expiry) and to use your account page. When you
        sign in with Google we receive:
      </p>
      <ul>
        <li>your <strong>name</strong>, <strong>email address</strong> and <strong>profile picture</strong> link,</li>
        <li>your Google <strong>account identifier</strong> (a unique ID).</li>
      </ul>
      <p>We use this only to:</p>
      <ul>
        <li>show your name and avatar in the app, and your name to other people in a session you have open,</li>
        <li>make you the owner of the permanent sessions you create, so only you can change their settings,</li>
        <li>list those sessions on your account page and limit the number of permanent sessions per account.</li>
      </ul>
      <p>
        We store your account identifier and email address on each permanent session you own. We keep a sign-in cookie in your browser
        for 14 days so you stay signed in; signing out removes it. We do not post to your Google account and we do not read
        your Google contacts, files or email.
      </p>
      <p>
        Markable&apos;s use of information received from Google APIs adheres to the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements.
      </p>
    </LegalSection>

    <LegalSection title="Cookies and local storage">
      <p>
        Markable does not set advertising or tracking cookies and uses no analytics. It sets functional cookies when you sign in (14 days)
        and when you open a password-protected session (30 days). Your browser also stores the editor copy, your profile while signed
        in, and a flag noting you have visited. Google&apos;s
        sign-in button may set its own cookies, governed by Google&apos;s policies.
      </p>
    </LegalSection>

    <LegalSection title="Who processes data for us">
      <ul>
        <li><strong>Vercel</strong> hosts the website.</li>
        <li><strong>Amazon Web Services</strong> (Stockholm, EU) hosts the session server and database.</li>
        <li><strong>Google</strong> provides sign-in (Google Identity Services) and the fonts used by the site, which your browser loads from Google.</li>
      </ul>
      <p>We do not share your data with anyone else, except where the law requires it.</p>
    </LegalSection>

    <LegalSection title="How long we keep data">
      <ul>
        <li>Temporary sessions and their content are deleted after their expiry (1 to 3 days of inactivity).</li>
        <li>Permanent sessions are kept until you change them to expire, or ask us to delete them.</li>
        <li>
          When you use <strong>Stop keeping</strong> on your account page, the session loses its owner and your account identifier and email are
          removed from it.
        </li>
        <li>Permanent sessions are not a backup. Keep your own copy of anything important by exporting it.</li>
      </ul>
    </LegalSection>

    <LegalSection title="Your choices and rights">
      <p>
        You can access, correct or delete your information by contacting us. You can export your Markdown at any time, remove a session&apos;s
        ownership from the dashboard, clear Markable&apos;s browser storage, and revoke Markable&apos;s access in your{" "}
        <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">Google Account permissions</a>. Depending on where you
        live, you may have further rights, such as objecting to processing or lodging a complaint with a data protection authority.
      </p>
    </LegalSection>

    <LegalSection title="Security">
      <p>
        Connections use HTTPS, passwords are hashed, and sign-in tokens are stored on our server only as hashes. No online service is perfectly secure, so
        do not store highly sensitive secrets in a session.
      </p>
    </LegalSection>

    <LegalSection title="Children">
      <p>Markable is not directed at children under 13, and we do not knowingly collect their personal information.</p>
    </LegalSection>

    <LegalSection title="Changes">
      <p>
        We may update this policy. The date above shows the latest version, and significant changes will be announced on this page. See also
        our <Link to="/terms">Terms of Service</Link>.
      </p>
    </LegalSection>

    <LegalSection title="Contact">
      <p>
        Questions or requests about your data: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalSection>
  </LegalLayout>
);

export default PrivacyPage;
