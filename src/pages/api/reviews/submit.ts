import type { APIRoute } from 'astro';
import { createSupabaseAdmin } from '../../../lib/supabaseServer';

export const prerender = false;

// レビューの投稿（お客様用・ログイン不要）。
// reviews テーブルは管理者しか書けないので、ここでレビュー用トークンを確かめてから
// サーバー側（service role）で書き込む。ブラウザから直接 insert すると RLS で弾かれる。
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const env = (locals as any)?.runtime?.env;
    const db = createSupabaseAdmin(env);
    const fd = await request.formData();
    const token = String(fd.get('token') ?? '').trim();
    const productId = String(fd.get('product_id') ?? '').trim();
    const rating = Number(fd.get('rating'));
    const body = String(fd.get('body') ?? '').trim();
    const name = String(fd.get('reviewer_name') ?? '').trim();

    if (!token || !productId) return json({ error: 'レビュー用のリンクが正しくありません' }, 400);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return json({ error: '評価を選択してください' }, 400);
    if (!body || body.length > 500) return json({ error: 'コメントは1〜500文字で入力してください' }, 400);
    if (!name || name.length > 30) return json({ error: 'ニックネームは1〜30文字で入力してください' }, 400);

    const { data: t } = await db.from('review_tokens').select('*').eq('token', token).maybeSingle();
    if (!t) return json({ error: 'トークンが無効です' }, 400);
    if (t.used) return json({ error: 'このトークンは使用済みです' }, 400);
    if (t.expires_at && new Date(t.expires_at) < new Date()) return json({ error: 'トークンの有効期限が切れています' }, 400);
    if (t.product_id && t.product_id !== productId) return json({ error: 'レビュー用のリンクが正しくありません' }, 400);

    // 先に「使用済み」にする（同時に2回押されても1件だけ通す）
    const { data: claimed, error: claimErr } = await db.from('review_tokens')
      .update({ used: true }).eq('token', token).eq('used', false).select('id');
    if (claimErr || !claimed?.length) return json({ error: 'このトークンは使用済みです' }, 400);

    let avatarUrl: string | null = null;
    const avatar = fd.get('reviewer_avatar');
    if (avatar instanceof File && avatar.size > 0 && avatar.size <= 5 * 1024 * 1024 && avatar.type.startsWith('image/')) {
      const ext = (avatar.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg';
      const path = `reviews/${productId}/${token}.${ext}`;
      const { error: upErr } = await db.storage.from('product-images')
        .upload(path, await avatar.arrayBuffer(), { upsert: true, contentType: avatar.type });
      if (!upErr) avatarUrl = db.storage.from('product-images').getPublicUrl(path).data.publicUrl;
    }

    const { error } = await db.from('reviews').insert({
      product_id: productId, rating, reviewer_name: name, body, reviewer_avatar_url: avatarUrl,
    });
    if (error) {
      // 書けなかったときは、もう一度投稿できるようにトークンを戻す
      await db.from('review_tokens').update({ used: false }).eq('token', token);
      return json({ error: '投稿に失敗しました。時間をおいてお試しください。' }, 500);
    }
    return json({ ok: true });
  } catch (e) {
    return json({ error: '投稿に失敗しました。時間をおいてお試しください。' }, 500);
  }
};
