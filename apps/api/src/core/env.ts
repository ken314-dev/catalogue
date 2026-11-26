// Lecture des variables d'environnement, avec valeurs par défaut.
export const env = {
  PORT: Number(process.env.PORT ?? 3000),
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  // Adresse de la base PostgreSQL (Supabase). Facultative : sans elle, l'API démarre mais n'utilise pas la base.
  DATABASE_URL: process.env.DATABASE_URL,
  // Clé secrète qui signe les connexions. Facultative au démarrage ; sans elle, la connexion est désactivée.
  JWT_SECRET: process.env.JWT_SECRET,
};
