import { catalog } from "../services";
import { brand } from "../config/brand";
import { Link, useParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Page, Missing } from "./Catalog";
import { Button, Input, Select, Container } from "../components/ui";
import { useSubmission } from "../hooks/useSubmission";
import { enquiries, useMockApi } from "../services/api";
export function Contact() {
  const { busy, done, error, run } = useSubmission();
  return (
    <Container className="editorial contact-page">
      <div>
        <div className="kicker">Service client</div>
        <h1>Contact</h1>
        <p>
          Vous hésitez entre deux parfums ? Pour un conseil d’entretien,
          précisez la matière à nettoyer. Pour une commande, indiquez sa
          référence.
        </p>
        <p>
          Choisissez vos articles, ajoutez-les au panier et finalisez votre
          commande sur le site.{" "}
          {useMockApi &&
            "La boutique fonctionne actuellement en mode simulation."}
        </p>
        <div className="contact-links">
          <a href={brand.instagram} target="_blank" rel="noreferrer">
            {brand.handle} <ArrowRight size={18} />
          </a>
          <a href={brand.tel}>
            {brand.phone} <ArrowRight size={18} />
          </a>
          <a href={"mailto:" + brand.email}>
            {brand.email} <ArrowRight size={18} />
          </a>
          {catalog.product("personnalisation") && (
            <Link to="/nafas/personnalisation">
              Personnaliser mon arbre <ArrowRight size={18} />
            </Link>
          )}
          <Link to="/account/orders">
            Mes commandes <ArrowRight size={18} />
          </Link>
          <Link to="/infos/livraison">
            Livraison et retours <ArrowRight size={18} />
          </Link>
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const field = (key: string) => String(data.get(key)).trim();
          void run((signal) =>
            enquiries.contact(
              {
                email: field("email"),
                subject: field("subject"),
                name: field("name"),
                message: field("message"),
              },
              signal,
            ),
          );
        }}
      >
        <div className="fields">
          <label>
            Nom
            <Input autoComplete="name" required name="name" pattern=".*\S.*" />
          </label>
          <label>
            Adresse e-mail
            <Input autoComplete="email" type="email" required name="email" />
          </label>
          <label className="wide">
            Sujet
            <Select name="subject">
              <option>Choisir un parfum</option>
              <option>Conseil d’entretien</option>
              <option>Suivi de commande</option>
              <option>Autre demande</option>
            </Select>
          </label>
          <label className="wide">
            Message
            <textarea
              name="message"
              rows={5}
              maxLength={2000}
              required
              className="field"
            />
          </label>
        </div>
        {useMockApi && (
          <p className="note">
            Formulaire de démonstration. Aucun message ne sera envoyé.
          </p>
        )}
        {done ? (
          <p role="status">
            {useMockApi
              ? "Message validé en mode démonstration."
              : "Votre message a été envoyé."}
          </p>
        ) : (
          <Button disabled={busy}>
            {busy
              ? "En cours…"
              : useMockApi
                ? "Vérifier le message"
                : "Envoyer le message"}{" "}
            <ArrowRight size={18} />
          </Button>
        )}
        {error && (
          <p role="alert" className="issue">
            {error}
          </p>
        )}
      </form>
    </Container>
  );
}
export function About() {
  return (
    <Container className="editorial about-page">
      <div>
        <div className="kicker">À propos de NAFAS</div>
        <h1>
          NAFAS, <em>marque tunisienne</em>
        </h1>
        <p>
          En arabe,{" "}
          <span lang="ar" dir="rtl">
            نَفَس
          </span>{" "}
          signifie « souffle ». NAFAS Car Parfumes crée des accessoires parfumés
          pour la voiture et des produits d’entretien pour l’habitacle et les
          pneus.
        </p>
        <p>
          Fondée par{" "}
          <a
            className="underline"
            href="https://www.instagram.com/_imdhiaa_/"
            target="_blank"
            rel="noreferrer"
          >
            @_imdhiaa_
          </a>
          , la marque propose aussi des suspensions personnalisées pour les
          entreprises et les événements. Une forme, une couleur, un parfum et
          votre logo composent votre modèle.
        </p>
        {catalog.product("personnalisation") && (
          <Link className="button" to="/nafas/personnalisation">
            Créer mon modèle <ArrowRight size={18} />
          </Link>
        )}
      </div>
      <img
        src="/nafas/rond.jpg"
        width="520"
        height="520"
        alt="Suspension parfumée NAFAS"
      />
      <img
        loading="lazy"
        src="/nafas/dashboard.jpg"
        width="624"
        height="624"
        alt="Dashboard Premium de NAFAS"
      />
      <div>
        <h2>À la rencontre de NAFAS</h2>
        <p>
          Vous avez découvert nos produits sur un stand à PolyTech, à l’IHEC ou
          au Drift Day ? Retrouvez les images de ces rencontres et les annonces
          de nos prochains rendez-vous sur Instagram.
        </p>
        <a
          className="text-link"
          href={brand.instagram}
          target="_blank"
          rel="noreferrer"
        >
          {brand.handle} ↗
        </a>
      </div>
    </Container>
  );
}
const info = {
  livraison: [
    "Livraison et retours",
    "Les frais de livraison sont calculés avant confirmation. Pour toute demande de retour, contactez NAFAS avec la référence de votre commande.",
  ],
  mentions: [
    "Mentions légales",
    "NAFAS Car Parfumes. Les coordonnées de l’éditeur et de l’hébergeur restent à compléter avant l’ouverture commerciale.",
  ],
  confidentialite: [
    "Confidentialité",
    !useMockApi
      ? "Votre panier et vos favoris sont liés à votre session ou à votre compte. Les visuels, les informations de livraison et les instructions sont enregistrés sur le serveur pour traiter votre commande. Les visuels sans commande expirent après 30 jours."
      : "Votre panier, vos favoris et vos simulations de commande restent dans ce navigateur. Vous pouvez les supprimer en effaçant les données du site. Les fichiers de personnalisation ajoutés au panier sont enregistrés dans ce navigateur avec les commandes simulées. Effacez les données du site pour les supprimer.",
  ],
  reseaux: [
    "Réseaux sociaux",
    "Retrouvez les produits et les stands de NAFAS sur Instagram.",
  ],
};
export function Information() {
  const { slug } = useParams();
  if (!slug || !Object.hasOwn(info, slug)) return <Missing />;
  const [title, body] = info[slug as keyof typeof info];
  return (
    <Page title={title}>
      <p className="max-w-xl">{body}</p>
      {slug === "reseaux" && (
        <p>
          <a className="text-link" href={brand.instagram}>
            {brand.handle}
          </a>
        </p>
      )}

      <Link className="button mt-8" to="/contact">
        Nous contacter
      </Link>
    </Page>
  );
}
