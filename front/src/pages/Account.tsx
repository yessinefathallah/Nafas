import { useMockApi, rest } from "../services/api";
import { flushShopping, refreshShopping, initialize } from "../services/sync";
import { loadInventory } from "../services/inventory";
import { useEffect, useState } from "react";
import {
  Link,
  useNavigate,
  useLocation,
  useParams,
  NavLink,
} from "react-router-dom";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Check, LogOut } from "lucide-react";
import { Button, Container, EmptyState } from "../components/ui";
import { Fields } from "../components/ui/Fields";
import { Breakdown, Lines } from "../components/cart/Summary";
import {
  addressFields,
  contactFields,
  addressSchema,
  profileSchema,
  loginSchema,
  registrationSchema,
} from "../services/forms";
import { auth } from "../services/auth";
import { ordersService } from "../services/orders";
import { useSession } from "../store/session";
import { money } from "../utils";
import { deliveryLabels, paymentLabels } from "../config/commerce";
import type { Order, User, Profile, Address } from "../types";
import { Page, Missing } from "./Catalog";
const intro = !useMockApi
  ? "Connectez-vous pour gérer vos adresses et suivre vos commandes."
  : "Compte de démonstration · Utilisez des données fictives. Les comptes et adresses disparaissent au rechargement.";
