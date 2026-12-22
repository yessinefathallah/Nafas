import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { catalog } from "../services";
import { settings } from "../config/store";
const pages: Record<string, [string, string]> = {
  "/": [
    "Parfums et entretien automobile",
    "NAFAS, marque tunisienne de parfums automobiles et de produits d’entretien. Découvrez les arbres parfumés personnalisables et composez votre panier.",
  ],
  "/shop": [
    "Boutique",
    "Parcourez nos six collections de soins, parfums et accessoires automobiles.",
  ],
  "/about": [
    "À propos",
    "Découvrez la place du parfum et des gestes d’entretien dans la sélection NAFAS.",
  ],
  "/contact": [
    "Contact",
    "Une question sur un parfum, un produit ou une commande ? Contactez NAFAS.",
  ],
  "/cart": [
    "Panier",
    "Vérifiez vos articles, votre remise et la livraison estimée.",
  ],
  "/wishlist": [
    "Mes favoris",
    "Retrouvez vos produits sélectionnés et choisissez leurs variantes.",
  ],
  "/checkout": [
    "Finaliser ma commande",
    "Vérifiez la livraison et le récapitulatif de votre commande.",
  ],
  "/search": [
    "Recherche",
    "Recherchez un produit par nom, usage ou collection.",
  ],
  "/login": ["Connexion", "Accédez à votre compte NAFAS."],
  "/register": [
    "Créer un compte",
    "Créez un profil pour suivre vos commandes.",
  ],
  "/forgot-password": [
    "Mot de passe oublié",
    "Modifiez le mot de passe de votre compte.",
  ],
  "/account": ["Mon compte", "Consultez votre profil et vos commandes."],
  "/account/orders": ["Mes commandes", "Retrouvez le détail de vos commandes."],
  "/account/profile": [
    "Mon profil",
    "Modifiez les coordonnées de votre profil.",
  ],
  "/account/addresses": ["Mes adresses", "Gérez vos adresses de livraison."],
  "/infos/livraison": [
    "Livraison et retours",
    "Consultez les conditions de livraison et de retour.",
  ],
  "/infos/confidentialite": [
    "Confidentialité",
    "Comprendre les données conservées par la boutique.",
  ],
  "/infos/mentions": [
    "Mentions légales",
    "Informations sur la boutique NAFAS.",
  ],
  "/infos/reseaux": [
    "Réseaux sociaux",
    "Retrouvez les informations sur les comptes officiels de NAFAS.",
  ],
};
export function Metadata() {
  const { pathname, search } = useLocation();
  useLayoutEffect(() => {
    const path = pathname.replace(/\/+$/, "") || "/";
    const [, section, slug, extra] = path.split("/");
    const p =
      (section === "product" || section === "nafas") && !extra
        ? catalog.product(slug)
        : undefined;
    const c =
      section === "collections" && !extra ? catalog.category(slug) : undefined;
    const v =
      p?.variants.find(
        (item) => item.id === new URLSearchParams(search).get("variante"),
      ) ?? p?.variants[0];
    const [title, description] =
      section === "admin"
        ? ["Administration", "Gestion des commandes et des produits NAFAS."]
        : p
          ? [p.name, p.description]
          : c
            ? [c.name, c.description]
            : (pages[path] ??
              (/^\/order-confirmation\/[^/]+$/.test(path)
                ? [
                    "Confirmation de commande",
                    "Récapitulatif de votre commande NAFAS.",
                  ]
                : /^\/account\/orders\/[^/]+$/.test(path)
                  ? [
                      "Détail de commande",
                      "Consultez le détail de cette commande.",
                    ]
                  : [
                      "Page introuvable",
                      "Retrouvez la boutique et les collections NAFAS.",
                    ]));
    const url = new URL(path, location.origin).href;
    const image = new URL(
      v?.image ?? c?.image ?? "/nafas/rond.jpg",
      location.origin,
    ).href;
    document.title = title + " | NAFAS";
    const values: Record<string, string> = {
      description: description,
      "og:title": document.title,
      "og:description": description,
      "og:image": image,
      "og:url": url,
      "og:type": p ? "product" : "website",
    };
    for (const [key, value] of Object.entries(values))
      document.head
        .querySelector<HTMLMetaElement>(
          'meta[name="' + key + '"],meta[property="' + key + '"]',
        )
        ?.setAttribute("content", value);
    if (!p || !v) return;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name + " · " + v.name,
      description,
      sku: v.sku,
      image: [image],
      offers: {
        "@type": "Offer",
        priceCurrency: settings.currency,
        price: v.price.toFixed(3),
        availability:
          "https://schema.org/" + (v.available ? "InStock" : "OutOfStock"),
        url: url + "?variante=" + encodeURIComponent(v.id),
      },
    });
    document.head.append(script);
    return () => script.remove();
  }, [pathname, search]);
  return null;
}
