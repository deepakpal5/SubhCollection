export default function AboutPage({ onBackToShop }) {
  return (
    <main className="catalog-main">
      <article className="profile-panel-card policy-article about-official-sheet">
        {/* Header */}
        <header className="about-doc-header">
          <div className="about-header-top">
            <span className="drawer-eyebrow">Official Store Profile</span>
           
          </div>
          <h1 className="pdp-title" style={{ marginBottom: '4px' }}>
            About Us
          </h1>
          <p className="about-tagline">
            Subh Collection – Handcrafted Kanha Ji Poshak, Festive Kids Wear &amp; Traditional Home
            Decor
          </p>
        </header>

        <div className="policy-blocks">
          {/* Business Information Box */}
          <section className="about-biz-box">
            <h3>Business Information</h3>
            <div className="about-biz-grid">
              <div className="about-biz-row">
                <span className="about-biz-label">Legal  Name:</span>
                <strong>Ruchi Devi</strong>
              </div>
              <div className="about-biz-row">
                <span className="about-biz-label">Brand &amp; Online Store Name:</span>
                <strong>Subh Collection (subhcollection.com)</strong>
              </div>
              <div className="about-biz-row">
                <span className="about-biz-label">Business Category:</span>
                <strong>Devotional Apparel, Kids Festive Wear &amp; Traditional Home Decor</strong>
              </div>
              <div className="about-biz-row">
                <span className="about-biz-label">Registered Office:</span>
                <strong>Main Market, Shamli, Uttar Pradesh – 247776, India</strong>
              </div>
              <div className="about-biz-row">
                <span className="about-biz-label">Contact Email:</span>
                <strong>
                  <a href="mailto:support@subhcollection.com">support@subhcollection.com</a> ·{' '}
                  <a href="mailto:subhcollection2@gmail.com">subhcollection2@gmail.com</a>
                </strong>
              </div>
            </div>
          </section>

          {/* Who We Are & Our Story */}
          <section className="policy-block">
            <h3>Who We Are &amp; Our Story</h3>
            <p>
              <strong>Subh Collection</strong> is a dedicated Indian devotional and festive lifestyle
              brand founded with the vision of making authentic, finely crafted{' '}
              <strong>Laddu Gopal / Kanha Ji poshaks</strong>, traditional kids&apos; ethnic wear,
              and auspicious home decoration accessible to families across India.
            </p>
            <p style={{ marginTop: '10px' }}>
              Rooted in the rich artisanal traditions of Uttar Pradesh and Braj-inspired devotional
              craftsmanship, every garment and decor piece in our catalog is thoughtfully curated
              for vibrant festive detailing, soft skin-friendly fabrics, and lasting finish—whether
              for daily shringar, Janmashtami, Radhashtami, Diwali, or family celebrations.
            </p>
          </section>

          {/* Our Online Store */}
          <section className="policy-block">
            <h3>Our Online Store – Subh Collection</h3>
            <p>
              <strong>subhcollection.com</strong> is the official direct-to-consumer e-commerce
              storefront operated by Subh Collection. Through our online store, devotees and families
              can explore size-wise Kanha Ji dresses (Sizes 0 to 6+), matching mukut and shringar
              accessories, festive kids&apos; kurta-pajama and lehenga sets, and handcrafted home
              decor items with transparent pricing and pan-India courier delivery.
            </p>
          </section>

          {/* Mission & Vision Grid */}
          <div className="about-mv-grid">
            <section className="about-mv-card">
              <h3>Our Mission</h3>
              <p>
                To deliver pure, intricately crafted devotional poshaks, comfortable festive kids
                apparel, and traditional home decor that bring grace, devotion, and celebration into
                every Indian household.
              </p>
            </section>

            <section className="about-mv-card">
              <h3>Our Vision</h3>
              <p>
                To become a trusted household destination across India for sacred shringar, festive
                ethnic wear, and timeless Indian decor—celebrating heritage craftsmanship with
                reliable doorstep service.
              </p>
            </section>
          </div>

          {/* What We Offer */}
          <section className="policy-block">
            <h3>What We Offer</h3>
            <ul className="about-check-list">
              <li>
                <strong>Laddu Gopal / Kanha Ji Poshaks:</strong> Heavy zari, velvet, silk, net,
                and seasonal cotton dresses across all standard deity sizes (No. 0 to No. 6).
              </li>
              <li>
                <strong>Shringar &amp; Accessories:</strong> Matching pagdi, mukut, bansuri, mala,
                patka, and festive singhasan essentials.
              </li>
              <li>
                <strong>Festive Kids Wear:</strong> Breathable cotton-silk kurta sets, ethnic
                jackets, lehenga cholis, and celebratory outfits designed for comfort.
              </li>
              <li>
                <strong>Traditional Home &amp; Mandir Decor:</strong> Brass diyas, torans,
                rangoli accents, pooja thalis, and auspicious wall hangings.
              </li>
              <li>
                <strong>Bulk &amp; Temple Bookings:</strong> Custom festive quantities for satsangs,
                temples, and family gifting occasions.
              </li>
            </ul>
          </section>

          {/* Why Choose Subh Collection */}
          <section className="policy-block">
            <h3>Why Choose Subh Collection?</h3>
            <ul className="about-check-list">
              <li>
                <strong>Artisanal Craftsmanship:</strong> Carefully inspected embroidery, neat
                stitching, and vibrant colorfast fabrics crafted for devotion and comfort.
              </li>
              <li>
                <strong>Protective Packaging Promise:</strong> Delicate zari and velvet poshaks
                are sealed in moisture-resistant sleeves, while fragile brass and decor items are
                cushioned in multi-layer protective boxes.
              </li>
              <li>
                <strong>Transparent Pricing &amp; Secure Payments:</strong> Clear size-wise pricing,
                GST-compliant invoicing, free shipping on orders ₹999+, and PCI-DSS secured UPI,
                Card, and NetBanking checkout.
              </li>
              <li>
                <strong>Dedicated Customer Support:</strong> Responsive sizing guidance, real-time
                AWB shipment tracking, and prompt replacement assistance.
              </li>
            </ul>
          </section>

          {/* Core Values */}
          <section className="policy-block">
            <h3>Our Core Values</h3>
            <ul className="about-check-list">
              <li>
                <strong>Devotion &amp; Purity:</strong> Treating every Kanha Ji poshak and pooja
                article with utmost respect and hygiene.
              </li>
              <li>
                <strong>Integrity &amp; Transparency:</strong> Honest product descriptions, clear
                sizing guides, and straightforward policies.
              </li>
              <li>
                <strong>Quality First:</strong> Never compromising on fabric comfort, finishing, or
                safe transit packaging.
              </li>
              <li>
                <strong>Customer Trust:</strong> Building long-term relationships with families and
                devotees across India.
              </li>
            </ul>
          </section>

          {/* Closing CTA Banner */}
          <footer className="about-closing-banner">
            <h3>Celebrate Every Occasion with Subh Collection</h3>
            <p>
              Whether you are dressing Laddu Gopal for a special festival, shopping for your
              little one&apos;s ethnic outfit, or decorating your home mandir, Subh Collection is
              honored to serve you.
            </p>
            <p className="about-contact-line">
              Contact us at{' '}
              <a href="mailto:support@subhcollection.com">support@subhcollection.com</a> or{' '}
              <a href="mailto:subhcollection2@gmail.com">subhcollection2@gmail.com</a>
            </p>
          </footer>
        </div>
      </article>
    </main>
  );
}