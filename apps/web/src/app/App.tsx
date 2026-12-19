import { BrowserRouter } from "react-router-dom";
import { ThemeProvider } from "../core/theme/ThemeProvider";
import { AuthProvider } from "../features/auth";
import { AppRoutes } from "./routes";

export function App() {
  return (
    // ThemeProvider règle aussi les animations (MotionConfig) : système ou choix « Réduire les animations ».
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
