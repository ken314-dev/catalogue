import { Route, Routes } from "react-router-dom";
import { AppShell } from "../layout/AppShell";
import { HomePage } from "../features/home";
import { LibraryPage } from "../features/library";
import { SearchPage } from "../features/search";
import { FavoritesPage } from "../features/favorites";
import { TrashPage } from "../features/trash";
import { AdminPage } from "../features/admin";

// Toutes les pages sont déclarées ici (une ligne par page, adresses identiques à navigation.ts).
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="bibliotheque" element={<LibraryPage />} />
        <Route path="recherche" element={<SearchPage />} />
        <Route path="favoris" element={<FavoritesPage />} />
        <Route path="corbeille" element={<TrashPage />} />
        <Route path="administration" element={<AdminPage />} />
        <Route path="*" element={<HomePage />} />
      </Route>
    </Routes>
  );
}
