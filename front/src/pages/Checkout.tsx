import { usePercentage, verifyCoupon } from "../services/coupons";
import { useRates, loadShipping } from "../services/shipping";
import { useMockApi } from "../services/api";
import { flushShopping } from "../services/sync";
import { loadInventory } from "../services/inventory";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Banknote, CreditCard, ArrowRight } from "lucide-react";
import { Container, Button, EmptyState, Select } from "../components/ui";
import { Fields } from "../components/ui/Fields";
import { Breakdown, Lines, Promo } from "../components/cart/Summary";
import {
  checkoutSchema,
  contactFields,
  addressFields,
} from "../services/forms";
import { checkoutItems, pricing, receipt } from "../services/cart";
import { ordersService } from "../services/orders";
import { useStore } from "../store";
import { useSession } from "../store/session";
import type { CheckoutValues, CartItem } from "../types";
import { deliveryLabels, paymentLabels } from "../config/commerce";
import { money } from "../utils";
export function Checkout() {
  const [params] = useSearchParams();
  // Keep the submitted summary visible while the confirmation route loads.
  const [basket] = useState(() => useStore.getState().items);
  const items = checkoutItems(params, basket);
  if (!items.length)
    return (
      <EmptyState
        primary
        title={
          params.has("achat")
            ? "Cette sélection est indisponible"
            : "Votre panier est vide"
        }
      />
    );
  return <CheckoutForm items={items} direct={params.has("achat")} />;
}
function CheckoutForm({
  items,
  direct,
}: {
  items: CartItem[];
  direct: boolean;
}) {
  const navigate = useNavigate();
  const user = useSession((s) => s.user);
  const [coupon, setCoupon] = useState(() => useStore.getState().coupon);
  const [instant, setInstant] = useState("");
  const code = direct ? instant : coupon;
  const [requestId] = useState(() => crypto.randomUUID());
  const pending = useRef(false);
  const [error, setError] = useState("");
  const form = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    mode: "onTouched",
    defaultValues: {
      email: user?.email ?? "",
      firstName: user?.firstName ?? "",
      lastName: user?.lastName ?? "",
      phone: user?.phone ?? "",
      ...user?.addresses[0],
      instructions: "",
      delivery: "standard",
      payment: "cash",
      ...useSession.getState().draft,
    },
  });
  const {
    watch,
    handleSubmit,
    register,
    control,
    formState: { isSubmitting },
  } = form;
  useEffect(() => {
    const sub = watch((values) => useSession.getState().save({ ...values }));
    return () => sub.unsubscribe();
  }, [watch]);
  const delivery = useWatch({ control, name: "delivery" });
  const payment = useWatch({ control, name: "payment" });
  const rates = useRates();
  const percent = usePercentage(code);
  const totals = pricing(items, code, delivery, rates, percent);
  async function submit(data: CheckoutValues) {
    if (pending.current) return;
    pending.current = true;
    setError("");
    try {
      await flushShopping().catch(() => {});
      const order = await ordersService.create({
        items,
        code,
        checkout: data,
        requestId,
        expectedTotal: totals.total,
        owner: user?.id,
        direct,
      });
      useStore.getState().complete(order, direct);
      useSession.getState().save();
      await navigate("/order-confirmation/" + order.id, { replace: true });
      if (!useMockApi) void loadInventory().catch(() => {});
    } catch (e) {
      void loadShipping().catch(() => {});
      if (code) void verifyCoupon(code).catch(() => {});
      setError(
        e instanceof Error
          ? e.message
          : "Impossible de créer la commande. Réessayez.",
      );
      pending.current = false;
    }
  }
  return (
    <Container className="checkout">
      <h1>Finaliser ma commande</h1>
      <div className="checkout-grid">
        <FormProvider {...form}>
          <form
            className="customer"
            noValidate
            onSubmit={handleSubmit(submit)}
            autoComplete="on"
          >
            <section>
              <div className="form-heading">
                <h2>Coordonnées</h2>
                {!user && (
                  <Link
                    to="/login"
                    state={{
                      returnTo:
                        window.location.pathname + window.location.search,
                    }}
                  >
                    Se connecter
                  </Link>
                )}
              </div>
              {!user && <p>Vous pouvez commander sans créer de compte.</p>}
              <Fields names={contactFields} />
            </section>
            <section>
              <h2>Adresse de livraison</h2>
              {!!user?.addresses.length && (
                <Select
                  aria-label="Adresse enregistrée"
                  defaultValue=""
                  onChange={(e) => {
                    const selected = user.addresses[Number(e.target.value)];
                    for (const key of addressFields)
                      form.setValue(key, selected[key], {
                        shouldValidate: true,
                      });
                  }}
                >
                  <option disabled value="">
                    Mes adresses
                  </option>
                  {user.addresses.map((a, i) => (
                    <option key={i} value={i}>
                      {a.street}, {a.city}
                    </option>
                  ))}
                </Select>
              )}
              <Fields names={[...addressFields, "instructions"]} />
            </section>
            <fieldset>
              <legend>Mode de livraison</legend>
              {(["standard", "express"] as const).map((key) => {
                const cost = pricing(items, code, key, rates).shipping;
                return (
                  <label className="method" key={key}>
                    <input type="radio" value={key} {...register("delivery")} />
                    {deliveryLabels[key]}
                    <strong>{cost ? money(cost) : "Offerte"}</strong>
                  </label>
                );
              })}
            </fieldset>
            <fieldset>
              <legend>Paiement</legend>
              {(["cash", "online"] as const).map((key) => (
                <label className="method" key={key}>
                  <input type="radio" value={key} {...register("payment")} />
                  {key === "cash" ? <Banknote /> : <CreditCard />}
                  {paymentLabels[key]}
                </label>
              ))}
              {(useMockApi || payment === "online") && (
                <p>Simulation uniquement. Aucun paiement réel.</p>
              )}
            </fieldset>
            {error && (
              <p role="alert" className="issue">
                {error}
              </p>
            )}
            <Button
              className="w-full"
              disabled={isSubmitting || pending.current}
            >
              {isSubmitting
                ? "Confirmation en cours…"
                : useMockApi || payment === "online"
                  ? "Confirmer la commande simulée"
                  : "Confirmer la commande"}{" "}
              <ArrowRight size={18} />
            </Button>
          </form>
        </FormProvider>
        <aside className="checkout-summary">
          <h2>Votre commande</h2>
          <Lines lines={receipt(items)} />
          <Promo
            code={code}
            onChange={
              direct
                ? setInstant
                : (value) => {
                    if (useStore.getState().apply(value)) setCoupon(value);
                  }
            }
          />
          <Breakdown totals={totals} />
        </aside>
      </div>
    </Container>
  );
}
