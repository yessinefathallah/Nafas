export const brand = {
  instagram: "https://www.instagram.com/nafas_carparfumes/",
  handle: "@nafas_carparfumes",
  email: "ferchichidhiaforwork@gmail.com",
  phone: "+216 92 919 865",
  tel: "tel:+21692919865",
};
export const launches = [
  {
    slug: "personnalisation",
    name: "Arbre parfumé personnalisé",
    category: "parfums",
    image: "/nafas/rectangle.jpg",
    short: "Logo, forme et parfum au choix",
    description:
      "Un support en papier parfumé à suspendre au rétroviseur. Choisissez la forme, les couleurs et le parfum, puis ajoutez votre logo ou un message. Pour un salon, un mariage ou une campagne, vous pouvez aussi prévoir un QR code ou un code promo.",
    post: "Dg8L6q3jdQm",
  },
  {
    slug: "dashboard-premium",
    name: "Dashboard Premium",
    category: "nettoyage",
    image: "/nafas/dashboard.jpg",
    short: "Tableau de bord · Plusieurs parfums",
    description:
      "Un nettoyant parfumé pour le tableau de bord. Il s’utilise pour les poussières, les traces de doigts et les résidus gras.",
    post: "DgXX_bmDR1l",
  },
  {
    slug: "interieur-magic",
    name: "Intérieur Magic",
    category: "nettoyage",
    image: "/nafas/magic.jpg",
    short: "Cuir, plastique et tissu",
    description:
      "Pour l’entretien des sièges et des garnitures de l’habitacle.",
    post: "DgXX_bmDR1l",
  },
  {
    slug: "renovateur-premium",
    name: "Rénovateur Premium",
    category: "exterieur",
    image: "/nafas/renovateur.jpg",
    short: "Flancs des pneus · Finition brillante",
    description:
      "Un soin de finition pour raviver la teinte des flancs de pneus ternis. Réservez l’application aux flancs, à l’écart de la bande de roulement et des freins.",
    post: "DgXX_bmDR1l",
  },
] as const;
export const launchUrl = (slug: string) => "/nafas/" + slug;
