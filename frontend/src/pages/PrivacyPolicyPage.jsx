export default function PrivacyPolicyPage({ onBackToShop }) {
  return (
    <main className="catalog-main">
      <article className="profile-panel-card policy-article policy-left-aligned">
        <span className="drawer-eyebrow">Legal &amp; Compliance</span>
        <h1 className="pdp-title">Privacy Policy</h1>
        <p className="sub-meta" style={{ marginBottom: '20px' }}>
          How Subh Collection Collects, Protects &amp; Uses Your Personal Information
        </p>

        <div className="policy-blocks">
          <section className="policy-block">
            <h3>1. What We Collect</h3>
            <div className="policy-sub-data">
              <p>
                We collect personal information you voluntarily provide—such as your full name,
                email address, mobile number, shipping and billing addresses, and order preferences—when
                you register an account, save delivery addresses, submit product reviews, or place an
                order on Subh Collection (subhcollection.com).
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>2. How We Use It</h3>
            <div className="policy-sub-data">
              <p>
                We use your data strictly to verify and fulfill orders, generate GST-compliant
                invoices, dispatch shipments across India, send order and AWB tracking updates, and
                improve our storefront experience. We never sell, rent, or trade your personal
                information with third parties for marketing purposes.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>3. Payment Security</h3>
            <div className="policy-sub-data">
              <p>
                Online payments (UPI, Debit/Credit Cards, and NetBanking) are processed securely
                through PCI-DSS compliant payment gateways (PayU India). Subh Collection never
                stores your full card numbers, CVV, bank credentials, or UPI PINs on our servers.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>4. Logistics &amp; Essential Service Partners</h3>
            <div className="policy-sub-data">
              <p>
                To deliver your Kanha poshak, kids ethnic wear, and home decor orders, we share only
                necessary fulfillment details (recipient name, phone number, delivery address, and
                order value) with authorized courier and logistics partners.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>5. Cookies, Local Storage &amp; Tracking</h3>
            <div className="policy-sub-data">
              <p>
                We use essential browser storage and cookies to keep you signed in, preserve your
                shopping bag items across sessions, and monitor storefront performance and
                reliability. You can clear or disable cookies anytime through your browser settings.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>6. Data Retention &amp; Security</h3>
            <div className="policy-sub-data">
              <p>
                We protect your account with encrypted sessions and hashed passwords, and retain
                order and invoice records only as long as required for warranty support, dispute
                resolution, and applicable Indian tax and accounting laws.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>7. Your Privacy Rights</h3>
            <div className="policy-sub-data">
              <p>
                You can view, update, or delete your saved addresses and profile details directly in
                your <strong>My Profile</strong> dashboard, or contact us anytime to request access,
                correction, or deletion of your personal data in accordance with applicable Indian
                data protection standards (DPDP Act) as well as GDPR and CCPA principles.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>8. Changes to Policy</h3>
            <div className="policy-sub-data">
              <p>
                We may update this Privacy Policy occasionally to reflect operational, legal, or
                payment gateway updates. Any changes take effect immediately when posted on this
                page.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>9. Contact Us</h3>
            <div className="policy-sub-data">
              <p>
                For any privacy or data-related questions, reach out to us at{' '}
                <strong>support@subhcollection.com</strong> or{' '}
                <strong>subhcollection2@gmail.com</strong>.
              </p>
            </div>
          </section>
        </div>

        <div className="policy-last-updated">
          Last updated: November 26, 2026
        </div>
      </article>
    </main>
  );
}