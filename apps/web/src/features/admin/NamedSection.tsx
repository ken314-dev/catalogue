import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { ConfirmDialog } from "../../core/ui/ConfirmDialog";
import { formatDate } from "../catalog";
import { useNotifyFilesChanged } from "../files";
import { deleteEvent, deleteTheme, listEvents, listThemes, mergeEvent, mergeTheme, renameTheme, updateEvent } from "./adminApi";
import { useLoad } from "./useLoad";
import { Field, FormDialog, INPUT, listCard, listRow, Loading, RowButton } from "./ui";

type Item = { id: string; name: string; uses: number; eventDate?: string | null };
type Dialogs = { kind: "edit" | "merge" | "delete"; item: Item } | null;

// Liste des thèmes ou des événements : chercher, renommer, fusionner deux doublons, supprimer.
function NamedList({ kind }: { kind: "theme" | "event" }) {
  const isEvent = kind === "event";
  const { data, error, reload } = useLoad<Item[]>(() => (isEvent ? listEvents() : listThemes()));
  const notify = useNotifyFilesChanged();
  const [filter, setFilter] = useState("");
  const [dialog, setDialog] = useState<Dialogs>(null);
  const close = () => setDialog(null);
  const done = () => {
    reload();
    notify();
  };
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (data ?? []).filter((i) => !f || i.name.toLowerCase().includes(f));
  }, [data, filter]);

  if (!data) return <Loading error={error} onRetry={reload} />;
  const noun = isEvent ? "événement" : "thème";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">
          {data.length} {noun}
          {data.length > 1 ? "s" : ""}. Les contributeurs en créent en ajoutant des fichiers : ici, tu corriges les fautes et regroupes les doublons.
        </p>
        <label className="flex h-11 items-center gap-2.5 rounded-full border border-border bg-surface px-4 text-muted focus-within:border-accent">
          <Search size={17} strokeWidth={1.75} aria-hidden="true" />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`Chercher un ${noun}`} aria-label={`Chercher un ${noun}`} className="w-52 bg-transparent text-sm text-text outline-none placeholder:text-faint" />
        </label>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-[22px] border border-border bg-surface p-8 text-center text-sm text-muted">{data.length === 0 ? `Aucun ${noun} pour l'instant.` : "Aucun résultat."}</p>
      ) : (
        <ul className={listCard}>
          {shown.map((i) => (
            <li key={i.id} className={listRow}>
              <div className="min-w-0 flex-[1_1_220px]">
                <p className="truncate text-[15px] font-semibold">{i.name}</p>
                {isEvent && <p className="text-[13px] text-muted">{i.eventDate ? formatDate(i.eventDate) : "Sans date"}</p>}
              </div>
              <p className="text-[13px] text-muted sm:w-28">
                {i.uses} fichier{i.uses > 1 ? "s" : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                <RowButton onClick={() => setDialog({ kind: "edit", item: i })}>{isEvent ? "Modifier" : "Renommer"}</RowButton>
                <RowButton disabled={data.length < 2} onClick={() => setDialog({ kind: "merge", item: i })}>
                  Fusionner
                </RowButton>
                <RowButton danger onClick={() => setDialog({ kind: "delete", item: i })}>
                  Supprimer
                </RowButton>
              </div>
            </li>
          ))}
        </ul>
      )}

      {dialog?.kind === "edit" && <EditForm item={dialog.item} isEvent={isEvent} onClose={close} onDone={done} />}
      {dialog?.kind === "merge" && <MergeForm item={dialog.item} others={data.filter((o) => o.id !== dialog.item.id)} noun={noun} isEvent={isEvent} onClose={close} onDone={done} />}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          open
          title={`Supprimer ce ${noun} ?`}
          confirmLabel="Supprimer"
          danger
          onClose={close}
          onConfirm={async () => {
            if (isEvent) await deleteEvent(dialog.item.id);
            else await deleteTheme(dialog.item.id);
            done();
          }}
        >
          « {dialog.item.name} » sera supprimé{dialog.item.uses > 0 ? `, et retiré de ${dialog.item.uses} fichier${dialog.item.uses > 1 ? "s" : ""} (les fichiers restent dans la bibliothèque)` : ""}.
        </ConfirmDialog>
      )}
    </div>
  );
}

function EditForm({ item, isEvent, onClose, onDone }: { item: Item; isEvent: boolean; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(item.name);
  const [date, setDate] = useState(item.eventDate ?? "");
  return (
    <FormDialog
      title={isEvent ? "Modifier l'événement" : "Renommer le thème"}
      confirmLabel="Enregistrer"
      onClose={onClose}
      onSubmit={async () => {
        if (isEvent) await updateEvent(item.id, { name, eventDate: date || null });
        else await renameTheme(item.id, name);
        onDone();
      }}
    >
      <Field label="Nom" htmlFor="n-name">
        <input id="n-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={isEvent ? 80 : 60} className={INPUT} required />
      </Field>
      {isEvent && (
        <Field label="Date (facultative)" htmlFor="n-date">
          <input id="n-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={INPUT} />
        </Field>
      )}
    </FormDialog>
  );
}

function MergeForm({ item, others, noun, isEvent, onClose, onDone }: { item: Item; others: Item[]; noun: string; isEvent: boolean; onClose: () => void; onDone: () => void }) {
  const [intoId, setIntoId] = useState("");
  return (
    <FormDialog
      title={`Fusionner ce ${noun}`}
      confirmLabel="Fusionner"
      onClose={onClose}
      onSubmit={async () => {
        if (isEvent) await mergeEvent(item.id, intoId);
        else await mergeTheme(item.id, intoId);
        onDone();
      }}
    >
      <p className="text-sm text-muted">
        Les {item.uses} fichier{item.uses > 1 ? "s" : ""} de « {item.name} » passent dans le {noun} choisi, puis « {item.name} » est supprimé.
      </p>
      <Field label={`${noun[0].toUpperCase()}${noun.slice(1)} à conserver`} htmlFor="n-into">
        <select id="n-into" value={intoId} onChange={(e) => setIntoId(e.target.value)} className={INPUT} required>
          <option value="">Choisir...</option>
          {others.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} ({o.uses})
            </option>
          ))}
        </select>
      </Field>
    </FormDialog>
  );
}

export const ThemesSection = () => <NamedList kind="theme" />;
export const EventsSection = () => <NamedList kind="event" />;
