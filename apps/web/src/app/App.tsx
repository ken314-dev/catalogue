import { BrowserRouter } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { ThemeProvider } from "../core/theme/ThemeProvider";
import { AuthProvider } from "../features/auth";
import { AppRoutes } from "./routes";

export function App() {
  return (
    // reducedMotion="user" : les animations sont coupées si l'utilisateur les a désactivées dans son système.
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
