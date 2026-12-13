import { Route, Routes } from "react-router-dom";
import { AppShell } from "../layout/AppShell";
import { LoginPage, RequireAuth, RequireRole } from "../features/auth";
import { HomePage } from "../features/home";
import { LibraryPage } from "../features/library";
import { SearchPage } from "../features/search";
import { FavoritesPage } from "../features/favorites";
import { PreviewPage } from "../features/preview";
import { SharePage } from "../features/share";
import { TrashPage } from "../features/trash";
import { AdminPage } from "../features/admin";

// Toutes les pages sont déclarées ici (une ligne par page, adresses identiques à navigation.ts).
export function AppRoutes() {
  return (
    <Routes>
      <Route path="connexion" element={<LoginPage />} />
      {/* Lien de partage : ouvert sans compte */}
      <Route path="partage/:token" element={<SharePage />} />

      {/* Tout ce qui est ci-dessous demande d'être connecté */}
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="bibliotheque" element={<LibraryPage />} />
          <Route path="bibliotheque/fichier/:id" element={<PreviewPage />} />
          <Route path="recherche" element={<SearchPage />} />
          <Route path="favoris" element={<FavoritesPage />} />

          <Route element={<RequireRole roles={["admin", "contributor"]} />}>
            <Route path="corbeille" element={<TrashPage />} />
          </Route>
          <Route element={<RequireRole roles={["admin"]} />}>
            <Route path="administration" element={<AdminPage />} />
          </Route>

          <Route path="*" element={<HomePage />} />
        </Route>
      </Route>
    </Routes>
  );
}
