import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Search, RefreshCw } from "lucide-react";
import { Dialog } from "../../components/ui";
import { useSession } from "../../store/session";
import { useStore } from "../../store";
import { normalize } from "../../services";
import { money } from "../../utils";
import {
  listUsers,
  manageAccount,
  type ManagedUser,
  type AccountAction,
} from "../../services/users";

const labels = {
  promote: "Nommer administrateur",
  demote: "Retirer le rôle administrateur",
  disable: "Désactiver le compte",
  enable: "Réactiver le compte",
  temporary: "Envoyer un mot de passe temporaire",
  reset: "Envoyer un lien de réinitialisation",
  revoke: "Fermer toutes les sessions",
};
const warnings = {
  promote:
    "Vérifiez l’identité et l’identifiant du compte. Cette personne pourra gérer les utilisateurs, les commandes et les données clients.",
  demote: "Cette personne perdra son accès à l’administration.",
  disable:
    "Cette personne ne pourra plus se connecter. Ses commandes seront conservées.",
  enable: "Cette personne pourra de nouveau se connecter avec son rôle actuel.",
  temporary:
    "Le client recevra par e-mail un mot de passe à usage unique valable 30 minutes. Son mot de passe actuel sera remplacé et il devra en choisir un nouveau avant d’accéder à son compte.",
  reset:
    "Le lien sera envoyé à l’adresse de ce compte. Il sera valable 30 minutes et remplacera tout lien précédent.",
  revoke: "Cette personne devra se reconnecter sur tous ses appareils.",
};
const success = {
  promote: "Rôle administrateur accordé",
  demote: "Rôle administrateur retiré",
  disable: "Compte désactivé",
  enable: "Compte réactivé",
  temporary: "Envoi du mot de passe temporaire accepté",
  reset: "Envoi du lien accepté",
  revoke: "Sessions fermées",
};
function actions(user: ManagedUser): AccountAction[] {
  if (user.disabled) return ["enable"];
  return [
    "reset",
    ...(user.role === "customer" ? ["temporary" as const] : []),
    "revoke",
    user.role === "admin" ? "demote" : "promote",
    "disable",
  ];
}

