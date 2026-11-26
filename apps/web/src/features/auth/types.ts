export type Role = "admin" | "contributor" | "reader";

export type User = { id: string; email: string; name: string; role: Role };

export const roleLabels: Record<Role, string> = {
  admin: "Administrateur",
  contributor: "Contributeur",
  reader: "Lecteur",
};
