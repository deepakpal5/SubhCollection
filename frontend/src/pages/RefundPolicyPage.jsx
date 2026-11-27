export default function RefundPolicyPage({ onBackToShop }) {
  return (
    <main className="catalog-main">
      <article className="profile-panel-card policy-article policy-left-aligned">
        <span className="drawer-eyebrow">Returns &amp; Cancellations</span>
        <h1 className="pdp-title">Cancellation &amp; Refund Policy</h1>
        <p className="sub-meta" style={{ marginBottom: '20px' }}>
          Transparent Order Cancellation, Return Shipping, Size Exchange &amp; Refund Guidelines
        </p>

        <div className="policy-blocks">
          <section className="policy-block">
            <h3>1. Order Cancellation</h3>
            <div className="policy-sub-data">
              <p>
                You may cancel your order directly from <strong>My Profile → My Orders</strong>, via
                our Contact Us form, or by emailing <strong>support@subhcollection.com</strong> at
                any time before the order is packed or handed over to our courier partner. Once an
                order has been dispatched (AWB generated), online cancellation is no longer
                available.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>2. Refund Eligibility</h3>
            <div className="policy-sub-data">
              <ul className="policy-sub-list">
                <li>
                  <strong>Cancelled Before Shipment:</strong> Eligible for a full refund to your
                  original payment method.
                </li>
                <li>
                  <strong>After Dispatch:</strong> Refunds or replacements are provided strictly
                  for damaged, defective, or incorrect products received (verified within 48 hours
                  of delivery).
                </li>
              </ul>
            </div>
          </section>

          <section className="policy-block">
            <h3>3. Damaged, Defective, or Wrong Item Received</h3>
            <div className="policy-sub-data">
              <p>
                Every item undergoes quality inspection before dispatch. If you receive a damaged,
                defective, or wrong product, please submit a claim within{' '}
                <strong>48 hours of delivery</strong>:
              </p>
              <ul className="policy-sub-list">
                <li>
                  Record a clear, unedited unboxing video showing the sealed shipping label and the
                  product issue.
                </li>
                <li>
                  Email your Order Number (e.g., <code>SUBH-2026-XXXX</code>) and video/photos to{' '}
                  <strong>support@subhcollection.com</strong> or{' '}
                  <strong>subhcollection2@gmail.com</strong>.
                </li>
                <li>
                  Upon verification, we will arrange a free replacement dispatch or approve a
                  refund.
                </li>
              </ul>
            </div>
          </section>

          <section className="policy-block">
            <h3>4. Return Shipping &amp; Size Exchanges</h3>
            <div className="policy-sub-data">
              <ul className="policy-sub-list">
                <li>
                  <strong>Damaged or Defective Goods:</strong> Subh Collection arranges reverse
                  pickup or provides a prepaid return shipping label at no extra cost.
                </li>
                <li>
                  <strong>Kids Festive Wear Size Exchange:</strong> Size exchange requests may be
                  raised within <strong>3 days of delivery</strong> for unused, unwashed garments
                  with original tags intact (subject to stock availability; return shipping costs
                  may apply).
                </li>
                <li>
                  <strong>Undelivered / Refused Packages (RTO):</strong> Original shipping charges
                  are non-refundable if a shipment is returned due to an incorrect address or
                  doorstep refusal.
                </li>
              </ul>
            </div>
          </section>

          <section className="policy-block">
            <h3>5. Non-Refundable &amp; Hygiene-Protected Items</h3>
            <div className="policy-sub-data">
              <p>
                Due to sanctity, hygiene, and devotional purity standards, Laddu Gopal / Kanha Ji
                poshaks, mukuts, shringar accessories, and custom-made festive orders cannot be
                returned or refunded once unsealed or used—unless received damaged, defective, or
                in the wrong size/design.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>6. Refund Timeframes &amp; Methods</h3>
            <div className="policy-sub-data">
              <p>
                Once a cancellation or return inspection is approved, refunds are initiated within{' '}
                <strong>24–48 business hours</strong> and credited back to the original payment
                method (UPI, Debit/Credit Card, or NetBanking via PayU India) within{' '}
                <strong>5–10 business days</strong>, depending on your bank&apos;s settlement cycle.
                If the original payment method is unavailable, store credit may be issued upon
                confirmation.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>7. Partial or No Refund Conditions</h3>
            <div className="policy-sub-data">
              <p>
                Subh Collection reserves the right to refuse a return or issue a partial refund if
                returned items show signs of wear/washing, missing original tags or packaging,
                policy misuse, or unreasonable delay beyond the stated reporting window.
              </p>
            </div>
          </section>

          <section className="policy-block">
            <h3>8. Dispute Resolution &amp; Support</h3>
            <div className="policy-sub-data">
              <p>
                If you have questions or disagree with a refund decision, please write to{' '}
                <strong>support@subhcollection.com</strong> or{' '}
                <strong>subhcollection2@gmail.com</strong> with your Order Number. Our support team
                will review your case and respond within <strong>7–10 business days</strong>.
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