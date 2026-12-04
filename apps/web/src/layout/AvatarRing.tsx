// Initiale de la personne dans un anneau dégradé qui tourne lentement. L'animation s'arrête si l'appareil demande moins de mouvement.
export function AvatarRing({ initial, size = 76 }: { initial: string; size?: number }) {
  return (
    <div className="relative shrink-0 rounded-full p-[3px]" style={{ width: size, height: size }}>
      <span
        aria-hidden="true"
        className="absolute inset-0 animate-[spin_10s_linear_infinite] rounded-full motion-reduce:animate-none"
        style={{ background: "conic-gradient(from 0deg, var(--c2), var(--c1), var(--c3), var(--c1), var(--c2))" }}
      />
      <span className="relative flex h-full w-full items-center justify-center rounded-full bg-surface2 font-bold" style={{ fontSize: size * 0.34 }}>
        {initial}
      </span>
    </div>
  );
}
