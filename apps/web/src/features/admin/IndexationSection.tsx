import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { BrainCircuit, CheckCircle2, FileSearch, Loader2, RefreshCw, Search, Square } from "lucide-react";
import { ApiError } from "../../core/api";
import { Button } from "../../core/ui/Button";
import { checkModel, getIndexing, getIndexingTodo, indexOne, searchContent, type ContentSearch, type IndexResult, type ModelCheck } from "./adminApi";
import { INPUT, Loading } from "./ui";
import { useLoad } from "./useLoad";

const card = "flex flex-col gap-4 rounded-[22px] border border-border bg-surface p-5 shadow-card";
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const message = (err: unknown) => (err instanceof ApiError ? err.message : "Échec de la connexion à l'API.");

type Run =
  | { state: "idle" }
  | { state: "running"; done: number; total: number; current: string }
  | { state: "finished"; total: number; read: number; empty: number; unsupported: number; failed: number; failedNote: string | null; semanticFailed: number; semanticNote: string | null; stopped: boolean };

// Les extraits de l'API entourent les mots trouvés de repères privés : on les transforme en surlignage.
function Highlighted({ text }: { text: string }) {
  const parts = text.split(/([^]*)/);
  return (
    <>
      {parts.map((p, i) => (p.startsWith("") ? <mark key={i} className="rounded bg-accent/25 px-0.5 text-text">{p.slice(1, -1)}</mark> : <span key={i}>{p}</span>))}
    </>
  );
}

