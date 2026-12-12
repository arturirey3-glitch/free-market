// カート（まとめ買い）のサーバー側の共通処理。
// 価格・在庫・商品名はブラウザから受け取らず、必ず DB の値を使う。
import { createSupabaseServer } from './supabaseServer';
import { TRIAL_OPEN } from './trial';

export const CART_MAX_LINES = 20;
export const CART_MAX_QTY = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CartProduct {
  id: string;
  shortId: string;
  title: string;
  price: number;
  thumbnailUrl: string | null;
  stock: number | null;
  maxQty: number;      // いま買える上限（在庫切れは 0）
  sellerName: string;
  available: boolean;  // カートで買える商品か
  reason: string;      // 買えない理由（available=false のとき）
}

export function cleanIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    const id = String(v ?? '').trim().toLowerCase();
    if (UUID.test(id) && !out.includes(id)) out.push(id);
    if (out.length >= CART_MAX_LINES) break;
  }
  return out;
}

export async function loadCartProducts(env: any, ids: string[]): Promise<CartProduct[]> {
  if (ids.length === 0) return [];
  const { data } = await createSupabaseServer(env)
    .from('products')
    .select('id,title,price,product_type,is_subscription,stock,thumbnail_url,trial_enabled,status,profiles:owner_id(display_name)')
    .in('id', ids);
  const rows = data ?? [];
  // 入れた順に返す。見つからない商品（削除済みなど）は「買えない」として返す
  return ids.map((id) => {
    const p: any = rows.find((r: any) => String(r.id).toLowerCase() === id);
    const base = { id, shortId: id.slice(0, 8), title: '', price: 0, thumbnailUrl: null, stock: null, maxQty: 0, sellerName: '', available: false };
    if (!p || p.status !== 'published' || !(p.price > 0)) return { ...base, title: p?.title ?? 'この商品', reason: '現在は販売していません' };
    const stock: number | null = p.stock == null ? null : Number(p.stock);
    const common = {
      ...base,
      title: String(p.title),
      price: Number(p.price),
      thumbnailUrl: p.thumbnail_url ?? null,
      stock,
      sellerName: (Array.isArray(p.profiles) ? p.profiles[0]?.display_name : p.profiles?.display_name) ?? '',
    };
    if (p.is_subscription === true || p.product_type === 'digital') return { ...common, reason: 'まとめ買いの対象外です。商品ページからご購入ください' };
    if (TRIAL_OPEN && p.trial_enabled) return { ...common, reason: '無料お試しの商品はまとめ買いの対象外です' };
    if (stock === 0) return { ...common, reason: '売り切れました' };
    return { ...common, maxQty: stock != null ? Math.min(stock, CART_MAX_QTY) : CART_MAX_QTY, available: true, reason: '' };
  });
}
