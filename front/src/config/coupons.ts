export type CouponInput = {
  code: string;
  percent: number;
  active: boolean;
  expiresOn: string | null;
  usageLimit: number | null;
};
export type Coupon = CouponInput & { uses: number };
export const unlimited = { expiresOn: null, usageLimit: null, uses: 0 };
const tunisCalendar = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Tunis",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function couponStatus(c: Coupon, now = new Date()) {
  if (!c.active) return "Inactif";
  if (c.expiresOn && c.expiresOn < tunisCalendar.format(now)) return "Expiré";
  if (c.usageLimit !== null && c.uses >= c.usageLimit) return "Limite atteinte";
  return "Actif";
}
export const seedCoupons: Coupon[] = [
  { ...unlimited, code: "NAFAS10", percent: 10, active: true },
  { ...unlimited, code: "BIENVENUE", percent: 5, active: true },
];
export const normalizeCode = (value: string) => value.trim().toUpperCase();
export const codeFormat = /^[A-Z0-9_-]{1,40}$/;
export function discountMillimes(amount: number, percent: number) {
  return Math.round((amount * Math.round(percent * 100)) / 10000);
}
