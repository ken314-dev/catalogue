import { fileKinds } from "../../../core/ui/fileKinds";
import { Logo } from "../../../layout/Logo";

const kinds = [
  { kind: "pdf", text: "Cherche dans le texte de tes PDF" },
  { kind: "audio", text: "Retrouve tes audios par événement et par date" },
  { kind: "photo", text: "Classe tes photos dans des dossiers" },
] as const;

// Panneau de présentation affiché à gauche de la page de connexion (grand écran).
export function BrandPanel() {
  return (
    <div
      className="relative hidden flex-col justify-between overflow-hidden rounded-3xl p-10 text-white lg:flex"
      style={{ background: "linear-gradient(150deg, #b3125f 0%, #6a1b6e 55%, #2a1647 100%)" }}
    >
      <span className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-40 blur-3xl" style={{ background: "#ff9a5c" }} aria-hidden="true" />
      <span className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full opacity-30 blur-3xl" style={{ background: "#6ba8ff" }} aria-hidden="true" />
      <div className="relative [&_span]:text-white [&_span_span]:text-white">
        <Logo />
      </div>
      <div className="relative flex flex-col gap-8">
        <div>
          <h2 className="max-w-md text-4xl font-bold leading-tight tracking-tight">Retrouve chaque fichier en quelques secondes.</h2>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-white/85">PDF, audios et photos classés au même endroit, avec une recherche qui comprend tes phrases.</p>
        </div>
        <ul className="flex flex-col gap-3">
          {kinds.map(({ kind, text }) => {
            const Icon = fileKinds[kind].icon;
            return (
              <li key={kind} className="flex items-center gap-4 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15">
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="text-[15px] font-medium">{text}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