export function Users() {
  const self = useSession((s) => s.user?.id);
  const orders = useStore((s) => s.orders);
  const [users, setUsers] = useState<ManagedUser[]>();
  const [version, reload] = useState(0);
  const [query, search] = useState("");
  const [filter, select] = useState("");
  const [open, expand] = useState("");
  const [pending, ask] = useState<{
    user: ManagedUser;
    action: AccountAction;
  }>();
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const [message, notify] = useState("");
  const [page, setPage] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    listUsers(ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) setUsers(data);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) report(e.message);
      });
    return () => ctrl.abort();
  }, [version]);
  const rows = (users ?? []).filter((u) => {
    const match =
      !filter ||
      filter === u.role ||
      (filter === "disabled" && u.disabled) ||
      (filter === "active" && !u.disabled);
    return (
      match &&
      normalize(
        [u.firstName, u.lastName, u.email, u.phone, u.id].join(" "),
      ).includes(normalize(query.trim()))
    );
  });
  const pages = Math.max(1, Math.ceil(rows.length / 20));
  const current = Math.min(page, pages - 1);
  async function confirm() {
    if (!pending || busy) return;
    const { user, action } = pending;
    setBusy(true);
    try {
      const changed = await manageAccount(user, action);
      if (changed)
        setUsers((prev) =>
          prev?.map((row) => (row.id === user.id ? changed : row)),
        );
      notify(success[action] + " · " + user.email);
      ask(undefined);
    } catch (e) {
      report(e instanceof Error ? e.message : "Opération impossible.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="desk-title">
        <h1>Utilisateurs</h1>
        <button
          className="desk-add"
          onClick={() => {
            setUsers(undefined);
            report("");
            notify("");
            reload(version + 1);
          }}
        >
          <RefreshCw />
          Actualiser
        </button>
      </div>
      <div className="desk-tools">
        <label>
          <Search />
          <input
            type="search"
            aria-label="Rechercher un utilisateur"
            placeholder="Nom, e-mail, téléphone ou identifiant"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <select
          aria-label="Filtrer les utilisateurs"
          value={filter}
          onChange={(e) => {
            select(e.target.value);
            setPage(0);
          }}
        >
          <option value="">Tous les comptes</option>
          <option value="admin">Administrateurs</option>
          <option value="customer">Clients</option>
          <option value="active">Actifs</option>
          <option value="disabled">Désactivés</option>
        </select>
      </div>
      {message && (
        <p role="status" className="desk-success">
          {message}
        </p>
      )}
      {!pending && error && (
        <p role="alert" className="desk-error">
          {error}
        </p>
      )}
      <section className="desk-panel user-directory">
        {!users && !error && <p role="status">Chargement des comptes…</p>}
        {users && (
          <div className="desk-head">
            <h2>
              {rows.length} compte{rows.length !== 1 ? "s" : ""}
            </h2>
          </div>
        )}
        {users && !rows.length && (
          <p className="desk-empty">
            Aucun compte ne correspond à votre recherche.
          </p>
        )}
        {rows.slice(current * 20, current * 20 + 20).map((u) => {
          const active = open === u.id;
          const history = active ? orders.filter((o) => o.owner === u.id) : [];
          return (
            <article key={u.id}>
              <button
                className="user-summary"
                aria-expanded={active}
                onClick={() => expand(active ? "" : u.id)}
              >
                <span>
                  <strong>
                    {u.firstName} {u.lastName}
                    {self === u.id ? " (vous)" : ""}
                  </strong>
                  <small>{u.email}</small>
                </span>
                <span>{u.role === "admin" ? "Administrateur" : "Client"}</span>
                <span className="desk-status" data-muted={u.disabled}>
                  {u.disabled ? "Désactivé" : "Actif"}
                </span>
                <ChevronDown aria-hidden="true" />
              </button>
              {active && (
                <div className="user-details">
                  <div>
                    <p>{u.phone}</p>
                    <p>Identifiant · {u.id}</p>
                    <h3>Commandes du compte ({history.length})</h3>
                    {history.length ? (
                      history.map((o) => (
                        <Link
                          className="user-order"
                          key={o.id}
                          to={"/admin/orders/" + o.id}
                        >
                          <strong>{o.id}</strong>
                          <span>
                            {new Date(o.createdAt).toLocaleDateString("fr-FR")}
                          </span>
                          <span>
                            {o.status === "simulation" ? "Simulation" : o.stage}
                          </span>
                          <span>{money(o.total)}</span>
                        </Link>
                      ))
                    ) : (
                      <p>Aucune commande associée à ce compte.</p>
                    )}
                  </div>
                  <div className="user-actions">
                    {self === u.id ? (
                      <p>
                        Votre accès est protégé.{" "}
                        <Link className="underline" to="/account">
                          Mon compte
                        </Link>
                      </p>
                    ) : (
                      actions(u).map((action) => (
                        <button
                          key={action}
                          onClick={() => {
                            notify("");
                            report("");
                            ask({ user: u, action });
                          }}
                        >
                          {labels[action]}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </article>
          );
        })}
        {pages > 1 && (
          <div className="flex justify-between items-center py-4">
            <button disabled={!current} onClick={() => setPage(current - 1)}>
              Précédent
            </button>
            <span>
              {current + 1} / {pages}
            </span>
            <button
              disabled={current + 1 === pages}
              onClick={() => setPage(current + 1)}
            >
              Suivant
            </button>
          </div>
        )}
      </section>
      {pending && (
        <Dialog
          title={labels[pending.action]}
          kind="account-action"
          close={() => {
            if (!busy) {
              ask(undefined);
              report("");
            }
          }}
        >
          <strong>
            {pending.user.firstName} {pending.user.lastName}
          </strong>
          <p>{pending.user.email}</p>
          <p className="my-4">{warnings[pending.action]}</p>
          {pending.action !== "reset" && pending.action !== "enable" && (
            <p className="desk-note">
              Les sessions ouvertes et les liens de réinitialisation seront
              invalidés.
            </p>
          )}
          {error && (
            <p className="desk-error" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end items-center gap-6 mt-6">
            <button
              disabled={busy}
              onClick={() => {
                ask(undefined);
                report("");
              }}
            >
              Annuler
            </button>
            <button disabled={busy} className="button" onClick={confirm}>
              {busy ? "En cours…" : "Confirmer"}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