export function IndexationSection() {
  const { data, error, reload } = useLoad(getIndexing);
  const [run, setRun] = useState<Run>({ state: "idle" });
  const stop = useRef(false);

  async function start(force: boolean) {
    stop.current = false;
    let ids: string[];
    try {
      ids = await getIndexingTodo(force);
    } catch (err) {
      setRun({ state: "finished", total: 0, read: 0, empty: 0, unsupported: 0, failed: 1, failedNote: message(err), semanticFailed: 0, semanticNote: null, stopped: false });
      return;
    }
    const sum = { read: 0, empty: 0, unsupported: 0, failed: 0, semanticFailed: 0 };
    let semanticNote: string | null = null;
    let failedNote: string | null = null;
    let done = 0;
    for (const id of ids) {
      if (stop.current) break;
      setRun({ state: "running", done, total: ids.length, current: `Document ${done + 1}` });
      try {
        const r: IndexResult = await indexOne(id, force);
        if (r.status === "done") sum.read++;
        else if (r.status === "empty") sum.empty++;
        else if (r.status === "unsupported") sum.unsupported++;
        else if (r.status === "failed") {
          sum.failed++;
          failedNote ??= r.note;
        }
        if (r.semantic === "failed") {
          sum.semanticFailed++;
          semanticNote ??= r.semanticNote;
        }
      } catch (err) {
        sum.failed++;
        failedNote ??= message(err);
      }
      done++;
    }
    setRun({ state: "finished", total: ids.length, ...sum, failedNote, semanticNote, stopped: stop.current });
    reload();
  }

  if (!data) return <Loading error={error} onRetry={reload} />;
  const running = run.state === "running";
  const pct = run.state === "running" && run.total > 0 ? Math.round((run.done / run.total) * 100) : 0;
  const d = data.documents;
  const s = data.semantic;

  return (
    <div className="flex max-w-3xl flex-col gap-4 lg:gap-5">
      <div className={card}>
        <div>
          <p className="text-[17px] font-bold tracking-tight">Recherche dans le contenu des documents</p>
          <p className="mt-1 text-sm text-muted">Le texte des documents est lu et découpé en passages, ce qui permet de chercher un mot ou une idée à l'intérieur des fichiers. Les audios et les photos se cherchent par leur titre, leur catégorie, leurs thèmes et leur événement.</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
          <div><dt className="text-muted">Documents</dt><dd className="text-lg font-bold">{d.total}</dd></div>
          <div><dt className="text-muted">Texte lu</dt><dd className="text-lg font-bold">{d.done}</dd></div>
          <div><dt className="text-muted">Passages indexés</dt><dd className="text-lg font-bold">{data.chunks}</dd></div>
          <div><dt className="text-muted">Pas encore lus</dt><dd className="text-lg font-bold">{d.pending}</dd></div>
          <div><dt className="text-muted">Sans texte (scannés, vides)</dt><dd className="text-lg font-bold">{d.empty}</dd></div>
          <div><dt className="text-muted">Formats non lus (doc, xls, ppt)</dt><dd className="text-lg font-bold">{d.unsupported}</dd></div>
          {d.failed > 0 && <div><dt className="text-muted">En erreur</dt><dd className="text-lg font-bold text-bad">{d.failed}</dd></div>}
        </dl>
        <div className="rounded-2xl border border-border bg-surface2 px-4 py-3 text-sm">
          <p className="font-semibold">Recherche par le sens</p>
          {!s.enabled && !s.problem && <p className="mt-0.5 text-muted">Désactivée (EMBEDDING_PROVIDER=none). La recherche par mots-clés fonctionne.</p>}
          {s.problem && <p className="mt-0.5 text-bad">{s.problem}</p>}
          {s.enabled && s.ready && (
            <p className="mt-0.5 text-muted">
              Modèle « {s.model} » ({s.provider}, {s.dimension} dimensions) : prêt. {plural(data.embeddedFiles, "document calculé", "documents calculés")} avec ce modèle.
            </p>
          )}
        </div>

        {running && (
          <div className="flex flex-col gap-2" role="status" aria-live="polite">
            <div className="h-2.5 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progression">
              <div className="h-full rounded-full transition-[width] duration-200" style={{ width: `${pct}%`, background: "linear-gradient(90deg, var(--btn-a), var(--btn-b))" }} />
            </div>
            <p className="text-[13px] text-muted">{run.done} sur {run.total} traités. Laisse cette page ouverte.</p>
          </div>
        )}

        {run.state === "finished" && (
          <div className="flex items-start gap-2 text-sm" role="status">
            <CheckCircle2 size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-accent-text" aria-hidden="true" />
            <div>
              <p>
                {run.stopped ? "Arrêté : " : "Terminé : "}
                {plural(run.total, "document traité", "documents traités")}. {run.read} lu{run.read > 1 ? "s" : ""}
                {run.empty > 0 ? `, ${run.empty} sans texte` : ""}
                {run.unsupported > 0 ? `, ${run.unsupported} non lisible${run.unsupported > 1 ? "s" : ""}` : ""}
                {run.failed > 0 ? `, ${run.failed} en erreur` : ""}.
              </p>
              {run.failedNote && <p className="mt-1 text-bad">Exemple d'erreur : {run.failedNote}</p>}
              {run.semanticFailed > 0 && <p className="mt-1 text-bad">Recherche par le sens : {run.semanticFailed} document{run.semanticFailed > 1 ? "s" : ""} sans calcul. {run.semanticNote}</p>}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {running ? (
            <Button variant="ghost" icon={Square} onClick={() => (stop.current = true)}>
              Arrêter
            </Button>
          ) : (
            <>
              <Button variant="solid" icon={FileSearch} disabled={data.toDo === 0} onClick={() => void start(false)}>
                {data.toDo === 0 ? "Tout est à jour" : `Indexer ${plural(data.toDo, "document", "documents")}`}
              </Button>
              <Button variant="ghost" icon={RefreshCw} disabled={d.total === 0} onClick={() => void start(true)}>
                Tout relire
              </Button>
            </>
          )}
        </div>
        <p className="text-[13px] text-muted">Les nouveaux documents sont lus automatiquement à l'ajout. Ce bouton sert pour les documents déjà présents, ceux en erreur et après un changement de modèle.</p>
      </div>

      <ModelTest />
      <ContentSearchTest />
    </div>
  );
}

function ModelTest() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ModelCheck | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setErr(null);
    setResult(null);
    try {
      setResult(await checkModel());
    } catch (e) {
      setErr(message(e));
    }
    setBusy(false);
  }

  return (
    <div className={card}>
      <div>
        <p className="text-[17px] font-bold tracking-tight">Tester le modèle</p>
        <p className="mt-1 text-sm text-muted">Charge le modèle et compare trois phrases. Au tout premier essai, le modèle local est téléchargé (environ 120 Mo) : l'essai peut durer une à deux minutes.</p>
      </div>
      <div>
        <Button variant="ghost" icon={busy ? Loader2 : BrainCircuit} disabled={busy} onClick={() => void run()}>
          {busy ? "Essai en cours..." : "Tester le modèle"}
        </Button>
      </div>
      {err && <p className="text-sm text-bad" role="alert">{err}</p>}
      {result && (
        <div className="text-sm" role="status">
          <p>
            Modèle « {result.model} » : {result.dimension} dimensions, chargé et utilisé en {(result.ms / 1000).toFixed(1)} s.
          </p>
          <p className="mt-1 text-muted">
            Ressemblance entre deux phrases de même sens : {result.similar.toFixed(2)}. Entre deux phrases sans rapport : {result.different.toFixed(2)}.{" "}
            {result.similar > result.different ? "Le modèle distingue bien le sens." : "Le modèle ne distingue pas le sens : vérifie le fournisseur."}
          </p>
          {result.problem && <p className="mt-1 text-bad">{result.problem}</p>}
        </div>
      )}
    </div>
  );
}

function ContentSearchTest() {
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"keywords" | "meaning">("keywords");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<ContentSearch | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      setRes(await searchContent(q.trim(), mode));
    } catch (e2) {
      setRes(null);
      setErr(message(e2));
    }
    setBusy(false);
  }

  return (
    <div className={card}>
      <div>
        <p className="text-[17px] font-bold tracking-tight">Essayer la recherche</p>
        <p className="mt-1 text-sm text-muted">Essai de la recherche dans le contenu. La page de recherche complète arrive à l'étape suivante.</p>
      </div>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3 sm:flex-row">
        <input className={INPUT} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Un mot ou une idée à chercher dans les documents" aria-label="Recherche dans le contenu" minLength={2} maxLength={200} required />
        <select className={`${INPUT} sm:w-48`} value={mode} onChange={(e) => setMode(e.target.value as "keywords" | "meaning")} aria-label="Mode de recherche">
          <option value="keywords">Mots-clés</option>
          <option value="meaning">Par le sens</option>
        </select>
        <Button type="submit" variant="solid" icon={busy ? Loader2 : Search} disabled={busy || q.trim().length < 2}>
          Chercher
        </Button>
      </form>
      {err && <p className="text-sm text-bad" role="alert">{err}</p>}
      {res && (
        <div className="flex flex-col gap-3" role="status">
          <p className="text-sm text-muted">{res.total === 0 ? "Aucun document ne correspond." : `${plural(res.total, "document", "documents")}${res.total > res.hits.length ? ` (les ${res.hits.length} premiers)` : ""}`}</p>
          <ul className="flex flex-col gap-3">
            {res.hits.map((h) => (
              <li key={h.fileId} className="rounded-2xl border border-border bg-surface2 px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link to={`/bibliotheque/fichier/${h.fileId}`} className="font-semibold text-accent-text underline-offset-2 hover:underline">
                    {h.title}
                  </Link>
                  <span className="text-xs text-muted">
                    {h.mimeType === "application/pdf" ? `page ${h.page} · ` : ""}
                    {res.mode === "meaning" ? `similarité ${h.score.toFixed(2)}` : plural(h.matches, "passage", "passages")}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted"><Highlighted text={h.snippet} /></p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
