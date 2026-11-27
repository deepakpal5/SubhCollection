export default function ShippingPolicyPage({ onBackToShop }) {
  return (
    <main className="catalog-main">
      <article className="profile-panel-card policy-article policy-left-aligned">
        <span className="drawer-eyebrow">Delivery &amp; Logistics</span>
        <h1 className="pdp-title">Shipping Terms &amp; Conditions</h1>
        <p className="sub-meta" style={{ marginBottom: '20px' }}>
          Pan-India Delivery, Protective Packaging &amp; Logistics Policy
        </p>

        <div className="policy-blocks">
          <section className="policy-block">
            <h3>1. Order Processing</h3>
            <div className="policy-sub-data">
              <p>
                Orders are processed Monday through Saturday (excluding Sundays and gazetted public
                holidays). Confirmed orders placed before 2:00 PM IST are typically packed and handed
                over to our courier partner the same day or within 24–48 business hours.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>2. Shipping Destinations &amp; Methods</h3>
            <div className="policy-sub-data">
              <p>
                We currently ship across all serviceable PIN codes within India through trusted
                logistics partners. Available delivery timelines:
              </p>
              <ul className="policy-sub-list">
                <li>
                  <strong>Metro &amp; North India Standard:</strong> 3–5 business days
                </li>
                <li>
                  <strong>Rest of India Standard:</strong> 5–8 business days
                </li>
                <li>
                  <strong>Express Air Dispatch (Select PIN Codes):</strong> 2–3 business days
                  (additional surcharge applies where available)
                </li>
              </ul>
            </div>
          </section>

          <section className="policy-block">
            <h3>3. Shipping Charges</h3>
            <div className="policy-sub-data">
              <p>
                Orders with a cart subtotal of <strong>₹999 or above</strong> qualify for{' '}
                <strong>FREE standard shipping</strong> across India. For orders below ₹999, standard
                shipping is calculated transparently at checkout (₹60 per 500g weight slab).
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>4. Protective Packaging &amp; Multiple Shipments</h3>
            <div className="policy-sub-data">
              <p>
                Delicate zari, silk, and velvet Kanha Ji poshaks are sealed in moisture-resistant
                protective sleeves, while fragile brass and decorative items receive multi-layer
                cushioning. If an order contains items dispatched from separate storage lots, they
                may arrive in separate packages—each with its own AWB tracking number in{' '}
                <strong>My Profile → My Orders</strong>.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>5. Shipment Tracking &amp; Delivery Issues</h3>
            <div className="policy-sub-data">
              <p>
                Once dispatched, your Air Waybill (AWB) number and courier details are updated in
                your account dashboard. If your order has not arrived within the estimated timeframe,
                contact us at <strong>support@subhcollection.com</strong> or{' '}
                <strong>subhcollection2@gmail.com</strong> (Attention: Deepak Pal) with your Order
                Number (e.g., <code>SUBH-2026-XXXX</code>) and shipping address.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>6. PO Boxes &amp; Remote / Military Addresses</h3>
            <div className="policy-sub-data">
              <p>
                Express courier delivery is unavailable for PO Box, APO, or FPO addresses; standard
                postal/surface transit applies and may require additional delivery days. Please
                provide a complete street address with a valid 6-digit PIN code and active mobile
                number for smooth doorstep delivery.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>7. Risk, Title &amp; Transit Inspection</h3>
            <div className="policy-sub-data">
              <p>
                Title and risk of loss pass to the buyer once the package is handed over to the
                authorized carrier. However, if a parcel arrives visibly tampered with or damaged in
                transit, please record a clear unboxing video and report it within 48 hours of
                delivery so we can arrange a replacement.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>8. Order Changes &amp; Cancellations</h3>
            <div className="policy-sub-data">
              <p>
                You may update your delivery address or cancel your order directly from{' '}
                <strong>My Profile → My Orders</strong> only before the order is packed or handed
                over to the courier. Once dispatched, address modifications or cancellations cannot
                be processed.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>9. Undeliverable &amp; Refused Packages</h3>
            <div className="policy-sub-data">
              <p>
                Courier partners attempt delivery up to three times. If a shipment is returned to our
                Shamli dispatch center (RTO) due to an incorrect address, unreachable phone number,
                or refusal at the doorstep, original shipping charges are non-refundable and
                reshipment fees will apply for re-dispatch.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>10. Force Majeure</h3>
            <div className="policy-sub-data">
              <p>
                Subh Collection shall not be held liable for transit delays caused by events beyond
                our reasonable control, including extreme weather, natural disasters, transport
                strikes, regional curfews, or festival-season carrier congestion.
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