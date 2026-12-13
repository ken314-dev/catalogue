import { useState } from "react";
import { Dices, UserPlus } from "lucide-react";
import { ConfirmDialog } from "../../core/ui/ConfirmDialog";
import { Button } from "../../core/ui/Button";
import { roleLabels, useUser, type Role } from "../auth";
import { createUser, listUsers, updateUser, type AdminUser } from "./adminApi";
import { useLoad } from "./useLoad";
import { Badge, Field, FormDialog, INPUT, listCard, listRow, Loading, RowButton } from "./ui";

const ROLE_HINT: Record<Role, string> = {
  admin: "Gère tout : comptes, catégories, fichiers de tout le monde.",
  contributor: "Ajoute des fichiers et gère les siens.",
  reader: "Consulte et télécharge, sans rien modifier.",
};

// Mot de passe provisoire lisible (sans caractères qu'on confond : 0/O, 1/l).
function generatePassword(): string {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

type Dialogs = { kind: "create" } | { kind: "edit"; user: AdminUser } | { kind: "password"; user: AdminUser } | { kind: "toggle"; user: AdminUser } | null;

export function UsersSection() {
  const me = useUser();
  const { data, error, reload } = useLoad(listUsers);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const close = () => setDialog(null);
  const done = () => reload();

  if (!data) return <Loading error={error} onRetry={reload} />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {data.length} compte{data.length > 1 ? "s" : ""}. Un compte désactivé ne peut plus se connecter, mais ses fichiers restent.
        </p>
        <Button variant="solid" icon={UserPlus} onClick={() => setDialog({ kind: "create" })}>
          Nouveau compte
        </Button>
      </div>

      <ul className={listCard}>
        {data.map((u) => {
          const mine = u.id === me.id;
          return (
            <li key={u.id} className={listRow}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface2 text-base font-bold" aria-hidden="true">
                {u.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-[1_1_220px]">
                <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                  <span className="truncate">{u.name}</span>
                  {mine && <Badge tone="accent">Toi</Badge>}
                  {u.disabled && <Badge tone="bad">Désactivé</Badge>}
                </p>
                <p className="truncate text-[13px] text-muted">{u.email}</p>
              </div>
              <div className="flex flex-col text-[13px] text-muted sm:w-40">
                <span className="font-semibold text-text">{roleLabels[u.role]}</span>
                <span>
                  {u.filesCount} fichier{u.filesCount > 1 ? "s" : ""}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <RowButton onClick={() => setDialog({ kind: "edit", user: u })}>Modifier</RowButton>
                <RowButton onClick={() => setDialog({ kind: "password", user: u })}>Mot de passe</RowButton>
                {!mine && (
                  <RowButton danger={!u.disabled} onClick={() => setDialog({ kind: "toggle", user: u })}>
                    {u.disabled ? "Réactiver" : "Désactiver"}
                  </RowButton>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {dialog?.kind === "create" && <CreateForm onClose={close} onDone={done} />}
      {dialog?.kind === "edit" && <EditForm user={dialog.user} self={dialog.user.id === me.id} onClose={close} onDone={done} />}
      {dialog?.kind === "password" && <PasswordForm user={dialog.user} onClose={close} onDone={done} />}
      {dialog?.kind === "toggle" && (
        <ConfirmDialog
          open
          title={dialog.user.disabled ? "Réactiver ce compte ?" : "Désactiver ce compte ?"}
          confirmLabel={dialog.user.disabled ? "Réactiver" : "Désactiver"}
          danger={!dialog.user.disabled}
          onClose={close}
          onConfirm={async () => {
            await updateUser(dialog.user.id, { disabled: !dialog.user.disabled });
            done();
          }}
        >
          {dialog.user.disabled ? `${dialog.user.name} pourra de nouveau se connecter.` : `${dialog.user.name} sera déconnecté tout de suite et ne pourra plus se connecter. Ses fichiers restent dans la bibliothèque.`}
        </ConfirmDialog>
      )}
    </div>
  );
}

function RoleSelect({ id, value, onChange, disabled }: { id: string; value: Role; onChange: (r: Role) => void; disabled?: boolean }) {
  return (
    <Field label="Rôle" htmlFor={id} hint={disabled ? "Tu ne peux pas changer ton propre rôle." : ROLE_HINT[value]}>
      <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as Role)} className={INPUT}>
        {(Object.keys(roleLabels) as Role[]).map((r) => (
          <option key={r} value={r}>
            {roleLabels[r]}
          </option>
        ))}
      </select>
    </Field>
  );
}

function PasswordField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Mot de passe" htmlFor={id} hint="8 caractères minimum. Il est affiché pour que tu puisses le transmettre à la personne.">
      <div className="flex gap-2">
        <input id={id} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" spellCheck={false} className={INPUT} />
        <Button variant="ghost" icon={Dices} onClick={() => onChange(generatePassword())} className="shrink-0">
          Générer
        </Button>
      </div>
    </Field>
  );
}

function CreateForm({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("contributor");
  const [password, setPassword] = useState(generatePassword);
  return (
    <FormDialog
      title="Nouveau compte"
      confirmLabel="Créer le compte"
      onClose={onClose}
      onSubmit={async () => {
        await createUser({ email, name, role, password });
        onDone();
      }}
    >
      <Field label="Adresse e-mail" htmlFor="u-email">
        <input id="u-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} required />
      </Field>
      <Field label="Nom affiché" htmlFor="u-name">
        <input id="u-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={INPUT} required />
      </Field>
      <RoleSelect id="u-role" value={role} onChange={setRole} />
      <PasswordField id="u-pass" value={password} onChange={setPassword} />
    </FormDialog>
  );
}

function EditForm({ user, self, onClose, onDone }: { user: AdminUser; self: boolean; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState<Role>(user.role);
  return (
    <FormDialog
      title="Modifier le compte"
      confirmLabel="Enregistrer"
      onClose={onClose}
      onSubmit={async () => {
        await updateUser(user.id, { name, ...(self ? {} : { role }) });
        onDone();
      }}
    >
      <p className="text-sm text-muted">{user.email}</p>
      <Field label="Nom affiché" htmlFor="u-name">
        <input id="u-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={INPUT} required />
      </Field>
      <RoleSelect id="u-role" value={role} onChange={setRole} disabled={self} />
    </FormDialog>
  );
}

function PasswordForm({ user, onClose, onDone }: { user: AdminUser; onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState(generatePassword);
  return (
    <FormDialog
      title="Nouveau mot de passe"
      confirmLabel="Changer le mot de passe"
      onClose={onClose}
      onSubmit={async () => {
        await updateUser(user.id, { password });
        onDone();
      }}
    >
      <p className="text-sm text-muted">
        Compte de {user.name} ({user.email}). L'ancien mot de passe cessera de marcher.
      </p>
      <PasswordField id="u-newpass" value={password} onChange={setPassword} />
    </FormDialog>
  );
}
