import { Route, Routes, NavLink, useLocation } from "react-router-dom";
import Catalogue from "./pages/Catalogue";
import FicheCours from "./pages/FicheCours";
import MesCours from "./pages/MesCours";
import Apropos from "./pages/Apropos";
import NavigationMobile from "./composants/NavigationMobile";
import Admin from "./pages/Admin";
import ControlesPwa from "./composants/ControlesPwa";

export default function App() {
  const location = useLocation();
  const estAdmin = location.pathname.startsWith("/admin");

  return (
    <div className="application">
      {!estAdmin && (
        <header className="entete">
          <NavLink className="logo" to="/" aria-label="Accueil SavoirPlus">
            <img className="logo-image" src="/icons/logo-site.png" alt="" />
            <span>SavoirPlus</span>
          </NavLink>
        </header>
      )}
      <Routes>
        <Route path="/" element={<Catalogue />} />
        <Route path="/cours/:id" element={<FicheCours />} />
        <Route path="/mes-cours" element={<MesCours />} />
        <Route path="/a-propos" element={<Apropos />} />
        <Route path="/admin/*" element={<Admin />} />
      </Routes>
      {!estAdmin && <NavigationMobile />}
      {!estAdmin && <ControlesPwa />}
    </div>
  );
}
