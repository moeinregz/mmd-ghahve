import CartView from "./CartView";
export const metadata = { title: "سبد خرید" };
export default async function CartPage() {
  return (
    <div className="container">
      <h1 className="page-title">سبد خرید</h1>
      <CartView />
    </div>
  );
}
