import { Outlet, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import { AmbientBackground } from "../core/theme/AmbientBackground";
import { UploadDialogProvider } from "../features/files";
import { BottomNav } from "./BottomNav";
import { Header } from "./Header";
import { PageHeaderProvider } from "./pageHeader";
import { Sidebar } from "./Sidebar";

// Coque commune à toutes les pages : lueur d'ambiance, menu latéral, en-tête, barre du bas mobile.
// Sur ordinateur, la page tient dans l'écran et ne défile pas : le menu, l'en-tête restent en place et seul le contenu (ou, dans la bibliothèque,
// le volet des dossiers et la liste des fichiers séparément) défile, comme dans l'Explorateur Windows. Sur téléphone, la page défile normalement.
export function AppShell() {
  const { pathname } = useLocation();
  return (
    <UploadDialogProvider>
      <PageHeaderProvider>
        <AmbientBackground />
        <div className="relative z-10 min-h-dvh gap-5 p-4 pb-28 lg:flex lg:h-dvh lg:overflow-hidden lg:p-5 lg:pb-5">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col gap-5 lg:min-h-0 lg:gap-4 lg:px-2">
            <Header />
            <motion.main key={pathname} className="lg:-mx-2 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-y-auto lg:px-2 lg:pb-2 lg:[&>*]:shrink-0 lg:[scrollbar-width:thin]" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: "easeOut" }}>
              <Outlet />
            </motion.main>
          </div>
          <BottomNav />
        </div>
      </PageHeaderProvider>
    </UploadDialogProvider>
  );
}
