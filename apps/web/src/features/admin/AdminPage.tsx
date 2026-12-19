import { useSearchParams } from "react-router-dom";
import { ApiStatus, DbStatus, StorageStatus } from "../health";
import { AssistantSection } from "./AssistantSection";
import { ActivitySection } from "./ActivitySection";
import { CategoriesSection } from "./CategoriesSection";
import { IndexationSection } from "./IndexationSection";
import { EventsSection, ThemesSection } from "./NamedSection";
import { ThumbnailsSection } from "./ThumbnailsSection";
import { UsersSection } from "./UsersSection";

const SECTIONS = [
  { id: "utilisateurs", label: "Utilisateurs", view: UsersSection },
  { id: "categories", label: "Catégories", view: CategoriesSection },
  { id: "themes", label: "Thèmes", view: ThemesSection },
  { id: "evenements", label: "Événements", view: EventsSection },
  { id: "indexation", label: "Indexation", view: IndexationSection },
  { id: "assistant", label: "Assistant IA", view: AssistantSection },
  { id: "miniatures", label: "Miniatures", view: ThumbnailsSection },
  { id: "journal", label: "Journal", view: ActivitySection },
  { id: "systeme", label: "Système", view: SystemSection },
] as const;

function SystemSection() {
  return (
    <div className="grid gap-4 lg:grid-cols-3 lg:gap-5">
      <ApiStatus />
      <DbStatus />
      <StorageStatus />
    </div>
  );
}

// Administration : onglets fixes en haut, le contenu de l'onglet défile dessous. L'onglet ouvert est mémorisé dans l'adresse (?section=).
export function AdminPage() {
  const [params, setParams] = useSearchParams();
  const current = SECTIONS.find((s) => s.id === params.get("section")) ?? SECTIONS[0];
  const View = current.view;
  return (
    <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1 lg:gap-5">
      <div role="group" aria-label="Sections de l'administration" className="flex shrink-0 flex-wrap gap-2">
        {SECTIONS.map((s) => {
          const on = s.id === current.id;
          return (
            <button key={s.id} type="button" aria-pressed={on} onClick={() => setParams(s.id === SECTIONS[0].id ? {} : { section: s.id }, { replace: true })} className={`rounded-full border px-4 py-[9px] text-sm font-semibold transition-colors ${on ? "border-text bg-text text-bg" : "border-border bg-surface text-muted hover:border-muted hover:text-text"}`}>
              {s.label}
            </button>
          );
        })}
      </div>
      <div key={current.id} className="lg:-mx-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-2 lg:pb-2 lg:[scrollbar-width:thin]">
        <View />
      </div>
    </div>
  );
}
