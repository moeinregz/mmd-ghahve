import { currentCustomer } from "@/lib/auth";
import { getSettings, pointsEnabled } from "@/lib/settings";
import { methods } from "@/lib/settings";
import CheckoutForm from "./CheckoutForm";

export const metadata = { title: "تکمیل خرید" };

export default async function CheckoutPage() {
  const me = await currentCustomer();
  const gws = methods(await getSettings());
  return (
    <div className="container">
      <h1 className="page-title">تکمیل خرید</h1>
      <CheckoutForm
        gateways={gws}
        points={pointsEnabled(await getSettings())}
        me={
          me
            ? {
                name: me.name,
                phone: me.phone,
                address: me.address,
                city: me.city,
                postal_code: me.postal_code,
                points: me.points,
              }
            : null
        }
      />
    </div>
  );
}
