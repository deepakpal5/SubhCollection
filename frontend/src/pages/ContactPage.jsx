import { useState } from 'react';

export default function ContactPage({ onBackToShop }) {
  const [inquirySent, setInquirySent] = useState(false);
  const [inquiryForm, setInquiryForm] = useState({
    name: '',
    email: '',
    phone: '',
    orderNumber: '',
    topic: 'Order & Shipment Tracking',
    message: ''
  });

  function handleContactSubmit(e) {
    e.preventDefault();
    setInquirySent(true);
    setInquiryForm({
      name: '',
      email: '',
      phone: '',
      orderNumber: '',
      topic: 'Order & Shipment Tracking',
      message: ''
    });
  }

  return (
    <main className="catalog-main">
      <div className="contact-page-shell">
        {/* Top Hero Header */}
        <header className="contact-hero-card">
          <div className="contact-hero-top">
            <span className="drawer-eyebrow">Subh Collection · Customer Care</span>
           
          </div>
          <h1 className="contact-main-title">Contact Us</h1>
          <p className="contact-hero-subtitle">
            Have a question about Kanha Ji poshak sizing, bulk festive bookings, or your shipment tracking? Our support team is ready to assist you.
          </p>
        </header>

        {/* Two-Column Official Layout */}
        <div className="contact-two-col">
          {/* Left Column: Official Support Channels */}
          <div className="contact-info-stack">
            <div className="contact-info-card">
              <div className="contact-card-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m3 7 9 6 9-6" />
                </svg>
              </div>
              <div>
                <h3>Official Email Support</h3>
                <p className="contact-detail-line">
                  <a href="mailto:support@subhcollection.com">support@subhcollection.com</a>
                </p>
                <p className="contact-detail-line">
                  <a href="mailto:subhcollection2@gmail.com">subhcollection2@gmail.com</a>
                </p>
                <span className="contact-meta-note">Typical response within 24 business hours</span>
              </div>
            </div>

            <div className="contact-info-card">
              <div className="contact-card-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
              </div>
              <div>
  <h3>Support &amp; Dispatch Hours</h3>
  <p className="contact-detail-line">
    <strong>24×7 Customer Support</strong>
  </p>
  <span className="contact-meta-note">Orders dispatched Monday – Saturday</span>
</div>
            </div>

            <div className="contact-info-card">
              <div className="contact-card-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z" />
                  <circle cx="12" cy="11" r="2.2" />
                </svg>
              </div>
              <div>
                <h3>Registered Office &amp; Dispatch Center</h3>
                <p className="contact-detail-line">
                  Subh Collection, Main Market, Shamli, Uttar Pradesh – 247776, India
                </p>
                <span className="contact-meta-note">Pan-India insured courier dispatch</span>
              </div>
            </div>

            <div className="contact-tip-banner">
              <strong>Tip for Faster Assistance:</strong> Keep your Order Number (e.g.,{' '}
              <code>SUBH-2026-XXXX</code>) handy when inquiring about AWB tracking, size exchanges,
              or damaged-item replacements.
            </div>
          </div>

          {/* Right Column: Official Inquiry Form */}
          <section className="contact-form-panel">
            <div className="contact-form-head">
              <span className="drawer-eyebrow">Direct Inquiry</span>
              <h2>Send Us a Message</h2>
              <p className="sub-meta">
                Fill out the form below and our support desk will get back to you promptly.
              </p>
            </div>

            {inquirySent ? (
              <div className="contact-success-card">
                <div className="contact-success-check">✓</div>
                <h3>Message Received</h3>
                <p>
                  Thank you for contacting <strong>Subh Collection</strong>. Our support team has
                  logged your inquiry and will reply to your email within 24 hours.
                </p>
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => setInquirySent(false)}
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="admin-form">
                <div className="form-grid-2">
                  <label>
                    Full Name *
                    <input
                      type="text"
                      required
                      placeholder="Enter your name"
                      value={inquiryForm.name}
                      onChange={(e) => setInquiryForm({ ...inquiryForm, name: e.target.value })}
                    />
                  </label>
                  <label>
                    Email Address *
                    <input
                      type="email"
                      required
                      placeholder="you@example.com"
                      value={inquiryForm.email}
                      onChange={(e) => setInquiryForm({ ...inquiryForm, email: e.target.value })}
                    />
                  </label>
                </div>

                <div className="form-grid-2">
                  <label>
                    Mobile Number
                    <input
                      type="tel"
                      placeholder="10-digit mobile number"
                      value={inquiryForm.phone}
                      onChange={(e) => setInquiryForm({ ...inquiryForm, phone: e.target.value })}
                    />
                  </label>
                  <label>
                    Order Number (Optional)
                    <input
                      type="text"
                      placeholder="e.g., SUBH-2026-1024"
                      value={inquiryForm.orderNumber}
                      onChange={(e) =>
                        setInquiryForm({ ...inquiryForm, orderNumber: e.target.value })
                      }
                    />
                  </label>
                </div>

                <label>
                  Subject / Inquiry Category
                  <select
                    value={inquiryForm.topic}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, topic: e.target.value })}
                  >
                    <option value="Order & Shipment Tracking">Order &amp; Shipment Tracking</option>
                    <option value="Kanha Poshak / Kids Sizing Help">
                      Kanha Poshak / Kids Sizing Help
                    </option>
                    <option value="Cancellation, Return or Replacement">
                      Cancellation, Return or Replacement
                    </option>
                    <option value="Bulk / Festive Temple Order">Bulk / Festive Temple Order</option>
                    <option value="Payment & Invoice Query">Payment &amp; Invoice Query</option>
                  </select>
                </label>

                <label>
                  Message *
                  <textarea
                    rows="4"
                    required
                    placeholder="Write your question or order details here..."
                    value={inquiryForm.message}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, message: e.target.value })}
                  />
                </label>

                <button type="submit" className="primary-btn full checkout-cta">
                  Submit Inquiry
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}