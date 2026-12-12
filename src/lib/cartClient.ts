// カート（まとめ買い）のブラウザ側。中身はこの端末の localStorage に持つ（ログイン不要）。
// 入れるのは「商品ID」と「数量」だけ。価格や商品名は毎回サーバーに聞く。
const KEY = 'felikko_cart';
export const CART_EVENT = 'felikko-cart';
export const CART_MAX_LINES = 20;
export const CART_MAX_QTY = 10;

export interface CartEntry { id: string; qty: number }

export function readCart(): CartEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .map((e: any) => ({ id: String(e?.id ?? ''), qty: Math.floor(Number(e?.qty)) }))
      .filter((e) => /^[0-9a-f-]{36}$/i.test(e.id) && e.qty >= 1)
      .map((e) => ({ id: e.id, qty: Math.min(e.qty, CART_MAX_QTY) }))
      .slice(0, CART_MAX_LINES);
  } catch {
    return [];
  }
}

export function writeCart(cart: CartEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(cart.slice(0, CART_MAX_LINES)));
  } catch {}
  window.dispatchEvent(new CustomEvent(CART_EVENT));
}

export function cartCount(): number {
  return readCart().reduce((n, e) => n + e.qty, 0);
}

export function inCart(id: string): boolean {
  return readCart().some((e) => e.id === id);
}

// 追加できたら true。すでに入っている場合は数量を変えずに true を返す
export function addToCart(id: string): boolean {
  const cart = readCart();
  if (cart.some((e) => e.id === id)) return true;
  if (cart.length >= CART_MAX_LINES) return false;
  cart.push({ id, qty: 1 });
  writeCart(cart);
  return true;
}

export function setQty(id: string, qty: number) {
  const cart = readCart().map((e) => (e.id === id ? { ...e, qty: Math.max(1, Math.min(Math.floor(qty), CART_MAX_QTY)) } : e));
  writeCart(cart);
}

export function removeFromCart(id: string) {
  writeCart(readCart().filter((e) => e.id !== id));
}

export function clearCart() {
  writeCart([]);
}
