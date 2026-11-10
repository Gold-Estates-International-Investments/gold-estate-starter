import { Icon } from "@/components/icons";
import { searchActions } from "@/lib/search-store";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="wrap header-row">
        <a className="logo" href="/#top" aria-label="Gold Estates — home">
          <img
            src="/assets/logo-positive.svg"
            alt="Gold Estates International Investments"
            width={482}
            height={89}
          />
        </a>
        <nav className="main-nav" aria-label="Main">
          <a href="/#board" onClick={() => searchActions.browse("es")}>
            Spain
          </a>
          <a href="/#board" onClick={() => searchActions.browse("ae")}>
            Dubai
          </a>
          <a href="/#results">Properties</a>
          <a href="/#builder">About</a>
          <a href="/#voices">Clients</a>
        </nav>
        <div className="header-tools">
          <button className="tool lang" type="button" aria-label="Language: English">
            EN
          </button>
          <a className="tool" href="/#results" aria-label="Favourites">
            <Icon name="heart" />
          </a>
          <a className="btn btn-gold" href="/#talk">
            Let’s talk <Icon name="arrow" />
          </a>
          <button className="tool menu-btn" type="button" aria-label="Open menu">
            <Icon name="menu" />
          </button>
        </div>
      </div>
    </header>
  );
}
