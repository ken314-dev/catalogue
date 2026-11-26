import { BrowserRouter } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { ThemeProvider } from "../core/theme/ThemeProvider";
import { AppRoutes } from "./routes";

export function App() {
  return (
    // reducedMotion="user" : les animations sont coupées si l'utilisateur les a désactivées dans son système.
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </ThemeProvider>
    </MotionConfig>
  );
}
