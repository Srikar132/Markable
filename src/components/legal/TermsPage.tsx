import { Link } from "react-router-dom";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/site";
import { LegalLayout, LegalSection } from "./LegalLayout";

const TermsPage = () => (
  <LegalLayout title="Terms of Service">
    <LegalSection title="Agreement">
      <p>
        These terms govern your use of Markable ({SITE_URL}). By using the service you agree to them. If you do not agree, please do not use
        Markable. Our <Link to="/privacy">Privacy Policy</Link> explains how we handle information.
      </p>
    </LegalSection>

    <LegalSection title="The service">
      <p>
        Markable lets you write Markdown, preview it, edit it together with others in shared sessions, and export it. Sessions are identified
        by a code in the link. Anyone who has a session&apos;s code (and its password, if set) can read and edit it, so share links only with
        people you trust.
      </p>
    </LegalSection>

    <LegalSection title="Accounts">
      <p>
        You can use most of Markable without an account. Signing in with Google is needed to keep a session from expiring. You are
        responsible for activity under your account. The account that makes a session permanent owns it, and only that account can change its
        settings. We may limit the number of permanent sessions per account.
      </p>
    </LegalSection>

    <LegalSection title="Your content">
      <p>
        You keep ownership of what you write. You give us the limited permission needed to store, transmit and display it to operate the
        service, including to the other people you share it with. You are responsible for your content and for having the right to use it.
      </p>
    </LegalSection>

    <LegalSection title="Acceptable use">
      <p>Do not use Markable to:</p>
      <ul>
        <li>store or share anything unlawful, infringing, harmful, or that exploits or endangers others,</li>
        <li>distribute malware or attempt to disrupt, overload, probe or gain unauthorized access to the service or other users&apos; sessions,</li>
        <li>guess session codes, bypass limits, or scrape the service at scale,</li>
        <li>store highly sensitive data such as payment card numbers or government IDs.</li>
      </ul>
      <p>We may remove content or block access that breaks these rules, without notice where needed to protect the service or others.</p>
    </LegalSection>

    <LegalSection title="Expiry, availability and backups">
      <p>
        Temporary sessions are deleted automatically after 1 to 3 days of inactivity. &quot;Never&quot; expiry means a session is not deleted
        automatically; it is <strong>not a backup and not a guarantee of availability</strong>. We may suffer outages or data loss. Export
        anything important and keep your own copies.
      </p>
    </LegalSection>

    <LegalSection title="No warranty">
      <p>
        Markable is provided &quot;as is&quot; and &quot;as available&quot;, without warranties of any kind, express or implied, including
        fitness for a particular purpose, reliability or non-infringement.
      </p>
    </LegalSection>

    <LegalSection title="Limitation of liability">
      <p>
        To the extent permitted by law, Markable and its operator are not liable for indirect, incidental or consequential damages, or for
        loss of data, profits or goodwill, arising from your use of the service. Where liability cannot be excluded, it is limited to the
        amount you paid to use Markable, which is zero for the free service.
      </p>
    </LegalSection>

    <LegalSection title="Termination">
      <p>
        You can stop using Markable at any time and may ask us to delete your data. We may suspend or end access to the service, or to
        specific sessions or accounts, if these terms are broken or to protect the service.
      </p>
    </LegalSection>

    <LegalSection title="Changes">
      <p>
        We may update these terms or the service. The date above shows the latest version. Continuing to use Markable after changes means you
        accept them.
      </p>
    </LegalSection>

    <LegalSection title="Contact">
      <p>
        Questions about these terms: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalSection>
  </LegalLayout>
);

export default TermsPage;
