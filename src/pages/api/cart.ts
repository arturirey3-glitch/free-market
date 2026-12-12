import type { APIRoute } from 'astro';
import { cleanIds, loadCartProducts } from '../../lib/cartServer';

export const prerender = false;

// カートに入っている商品の、いまの商品名・価格・在庫を返す
export const POST: APIRoute = async ({ request, locals }) => {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  try {
    const env = (locals as any).runtime?.env || {};
    const body: any = await request.json().catch(() => ({}));
    const items = await loadCartProducts(env, cleanIds(body?.ids));
    return new Response(JSON.stringify({ items }), { status: 200, headers });
  } catch {
    return new Response(JSON.stringify({ error: 'カートの読み込みに失敗しました' }), { status: 500, headers });
  }
};
