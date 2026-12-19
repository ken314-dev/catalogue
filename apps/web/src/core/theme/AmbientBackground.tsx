// Fond d'ambiance : trois grands halos de couleur (couleurs du thème) qui dérivent très lentement derrière toute l'application.
// L'animation n'utilise que des déplacements (gérés par la carte graphique) : elle ne télécharge rien et pèse très peu.
// Elle s'arrête si l'appareil demande moins de mouvement ou si la personne choisit « Réduire les animations ».
export function AmbientBackground() {
  return (
    <div className="halo-layer" aria-hidden="true">
      <span className="halo halo-1" />
      <span className="halo halo-2" />
      <span className="halo halo-3" />
    </div>
  );
}
