import { NavLink } from "react-router-dom";

export default function NavigationMobile() {
  return (
    <nav className="navigation-mobile" aria-label="Navigation principale">
      <NavLink to="/" end>
        <span className="nav-icone" aria-hidden="true">▦</span>
        <span>Cours</span>
      </NavLink>
      <NavLink to="/mes-cours">
        <span className="nav-icone" aria-hidden="true">↓</span>
        <span>Mes cours</span>
      </NavLink>
      <NavLink to="/a-propos">
        <span className="nav-icone" aria-hidden="true">?</span>
        <span>À propos</span>
      </NavLink>
    </nav>
  );
}

