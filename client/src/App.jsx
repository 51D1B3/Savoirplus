import { useState } from "react";
import { Route, Routes, NavLink, useLocation } from "react-router-dom";
import Catalogue from "./pages/Catalogue";
import FicheCours from "./pages/FicheCours";
import MesCours from "./pages/MesCours";
import Apropos from "./pages/Apropos";
import Contact from "./pages/Contact";
import NavigationMobile from "./composants/NavigationMobile";
import Admin from "./pages/Admin";
import ControlesPwa from "./composants/ControlesPwa";

export default function App() {
  const location = useLocation();
  const estAdmin = location.pathname.startsWith("/admin");
  const estCatalogue = location.pathname === "/";
  const [recherche, setRecherche] = useState("");

  return (
    <div className="application">
      {!estAdmin && (
        <header className="entete-site">
          <div className="entete-superieur">
            <NavLink className="logo" to="/" aria-label="Accueil SavoirPlus">
              <img className="logo-image" src="/icons/logo-site.png" alt="" />
              <span>SavoirPlus</span>
            </NavLink>
            {estCatalogue && (
              <form className="recherche-entete" onSubmit={(evenement) => evenement.preventDefault()}>
                <img className="icone-recherche" src="/icons/search.png" alt="" />
                <input
                  type="search"
                  value={recherche}
                  onChange={(evenement) => setRecherche(evenement.target.value)}
                  placeholder="Tapez pour rechercher un cours..."
                  aria-label="Tapez pour rechercher un cours"
                />
                {recherche && (
                  <button
                    type="button"
                    onClick={() => setRecherche("")}
                    aria-label="Effacer la recherche"
                  >
                    ×
                  </button>
                )}
              </form>
            )}
          </div>
          <nav className="navigation-principale" aria-label="Navigation principale">
            <NavLink to="/" end>Accueil</NavLink>
            <NavLink to="/a-propos">À propos</NavLink>
            <NavLink to="/contact">Contact</NavLink>
          </nav>
        </header>
      )}
      <Routes>
        <Route path="/" element={<Catalogue recherche={recherche} setRecherche={setRecherche} />} />
        <Route path="/cours/:id" element={<FicheCours />} />
        <Route path="/mes-cours" element={<MesCours />} />
        <Route path="/a-propos" element={<Apropos />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/admin/*" element={<Admin />} />
      </Routes>
      {!estAdmin && <NavigationMobile />}
      {!estAdmin && <ControlesPwa />}
    </div>
  );
}
