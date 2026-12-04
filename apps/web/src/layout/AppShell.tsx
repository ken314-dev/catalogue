import { Outlet, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import { UploadDialogProvider } from "../features/files";
import { BottomNav } from "./BottomNav";
import { Header } from "./Header";
import { PageHeaderProvider } from "./pageHeader";
import { Sidebar } from "./Sidebar";

// Coque commune à toutes les pages : lueur d'ambiance, menu latéral, en-tête, barre du bas mobile.
export function AppShell() {
  const { pathname } = useLocation();
  return (
    <UploadDialogProvider>
      <PageHeaderProvider>
        <div className="ambient pointer-events-none fixed inset-0 z-0" aria-hidden="true" />
        <div className="relative z-10 min-h-dvh gap-5 p-4 pb-28 lg:flex lg:p-5 lg:pb-5">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col gap-5 lg:px-2">
            <Header />
            <motion.main key={pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: "easeOut" }}>
              <Outlet />
            </motion.main>
          </div>
          <BottomNav />
        </div>
      </PageHeaderProvider>
    </UploadDialogProvider>
  );
}
