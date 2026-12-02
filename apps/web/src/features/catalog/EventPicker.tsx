import { useState } from "react";
import { CalendarDays, Loader2, X } from "lucide-react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { SearchPicker } from "../../core/ui/SearchPicker";
import { TextField } from "../../core/ui/TextField";
import { createEvent, searchEvents } from "./catalogApi";
import { formatDate, type CatalogEvent } from "./types";

// Choix de l'événement lié au fichier : on le cherche, ou on le crée (avec sa date) s'il n'existe pas encore.
export function EventPicker({ value, onChange, disabled }: { value: CatalogEvent | null; onChange: (event: CatalogEvent | null) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState<{ name: string; date: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      onChange(await createEvent(draft.name, draft.date || null));
      setDraft(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "La création a échoué.");
    } finally {
      setSaving(false);
    }
  }

  if (value) {
    return (
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">
          Événement <span className="font-normal text-faint">(facultatif)</span>
        </span>
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface2 px-4 py-2.5">
          <CalendarDays size={19} strokeWidth={1.75} className="shrink-0 text-accent-text" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{value.name}</p>
            {value.eventDate && <p className="text-sm text-muted">{formatDate(value.eventDate)}</p>}
          </div>
          <button type="button" disabled={disabled} onClick={() => onChange(null)} aria-label={`Retirer l'événement ${value.name}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-border hover:text-text">
            <X size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  if (draft) {
    return (
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface2/60 p-4">
        <p className="text-sm font-semibold">Nouvel événement</p>
        <TextField id="event-name" label="Nom" icon={CalendarDays} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={120} disabled={saving} />
        <TextField id="event-date" label="Date de l'événement (facultatif)" icon={CalendarDays} type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} disabled={saving} />
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setDraft(null)} disabled={saving}>
            Annuler
          </Button>
          <Button variant="outline" onClick={save} disabled={saving || draft.name.trim().length < 2}>
            {saving && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            Créer l'événement
          </Button>
        </div>
      </div>
    );
  }

  return (
    <SearchPicker<CatalogEvent>
      id="file-event"
      label="Événement"
      hint="facultatif"
      icon={CalendarDays}
      placeholder="Retraite, conférence, culte spécial..."
      search={searchEvents}
      getLabel={(e) => e.name}
      getHint={(e) => (e.eventDate ? formatDate(e.eventDate) : undefined)}
      onPick={onChange}
      onCreate={(name) => setDraft({ name, date: "" })}
      createLabel={(name) => `Créer l'événement « ${name} »`}
      disabled={disabled}
    />
  );
}
