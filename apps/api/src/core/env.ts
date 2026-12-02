// Lecture des variables d'environnement, avec valeurs par défaut.
export const env = {
  PORT: Number(process.env.PORT ?? 3000),
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  // Adresse de la base PostgreSQL (Supabase). Facultative : sans elle, l'API démarre mais n'utilise pas la base.
  DATABASE_URL: process.env.DATABASE_URL,
  // Clé secrète qui signe les connexions. Facultative au démarrage ; sans elle, la connexion est désactivée.
  JWT_SECRET: process.env.JWT_SECRET,
  // Stockage des fichiers (Cloudflare R2, compatible S3). Facultatif : sans lui, l'envoi de fichiers est désactivé.
  S3_ENDPOINT: process.env.S3_ENDPOINT,
  S3_BUCKET: process.env.S3_BUCKET,
  S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
  S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
  S3_REGION: process.env.S3_REGION ?? "auto",
  // Taille maximale d'un fichier envoyé, en méga-octets.
  MAX_UPLOAD_MB: Number(process.env.MAX_UPLOAD_MB ?? 50),
};
