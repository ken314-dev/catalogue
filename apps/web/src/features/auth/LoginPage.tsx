import { useState, type FormEvent } from "react";
import { AmbientBackground } from "../../core/theme/AmbientBackground";
import { Navigate, useLocation } from "react-router-dom";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { motion } from "motion/react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { TextField } from "../../core/ui/TextField";
import { ThemeToggle } from "../../core/ui/ThemeToggle";
import { Logo } from "../../layout/Logo";
import { useAuth } from "./AuthProvider";
import { BrandPanel } from "./components/BrandPanel";

export function LoginPage() {
  const { state, login } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (state.status === "authenticated") return <Navigate to={from} replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de joindre l'API : vérifie qu'elle est lancée (bun run dev:api).");
      setBusy(false);
    }
  }

  return (
    <>
      <AmbientBackground />
      <div className="relative z-10 grid min-h-dvh grid-cols-[minmax(0,1fr)] gap-5 p-4 lg:grid-cols-[1.1fr_1fr] lg:p-5">
        <BrandPanel />

        <main className="flex min-w-0 flex-col">
          <div className="flex items-center justify-between gap-4 lg:justify-end">
            <div className="lg:hidden">
              <Logo />
            </div>
            <ThemeToggle />
          </div>

          <div className="flex flex-1 items-center justify-center py-8">
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: "easeOut" }} className="w-full max-w-md rounded-3xl border border-border bg-surface p-7 shadow-card sm:p-9">
              <h1 className="text-3xl font-bold tracking-tight">Connexion</h1>
              <p className="mt-2 text-muted">Entre tes identifiants pour accéder au catalogue.</p>

              <form onSubmit={onSubmit} className="mt-7 flex flex-col gap-5" noValidate>
                <TextField id="email" label="Adresse e-mail" icon={Mail} type="email" autoComplete="username" placeholder="nom@exemple.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
                <TextField
                  id="password"
                  label="Mot de passe"
                  icon={Lock}
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Ton mot de passe"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  trailing={
                    <button type="button" onClick={() => setShowPassword((s) => !s)} className="-mr-1 flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-text" aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}>
                      {showPassword ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
                    </button>
                  }
                />

                {error && (
                  <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="alert" className="flex items-start gap-2.5 rounded-2xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
                    <AlertCircle size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                  </motion.div>
                )}

                <Button type="submit" variant="solid" disabled={busy} className="h-12 w-full text-base disabled:opacity-70">
                  {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
                  {busy ? "Connexion..." : "Se connecter"}
                </Button>
              </form>

              <p className="mt-6 text-center text-sm text-muted">Pas de compte ? Demande-le à l'administrateur.</p>
            </motion.div>
          </div>
        </main>
      </div>
    </>
  );
}
