import { z } from "zod";
export const regions = [
  "Ariana",
  "Béja",
  "Ben Arous",
  "Bizerte",
  "Gabès",
  "Gafsa",
  "Jendouba",
  "Kairouan",
  "Kasserine",
  "Kébili",
  "Le Kef",
  "Mahdia",
  "La Manouba",
  "Médenine",
  "Monastir",
  "Nabeul",
  "Sfax",
  "Sidi Bouzid",
  "Siliana",
  "Sousse",
  "Tataouine",
  "Tozeur",
  "Tunis",
  "Zaghouan",
];
const text = (message: string) => z.string().trim().min(1, message);
export const addressSchema = z.object({
  governorate: z
    .string()
    .refine((v) => regions.includes(v), "Choisissez un gouvernorat."),
  city: text("Indiquez votre ville."),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Saisissez les quatre chiffres du code postal."),
  street: z.string().trim().min(5, "Précisez le numéro et la rue."),
});
export const profileSchema = z.object({
  email: z.string().trim().email("Saisissez une adresse e-mail valide."),
  firstName: text("Indiquez votre prénom."),
  lastName: text("Indiquez votre nom."),
  phone: z
    .string()
    .trim()
    .refine(
      (v) => /^(?:\+216|00216)?\d{8}$/.test(v.replace(/[\s.-]/g, "")),
      "Saisissez un numéro tunisien à huit chiffres.",
    ),
});
export const checkoutSchema = z.object({
  ...profileSchema.shape,
  ...addressSchema.shape,
  instructions: z
    .string()
    .trim()
    .max(300, "Limitez vos instructions à 300 caractères."),
  delivery: z.enum(["standard", "express"]),
  payment: z.enum(["cash", "online"]),
});
export const loginSchema = z.object({
  email: profileSchema.shape.email,
  password: z.string().min(8, "Utilisez au moins huit caractères."),
});
export const registrationSchema = profileSchema.extend({
  password: loginSchema.shape.password,
});
export const labels = {
  email: ["E-mail", "email", "email"],
  firstName: ["Prénom", "given-name", "text"],
  lastName: ["Nom", "family-name", "text"],
  phone: ["Téléphone", "tel", "tel"],
  governorate: ["Gouvernorat", "address-level1", "text"],
  city: ["Ville", "address-level2", "text"],
  postalCode: ["Code postal", "postal-code", "text"],
  street: ["Adresse complète", "street-address", "text"],
  instructions: ["Instructions de livraison (facultatif)", "off", "text"],
  password: ["Mot de passe", "current-password", "password"],
} as const;
export const contactFields = [
  "email",
  "firstName",
  "lastName",
  "phone",
] as const;
export const addressFields = [
  "governorate",
  "city",
  "postalCode",
  "street",
] as const;
