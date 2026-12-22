import { Users } from "./Users";
import { Coupons } from "./Coupons";
import { Shipping } from "./Shipping";
import { Inbox } from "./Inbox";
import { useSession } from "../../store/session";
import { useMockApi, request } from "../../services/api";
import { useState, useEffect } from "react";
import {
  Routes,
  Route,
  NavLink,
  Link,
  Navigate,
  useLocation,
} from "react-router-dom";
import {
  UsersRound,
  ArrowUpRight,
  LayoutDashboard,
  Truck,
  TicketPercent,
  Mail,
  Package,
  ShoppingBag,
  Plus,
  Search,
  ChevronRight,
  ArrowRight,
  Monitor,
  Image as ImageIcon,
} from "lucide-react";
import { Brand } from "../../components/layout/Chrome";
import { useInventory } from "../../store/inventory";
import { useStore } from "../../store";
import { catalog, normalize } from "../../services";
import { orderContact } from "../../services/orders";
import { money } from "../../utils";
import { stages, type Order, type Product } from "../../types";
import { Editor } from "./Editor";
import { OrderView } from "./OrderView";
import "../../assets/admin.css";

export function Admin() {
  const user = useSession((s) => s.user);
  const path = useLocation().pathname;
  const [ready, set] = useState(useMockApi);
  const [error, report] = useState("");
  useEffect(() => {
    if (useMockApi || user?.role !== "admin") return;
    let current = true;
    async function refresh() {
      try {
        const orders = await request<Order[]>("GET", "/admin/orders");
        if (current) {
          useStore.setState({ orders });
          set(true);
          report("");
        }
      } catch {
        if (current)
          report("Accès expiré ou serveur indisponible. Rechargez la page.");
      }
    }
    void refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      current = false;
      clearInterval(timer);
      useStore.setState({ orders: [] });
    };
  }, [user]);
  if (!useMockApi && !user)
    return <Navigate replace to="/login" state={{ returnTo: path }} />;
  if (!useMockApi && user?.role !== "admin")
    return (
      <main className="wrap page">
        <h1>Accès réservé</h1>
        <p>Votre compte ne dispose pas des autorisations nécessaires.</p>
        <Link className="button mt-6" to="/account">
          Mon compte
        </Link>
      </main>
    );
  if (error || !ready)
    return (
      <main className="wrap page" role="status">
        {error || "Chargement des commandes…"}
      </main>
    );
  return <Dashboard />;
}
function Dashboard() {
  const count = useStore(
    (s) =>
      s.orders.filter(
        (o) =>
          (useMockApi || o.status !== "simulation") &&
          (!o.stage || o.stage === "Nouvelle"),
      ).length,
  );
  return (
    <div className="admin">
      <aside className="desk-nav">
        <Brand />
        <div className="desk-label">Administration</div>
        <nav aria-label="Administration">
          <NavLink end to="/admin">
            <LayoutDashboard />
            Vue d’ensemble
          </NavLink>
          <NavLink to="/admin/orders">
            <ShoppingBag />
            Commandes{count > 0 && <small>{count}</small>}
          </NavLink>
          {!useMockApi && (
            <NavLink to="/admin/users">
              <UsersRound />
              Utilisateurs
            </NavLink>
          )}
          <NavLink to="/admin/products">
            <Package />
            Produits
          </NavLink>
          {!useMockApi && (
            <NavLink to="/admin/messages">
              <Mail />
              Messages
            </NavLink>
          )}
          <NavLink to="/admin/coupons">
            <TicketPercent />
            Codes promo
          </NavLink>
          <NavLink to="/admin/shipping">
            <Truck />
            Livraison
          </NavLink>
        </nav>
        <Link to="/" className="desk-return">
          Voir la boutique <ArrowUpRight />
        </Link>
      </aside>
      <main id="contenu" tabIndex={-1}>
        <div className="desk-meta">
          <span>
            NAFAS <span aria-hidden="true">/</span> Gestion
          </span>
          <span>
            <Monitor />{" "}
            {useMockApi ? (
              "Démo locale · Sans authentification"
            ) : (
              <Link to="/account">Mon compte</Link>
            )}
          </span>
        </div>
        <Routes>
          {!useMockApi && <Route path="messages" element={<Inbox />} />}
          {!useMockApi && <Route path="users" element={<Users />} />}
          <Route path="coupons" element={<Coupons />} />
          <Route path="shipping" element={<Shipping />} />
          <Route index element={<Overview />} />
          <Route path="products" element={<Products />} />
          <Route path="products/new" element={<Editor />} />
          <Route path="products/:id" element={<Editor />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderView />} />
          <Route path="*" element={<Navigate replace to="/admin" />} />
        </Routes>
      </main>
    </div>
  );
}
function NewProduct() {
  return (
    <Link to="/admin/products/new" className="button">
      <Plus />
      Ajouter un produit
    </Link>
  );
}
function Overview() {
  const products = useInventory((s) => s.products).filter((p) => !p.archived);
  const orders = useStore((s) => s.orders);
  const active = orders.filter(
    (o) => o.stage !== "Annulée" && (useMockApi || o.status !== "simulation"),
  );
  const unfilled = active.filter(
    (o) => o.stage !== "Livrée" && o.stage !== "Expédiée",
  );
  return (
    <>
      <div className="desk-title">
        <h1>Vue d’ensemble</h1>
        <NewProduct />
      </div>
      <div className="desk-stats">
        <Link to="/admin/orders">
          <span>Commandes à traiter</span>
          <strong>{unfilled.length}</strong>
        </Link>
        <Link to="/admin/orders">
          <span>
            {useMockApi
              ? "Total simulé hors annulations"
              : "Commandes hors simulations"}
          </span>
          <strong>{money(active.reduce((n, o) => n + o.total, 0))}</strong>
        </Link>
        <Link to="/admin/products">
          <span>Produits publiés</span>
          <strong>{products.length}</strong>
        </Link>
      </div>
      <section className="desk-panel">
        <div className="desk-head">
          <h2>Dernières commandes</h2>
          <Link to="/admin/orders">
            Tout voir <ArrowRight />
          </Link>
        </div>
        <OrderRows orders={orders.slice(0, 5)} />
      </section>
      <section className="desk-panel">
        <div className="desk-head">
          <h2>Catalogue</h2>
          <Link to="/admin/products">
            Gérer les produits <ArrowRight />
          </Link>
        </div>
        <ProductRows products={products.slice(0, 6)} />
      </section>
    </>
  );
}
function ProductRows({ products }: { products: Product[] }) {
  if (!products.length)
    return <p className="desk-empty">Aucun produit à afficher.</p>;
  return (
    <div className="desk-table">
      <div className="desk-row desk-columns">
        <span>Produit</span>
        <span>Prix</span>
        <span>Stock</span>
        <span>Statut</span>
      </div>
      {products.map((p) => (
        <Link key={p.id} className="desk-row" to={"/admin/products/" + p.id}>
          <div className="desk-name">
            <img src={p.image} alt="" />
            <div>
              <strong>{p.name}</strong>
              <small>
                {p.sku} · {catalog.category(p.category)?.short}
              </small>
            </div>
          </div>
          <span>{money(p.price)}</span>
          <span>{p.stock} unités</span>
          <span className="desk-status" data-muted={p.archived || !p.available}>
            {p.archived ? "Archivé" : p.available ? "Publié" : "Épuisé"}
          </span>
          <ChevronRight />
        </Link>
      ))}
    </div>
  );
}
function Products() {
  const products = useInventory((s) => s.products);
  const [q, set] = useState("");
  const [filter, select] = useState("");
  const location = useLocation();
  const rows = products.filter(
    (p) =>
      normalize(p.name + " " + p.sku).includes(normalize(q.trim())) &&
      (!filter ||
        (filter === "archive"
          ? p.archived
          : filter === "stock"
            ? !p.archived && !p.available
            : !p.archived)),
  );
  return (
    <>
      <div className="desk-title">
        <h1>Produits</h1>
        <NewProduct />
      </div>
      {location.state?.notice && (
        <p className="desk-success" role="status">
          {location.state.notice}
        </p>
      )}
      <div className="desk-tools">
        <label>
          <Search />
          <input
            type="search"
            aria-label="Rechercher un produit"
            placeholder="Nom ou référence"
            value={q}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <select
          aria-label="Filtrer les produits"
          value={filter}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Tous les produits</option>
          <option value="active">Publiés</option>
          <option value="stock">Épuisés</option>
          <option value="archive">Archivés</option>
        </select>
      </div>
      <section className="desk-panel">
        <ProductRows products={rows} />
      </section>
    </>
  );
}
function OrderRows({
  orders,
  filtered = false,
}: {
  orders: Order[];
  filtered?: boolean;
}) {
  if (!orders.length)
    return filtered ? (
      <p className="desk-empty">Aucune commande pour cette recherche.</p>
    ) : (
      <div className="desk-empty">
        <ShoppingBag />
        <strong>Aucune commande pour le moment</strong>
        <p>Les nouvelles commandes apparaîtront ici.</p>
        <Link to="/shop">
          Découvrir la boutique <ArrowUpRight />
        </Link>
      </div>
    );
  return (
    <div className="desk-table">
      <div className="desk-row desk-columns">
        <span>Commande</span>
        <span>Montant</span>
        <span>Articles</span>
        <span>Statut</span>
      </div>
      {orders.map((o) => {
        const customer = orderContact(o.id);
        return (
          <Link key={o.id} className="desk-row" to={"/admin/orders/" + o.id}>
            <div>
              <strong>{o.id}</strong>
              <small>
                {customer
                  ? customer.firstName + " " + customer.lastName + " · "
                  : ""}
                {new Date(o.createdAt).toLocaleDateString("fr-FR")}
              </small>
            </div>
            <span>{money(o.total)}</span>
            <span className="flex items-center gap-2">
              {o.lines.reduce((n, l) => n + l.quantity, 0)}{" "}
              {o.lines.some((l) => l.customization) && (
                <ImageIcon aria-label="Personnalisation" />
              )}
            </span>
            <span className="desk-status" data-muted={o.stage === "Annulée"}>
              {!useMockApi && o.status === "simulation" ? "Test · " : ""}
              {o.stage ?? "Nouvelle"}
            </span>
            <ChevronRight />
          </Link>
        );
      })}
    </div>
  );
}
function Orders() {
  const orders = useStore((s) => s.orders);
  const [q, set] = useState("");
  const [filter, select] = useState("");
  const rows = orders.filter((o) => {
    const c = orderContact(o.id);
    return (
      (!filter || (o.stage ?? "Nouvelle") === filter) &&
      normalize(
        [
          o.id,
          c?.firstName,
          c?.lastName,
          c?.phone,
          c?.email,
          ...o.lines.map((l) => l.name),
        ].join(" "),
      ).includes(normalize(q.trim()))
    );
  });
  return (
    <>
      <div className="desk-title">
        <h1>Commandes</h1>
      </div>
      <div className="desk-tools">
        <label>
          <Search />
          <input
            type="search"
            placeholder="Référence, client ou produit"
            aria-label="Rechercher une commande"
            value={q}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <select
          aria-label="Filtrer les commandes"
          value={filter}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Tous les statuts</option>
          {stages.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <section className="desk-panel">
        <OrderRows orders={rows} filtered={!!q || !!filter} />
      </section>
      {useMockApi && (
        <p className="desk-note">
          Les coordonnées de livraison sont disponibles dans l’onglet de
          commande jusqu’au rechargement. Utilisez des données fictives.
        </p>
      )}
    </>
  );
}
