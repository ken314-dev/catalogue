// Les extraits de l'API entourent les mots trouvés de repères privés (U+E000 et U+E001) : on les transforme en surlignage.
export function Highlighted({ text }: { text: string }) {
  const parts = text.split(/([^]*)/);
  return (
    <>
      {parts.map((p, i) => (p.startsWith("") ? <mark key={i} className="rounded bg-accent/25 px-0.5 text-text">{p.slice(1, -1)}</mark> : <span key={i}>{p}</span>))}
    </>
  );
}
