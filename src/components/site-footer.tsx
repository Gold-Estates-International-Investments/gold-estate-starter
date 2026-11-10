export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="foot-grid">
          <div>
            <img
              className="foot-logo"
              src="/assets/logo-negative.svg"
              alt="Gold Estates International Investments"
              width={482}
              height={89}
            />
            <p style={{ maxWidth: "34ch" }}>
              Property in Spain and Dubai, from first question to keys.
            </p>
          </div>
          <div>
            <h4 className="label">Spain office</h4>
            <ul>
              <li>Calle Valentia 7</li>
              <li>03570 La Vila Joiosa</li>
              <li>Alicante</li>
            </ul>
          </div>
          <div>
            <h4 className="label">Dubai</h4>
            <ul>
              <li>Office address</li>
              <li>to be confirmed</li>
            </ul>
          </div>
          <div>
            <h4 className="label">Guides</h4>
            <ul>
              <li>
                <a href="#">International investments</a>
              </li>
              <li>
                <a href="#">Investment guide</a>
              </li>
              <li>
                <a href="#">Real estate pathfinder</a>
              </li>
              <li>
                <a href="#">Newsletter</a>
              </li>
            </ul>
          </div>
        </div>
        <div className="foot-base">
          <span>
            © {new Date().getFullYear()} Gold Estates · Legal · Privacy · Cookies · BIV legal
            information
          </span>
          <span>Design: Brandnow</span>
        </div>
      </div>
    </footer>
  );
}
