import { money } from "../utils";
import { brand } from "../config/brand";
import { useSubmission } from "../hooks/useSubmission";
import { enquiries, useMockApi } from "../services/api";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Container } from "../components/ui";

import { catalog, productUrl } from "../services";
function Newsletter() {
  const { busy, done, error, run } = useSubmission();
  return (
    <section className="newsletter">
      <Container className="flex flex-wrap justify-between items-center gap-6">
        <div>
          <h2>La lettre NAFAS</h2>
          <p className="text-sm mt-2">
            Nouveaux parfums et conseils d’entretien.{" "}
            {useMockApi && "Inscription en démonstration."}
          </p>
        </div>
        {done ? (
          <p role="status" className="text-sm">
            {useMockApi
              ? "Inscription simulée. Aucune adresse conservée."
              : "Votre inscription est confirmée."}
          </p>
        ) : (
          <form
            className="flex border-b w-full max-w-md"
            onSubmit={(e) => {
              e.preventDefault();
              const email = String(new FormData(e.currentTarget).get("email"));
              void run((signal) => enquiries.newsletter(email, signal));
            }}
          >
            <input
              className="min-w-0 flex-1"
              name="email"
              autoComplete="email"
              aria-label="Adresse e-mail"
              type="email"
              placeholder="Votre adresse e-mail"
              required
            />
            <button
              disabled={busy}
              className="flex items-center gap-2 text-sm font-semibold min-h-12"
            >
              {busy ? "En cours…" : "S’inscrire"} <ArrowRight size={18} />
            </button>
          </form>
        )}
        {error && (
          <p role="alert" className="issue">
            {error}
          </p>
        )}
      </Container>
    </section>
  );
}
export function Home() {
  const products = catalog.list().data;
  return (
    <>
      <section className="hero">
        <img
          className="scene"
          fetchPriority="high"
          width="1080"
          height="1350"
          src="/nafas/rond.jpg"
          alt="Arbre parfumé rond NAFAS noir et or"
        />
        <Container className="relative h-full flex items-end min-[761px]:items-center">
          <div className="copy">
            <div className="eyebrow">NAFAS Car Parfumes · Tunisie</div>
            <h1>
              Votre parfum, <br />
              <em>votre signature.</em>
            </h1>
            <p>
              Parfums à suspendre, créations sur mesure et soins automobiles
              signés NAFAS.
            </p>
            <div className="hero-actions">
              <Link className="button gold" to="/shop">
                Découvrir la collection <ArrowRight size={19} />
              </Link>
              {catalog.product("personnalisation") && (
                <Link className="custom-link" to="/nafas/personnalisation">
                  Créer mon modèle <ArrowUpRight size={16} />
                </Link>
              )}
            </div>
          </div>
        </Container>
      </section>
      <Container className="section" id="gamme">
        <div className="section-title">
          <h2>La gamme NAFAS</h2>
          <a href={brand.instagram} target="_blank" rel="noreferrer">
            Instagram <ArrowUpRight size={16} />
          </a>
        </div>
        {!products.some((item) => item.featured) && (
          <Link className="text-link" to="/shop">
            Voir la boutique <ArrowRight size={16} />
          </Link>
        )}
        <div className="range-grid">
          {products
            .filter((item) => item.featured)
            .map((item) => (
              <Link key={item.slug} to={productUrl(item)}>
                <div>
                  <img
                    src={item.image}
                    alt=""
                    loading="lazy"
                    width="1080"
                    height="1350"
                  />
                </div>
                <h3>
                  {item.name} <ArrowUpRight size={17} />
                </h3>
                <p>{item.specifications.Usage || item.description}</p>
                <strong className="block mt-2 text-sm">
                  {money(item.price)}
                </strong>
              </Link>
            ))}
        </div>
      </Container>
      <Container className="section" id="collections">
        <div className="section-title">
          <h2>Nos collections</h2>
          <Link to="/shop">
            Voir la boutique <ArrowUpRight size={17} />
          </Link>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8">
          {[
            "parfums",
            "exterieur",
            "nettoyage",
            "accessoires",
            "detailing",
            "kits",
          ].map((slug) => {
            const c = catalog.categories.find((c) => c.slug === slug)!;
            return (
              <Link
                key={slug}
                className="flex items-center justify-between border-b border-[#E5E2DA] py-6 text-sm font-semibold"
                to={"/collections/" + slug}
              >
                <span>{c.name}</span>
                <span className="flex items-center gap-3">
                  {catalog.list(slug).data.length}
                  <ArrowUpRight size={18} />
                </span>
              </Link>
            );
          })}
        </div>
      </Container>
      <Newsletter />
    </>
  );
}
