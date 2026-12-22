import { settings } from "../config/store";
const formatter = new Intl.NumberFormat(settings.locale, {
  style: "currency",
  currency: settings.currency,
  currencyDisplay: "code",
});
export const money = (price: number) => formatter.format(price);
