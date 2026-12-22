export const customMinimum = 30;
export function minimumUnits(customizable?: boolean) {
  return customizable ? customMinimum : 1;
}
export const defaultShipping = {
  freeEnabled: true,
  standard: 8,
  express: 15,
  freeFrom: 120,
  showProgress: true,
};
export type ShippingSettings = typeof defaultShipping;
export function shippingFee(
  settings: ShippingSettings,
  method: "standard" | "express",
  netMillimes: number,
) {
  if (method === "express") return settings.express;
  return settings.freeEnabled &&
    netMillimes >= Math.round(settings.freeFrom * 1000)
    ? 0
    : settings.standard;
}
export const deliveryLabels = {
  standard: "Livraison standard",
  express: "Livraison express",
};
export const paymentLabels = {
  cash: "Paiement à la livraison",
  online: "Paiement en ligne simulé",
};
