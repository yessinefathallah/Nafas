# NAFAS frontend

Use the [root setup guide](../README.md) for development, deployment, administrator access and tests. The default storefront uses the same-origin Express API. Set VITE_USE_MOCK_API=true only for an isolated browser demo. In that mode the simulated accounts, local artwork, orders and catalog edits stay separate from MongoDB. Never use mock mode for a public store.

## NAFAS range

All four NAFAS products share the sample catalog, bag, checkout and order history. The [brand profile](https://www.instagram.com/nafas_carparfumes/) and public posts provide the [paper freshener options](https://www.instagram.com/nafas_carparfumes/p/Dg8L6q3jdQm/), [cleaning range](https://www.instagram.com/nafas_carparfumes/p/DgXX_bmDR1l/) and [contact artwork](https://www.instagram.com/nafas_carparfumes/p/DgTD-UAHPaQ/). The storefront serves five campaign images locally from `public/nafas`. Confirm publication rights, contact details and current availability before launch.

Maintain brand copy in `src/config/brand.ts` and temporary prices, fragrances and stock in `src/data/launches.ts`. Customers order directly on the site. Instagram is a social link only. Replace fixtures with approved catalog data before launch.

### Two-sided freshener preview

At `/nafas/personnalisation`, select Recto or Verso and import a JPG, PNG or WebP up to 10 MiB and 32 megapixels per side. Both sides share a cut. Each has independent framing, zoom and whole-image settings. Drag or use arrow keys on the focused preview. The available shapes are Ronde and Rectangulaire. A custom design requires at least 30 units of the selected fragrance. The preview is illustrative and has no physical print dimensions.

## Architecture

React 19 with strict TypeScript and TSX runs on Vite. Tailwind CSS uses its official Vite plugin. React Router DOM manages client navigation, Zustand manages shared state, Lucide supplies icons and React Hook Form uses Zod schemas. CSS handles transitions and reduced motion.

| Location | Responsibility |
| --- | --- |
| `src/routes`, `src/layouts` | Data router, metadata, route imports, persistent store shell, scroll restoration and minimal checkout layout |
| `src/components` | Shared controls, dialogs, navigation, product cards, cart and layout elements |
| `src/pages` | Page composition for browsing, product details, checkout, accounts and editorial content |
| `src/data`, `src/types` | Typed fixtures and domain models |
| `src/services` | Catalog queries, pricing, form schemas, account and order services, HTTP contracts |
| `src/store`, `src/hooks` | Shopping state, temporary customer session and interaction logic |
| `src/config`, `src/utils`, `src/i18n` | Store settings, delivery rules, French TND formatting and document direction |
| `src/assets`, `public` | Styles, logo, WebP photography and crawler configuration |

Keep internal links in React Router. The home route loads eagerly. Catalog, product, account, checkout and editorial modules load on demand. Link focus and mouse hover warm route chunks. Hero imagery has priority and lower images load lazily. Preserve reserved image ratios, dialog focus restoration and the single active overlay when changing layouts.

### Design system

Follow [AGENTS.md](../AGENTS.md) and the Tailwind theme in [store.css](src/assets/store.css). Black `#080808` anchors navigation and editorial photography. Ivory `#F7F6F2` is the shopping surface. Use charcoal `#242424`, secondary `#737373` and borders `#E5E2DA` with accessible contrast. Reserve gold `#D4AF37` and muted gold `#B89646` for accents. Keep 4/8 px spacing, a 1440 px content limit and 0–6 px panel radii.

The shared Brand component uses the original mark and Arabic lettering clipped from the supplied poster. Replace `public/nafas.png` with an approved transparent master when available. Local Manrope covers interface text, Cormorant Garamond covers editorial headings and Cairo supports Arabic. Only French copy is complete. Extract strings into language resources and verify mirrored layouts before enabling English or Arabic. The language helper sets document language and direction.

