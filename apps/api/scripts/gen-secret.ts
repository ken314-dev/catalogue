// Affiche une clé secrète aléatoire à copier dans apps/api/.env (ligne JWT_SECRET=...).
const bytes = crypto.getRandomValues(new Uint8Array(32));
console.log(Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(""));