const titles = {
  login: "Connexion",
  register: "Créer un compte",
  forgot: "Réinitialiser le mot de passe",
};
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Une erreur est survenue.";
export function Auth({ mode }: { mode: keyof typeof titles }) {
  const [grant, setGrant] = useState("");
  const register = mode === "register";
  const reset = mode === "forgot";
  const navigate = useNavigate();
  const { state } = useLocation();
  const [status, setStatus] = useState("");
  const form = useForm({
    resolver: zodResolver(register ? registrationSchema : loginSchema),
    mode: "onTouched",
  });
  if (mode === "login" && grant)
    return (
      <Recovery
        grant={grant}
        finish={(success) => {
          setGrant("");
          setStatus(
            success
              ? "Mot de passe modifié. Connectez-vous avec votre nouveau mot de passe."
              : "",
          );
        }}
      />
    );
  if (reset && !useMockApi) return <Recovery />;
  return (
    <Container className="auth">
      <h1>{titles[mode]}</h1>
      <p>{intro}</p>
      {reset && useMockApi && (
        <p>
          Définissez un nouveau mot de passe pour ce compte temporaire. Aucun
          e-mail ne sera envoyé.
        </p>
      )}
      <FormProvider {...form}>
        <form
          noValidate
          onSubmit={form.handleSubmit(async (values) => {
            try {
              if (reset) {
                await auth.reset(values);
                form.reset();
                setStatus("Mot de passe modifié. Vous pouvez vous connecter.");
                return;
              }
              await flushShopping().catch(() => {});
              const user = await (register
                ? auth.register(registrationSchema.parse(values))
                : auth.login(values));
              if ("changeToken" in user) {
                form.reset({ email: values.email, password: "" });
                setGrant(user.changeToken);
                return;
              }
              useSession.getState().identify(user);
              if (!useMockApi) {
                await loadInventory();
                await refreshShopping();
                localStorage.setItem(
                  "nafas-session-change",
                  crypto.randomUUID(),
                );
              }
              navigate(
                state?.returnTo?.startsWith("/checkout") ||
                  (user.role === "admin" &&
                    state?.returnTo?.startsWith("/admin"))
                  ? state.returnTo
                  : user.role === "admin"
                    ? "/admin"
                    : "/account",
                { replace: true },
              );
            } catch (e) {
              setStatus(message(e));
            }
          })}
        >
          <Fields
            names={
              register ? [...contactFields, "password"] : ["email", "password"]
            }
            newPassword={mode !== "login"}
          />
          {status && <p role="status">{status}</p>}
          <Button className="w-full" disabled={form.formState.isSubmitting}>
            {register
              ? "Créer mon compte"
              : reset
                ? "Modifier le mot de passe"
                : "Se connecter"}
            <ArrowRight size={18} />
          </Button>
        </form>
      </FormProvider>
      <div className="auth-links">
        {mode === "login" ? (
          <>
            <Link state={state} to="/forgot-password">
              Mot de passe oublié ?
            </Link>
            <Link state={state} to="/register">
              Créer un compte
            </Link>
          </>
        ) : (
          <Link state={state} to="/login">
            Se connecter
          </Link>
        )}
      </div>
    </Container>
  );
}
function ProfileForm({ user }: { user: User }) {
  const form = useForm<Profile>({
    resolver: zodResolver(profileSchema),
    defaultValues: user,
  });
  const [status, set] = useState("");
  return (
    <FormProvider {...form}>
      <form
        className="edit-form"
        noValidate
        onSubmit={form.handleSubmit(async (values) => {
          try {
            useSession.getState().identify(await auth.update(user.id, values));
            set("Profil enregistré.");
          } catch (e) {
            set(message(e));
          }
        })}
      >
        <Fields names={contactFields} />
        <Button>Enregistrer le profil</Button>
        <p role="status">{status}</p>
      </form>
    </FormProvider>
  );
}
function Addresses({ user }: { user: User }) {
  const [index, setIndex] = useState(-1);
  const [status, set] = useState("");
  const form = useForm<Address>({ resolver: zodResolver(addressSchema) });
  function reset() {
    setIndex(-1);
    form.reset({ city: "", street: "", postalCode: "", governorate: "" });
  }
  async function save(list: Address[], notice: string) {
    try {
      useSession.getState().identify(await auth.addresses(user.id, list));
      reset();
      set(notice);
    } catch (e) {
      set(message(e));
    }
  }
  return (
    <>
      {user.addresses.map((a, i) => (
        <div key={i} className="address-row">
          <p>
            {a.street}
            <br />
            {a.postalCode} {a.city}, {a.governorate}
          </p>
          <button
            onClick={() => {
              form.reset(a);
              setIndex(i);
              set("");
            }}
          >
            Modifier
          </button>
          <button
            onClick={() =>
              save(
                user.addresses.filter((_, j) => i !== j),
                "Adresse supprimée.",
              )
            }
          >
            Supprimer
          </button>
        </div>
      ))}
      <p role="status">{status}</p>
      <h2 className="my-5 text-2xl">
        {index === -1 ? "Ajouter une adresse" : "Modifier cette adresse"}
      </h2>
      <FormProvider {...form}>
        <form
          className="edit-form"
          noValidate
          onSubmit={form.handleSubmit((a) =>
            save(
              index === -1
                ? [...user.addresses, a]
                : user.addresses.map((x, i) => (i === index ? a : x)),
              "Adresse enregistrée.",
            ),
          )}
        >
          <Fields names={addressFields} />
          <Button>Enregistrer l’adresse</Button>
          {index !== -1 && (
            <button className="ms-4" type="button" onClick={reset}>
              Annuler
            </button>
          )}
        </form>
      </FormProvider>
    </>
  );
}
const sections = {
  overview: "Mon compte",
  profile: "Mon profil",
  addresses: "Mes adresses",
  orders: "Mes commandes",
};
export function Account({
  section = "overview",
}: {
  section?: keyof typeof sections;
}) {
  const user = useSession((s) => s.user);
  const navigate = useNavigate();
  if (!user && section !== "orders")
    return (
      <Page title="Mon compte">
        <p className="max-w-xl">{intro}</p>
        <div className="guest-links">
          <Link className="button" to="/login">
            Se connecter
          </Link>
          <Link className="text-link" to="/register">
            Créer un compte
          </Link>
          <Link className="text-link" to="/account/orders">
            Commandes invité
          </Link>
        </div>
      </Page>
    );
  return (
    <Page title={sections[section]}>
      <div className="account-grid">
        <nav>
          {Object.entries(sections).map(([key, label]) => (
            <NavLink
              key={key}
              end
              to={key === "overview" ? "/account" : "/account/" + key}
            >
              {label}
            </NavLink>
          ))}
          <Link to="/wishlist">Mes favoris</Link>
          {user ? (
            <button
              onClick={async () => {
                await flushShopping().catch(() => {});
                await useSession.getState().logout();
                if (!useMockApi) {
                  await loadInventory();
                  await refreshShopping();
                  localStorage.setItem(
                    "nafas-session-change",
                    crypto.randomUUID(),
                  );
                }
                navigate("/login", { replace: true });
              }}
            >
              <LogOut size={16} />
              Se déconnecter
            </button>
          ) : (
            <Link to="/login">Se connecter</Link>
          )}
        </nav>
        <section>
          {section === "orders" ? (
            <History />
          ) : (
            user &&
            (section === "profile" ? (
              <ProfileForm user={user} />
            ) : section === "addresses" ? (
              <Addresses user={user} />
            ) : (
              <>
                <h2>Bonjour, {user.firstName}</h2>
                <p className="mt-3">{user.email}</p>
                {user.role === "admin" && (
                  <Link className="text-link mt-4" to="/admin">
                    Administration <ArrowRight size={16} />
                  </Link>
                )}
                {useMockApi ? (
                  <p className="my-6">{intro}</p>
                ) : (
                  <p className="my-6 break-all">
                    Identifiant du compte · <code>{user.id}</code>
                  </p>
                )}
                <Link to="/account/orders" className="button">
                  Mes commandes <ArrowRight size={18} />
                </Link>
              </>
            ))
          )}
        </section>
      </div>
    </Page>
  );
}
function History() {
  const owner = useSession((s) => s.user?.id);
  const [orders, set] = useState<Order[]>();
  const [error, report] = useState(false);
  useEffect(() => {
    let active = true;
    ordersService
      .list(owner)
      .then((data) => {
        if (active) set(data);
      })
      .catch(() => {
        if (active) report(true);
      });
    return () => {
      active = false;
    };
  }, [owner]);
  if (error) return <p role="alert">Impossible de charger les commandes.</p>;
  if (!orders) return <p role="status">Chargement des commandes…</p>;
  if (!orders.length) return <EmptyState title="Aucune commande" />;
  return (
    <>
      {orders.map((o) => (
        <Link className="order-link" key={o.id} to={"/account/orders/" + o.id}>
          <span>
            {o.status === "simulation" ? "Simulation" : o.stage} · {o.id}
            <small>
              {o.createdAt && new Date(o.createdAt).toLocaleDateString("fr-FR")}
            </small>
          </span>
          <strong>{money(o.total)}</strong>
          <ArrowRight size={18} />
        </Link>
      ))}
    </>
  );
}
export function OrderDetails({
  confirmation = false,
}: {
  confirmation?: boolean;
}) {
  const { id } = useParams();
  const owner = useSession((s) => s.user?.id);
  const [order, set] = useState<Order | null>();
  useEffect(() => {
    let active = true;
    ordersService
      .get(id!, owner)
      .then((data) => {
        if (active) set(data ?? null);
      })
      .catch(() => {
        if (active) set(null);
      });
    return () => {
      active = false;
    };
  }, [id, owner]);
  if (order === undefined)
    return <div className="h-80" role="status" aria-label="Chargement" />;
  if (!order) return <Missing />;
  return (
    <Container className="order-view">
      {confirmation && <Check className="mx-auto mb-4" size={32} />}
      <h1>
        {confirmation
          ? order.status === "simulation"
            ? "Commande simulée"
            : "Commande enregistrée"
          : "Détail de la commande"}
      </h1>
      <p>
        Référence <strong>{order.id}</strong>
      </p>
      {order.status === "simulation" && <p>Aucun paiement réel.</p>}
      <Lines lines={order.lines} />
      <Breakdown totals={order} />
      <p>
        {order.stage ?? "Nouvelle"} · {deliveryLabels[order.delivery]} ·{" "}
        {paymentLabels[order.payment]}
      </p>
      <div className="guest-links justify-center">
        <Link className="button" to="/shop">
          Continuer mes achats
        </Link>
        {confirmation &&
          (useMockApi || useSession.getState().user?.role === "admin") && (
            <Link className="text-link" to={"/admin/orders/" + order.id}>
              Voir dans l’administration
            </Link>
          )}
        <Link className="text-link" to="/account/orders">
          Mes commandes
        </Link>
      </div>
    </Container>
  );
}
function Recovery({
  grant,
  finish,
}: {
  grant?: string;
  finish?: (success: boolean) => void;
}) {
  const token = grant || location.hash.slice(1);
  const [busy, working] = useState(false);
  const [message, set] = useState("");
  return (
    <Container className="auth">
      <h1>{token ? "Nouveau mot de passe" : "Mot de passe oublié"}</h1>
      {grant && (
        <p>
          Votre mot de passe temporaire a été utilisé. Choisissez un mot de
          passe différent d’au moins huit caractères dans les 15 minutes pour
          accéder à votre compte.
        </p>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          working(true);
          const data = new FormData(e.currentTarget);
          try {
            if (token) {
              await auth.reset(
                {
                  email: "",
                  password: String(data.get("password")),
                },
                token,
              );
              if (!grant) history.replaceState(null, "", location.pathname);
              useSession.setState({ user: undefined, draft: undefined });
              await initialize();
              if (finish) {
                finish(true);
                return;
              }
            } else await rest.auth.forgot(String(data.get("email")));
            set(
              token
                ? "Mot de passe modifié."
                : "Si votre compte existe, vous recevrez un lien de réinitialisation.",
            );
          } catch (err) {
            set(err instanceof Error ? err.message : "Service indisponible.");
          } finally {
            working(false);
          }
        }}
      >
        {token ? (
          <label>
            Nouveau mot de passe
            <input
              className="field"
              required
              type="password"
              autoComplete="new-password"
              minLength={8}
              name="password"
            />
          </label>
        ) : (
          <label>
            E-mail
            <input
              className="field"
              required
              type="email"
              name="email"
              autoComplete="email"
            />
          </label>
        )}
        <Button disabled={busy}>
          {token ? "Modifier le mot de passe" : "Envoyer le lien"}
        </Button>
        <p role="status">{message}</p>
      </form>
      {finish ? (
        <button disabled={busy} onClick={() => finish(false)}>
          Retour à la connexion
        </button>
      ) : (
        <Link to="/login">Se connecter</Link>
      )}
    </Container>
  );
}
