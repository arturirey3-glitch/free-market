import type { APIRoute } from 'astro';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  const runtime = (locals as any).runtime;
  const env = runtime?.env || {};

  const stripeSecretKey = env.STRIPE_SECRET_KEY || import.meta.env.STRIPE_SECRET_KEY;
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET || import.meta.env.STRIPE_WEBHOOK_SECRET;
  const resendApiKey = env.RESEND_API_KEY || import.meta.env.RESEND_API_KEY;
  const fromEmail = env.FROM_EMAIL || import.meta.env.FROM_EMAIL || 'noreply@felikko.com';
  const discordWebhookUrl = env.DISCORD_WEBHOOK_URL || import.meta.env.DISCORD_WEBHOOK_URL;

  if (!stripeSecretKey) {
    return new Response('STRIPE_SECRET_KEY missing', { status: 500 });
  }

  const body = await request.text();
  const sig = request.headers.get('stripe-signature') ?? '';

  const Stripe = (await import('stripe')).default;
  const stripe = new Stripe(stripeSecretKey);

  let event: any;
  try {
    if (webhookSecret) {
      // Cloudflare Workers では同期版 constructEvent が使えないため Async 版を使用
      event = await stripe.webhooks.constructEventAsync(body, sig, webhookSecret);
    } else {
      event = JSON.parse(body);
    }
  } catch (err) {
    return new Response(`Webhook Error: ${err}`, { status: 400 });
  }

  // ─── メール送信ヘルパー ───────────────────────────────────────
  const sendEmail = async (to: string, subject: string, html: string) => {
    if (!resendApiKey) return;
    const { Resend } = await import('resend');
    await new Resend(resendApiKey).emails.send({ from: fromEmail, to, subject, html });
  };

  // ─── Discord 通知ヘルパー (運営向け・失敗してもメール処理は続行) ───
  const notifyDiscord = async (title: string, color: number, fields: any[]) => {
    if (!discordWebhookUrl) return;
    try {
      await fetch(discordWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'felikko 購入通知',
          embeds: [{
            title,
            color,
            fields,
            footer: { text: 'felikko ショップ' },
            timestamp: new Date().toISOString(),
          }],
        }),
      });
    } catch (e) {
      console.log('[webhook] discord notify failed:', e);
    }
  };

  const emailLayout = (body: string) => `
<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/></head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Hiragino Sans','Helvetica Neue',sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:32px 16px;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.08);">
<tr><td style="background:#2e7d32;padding:28px 32px;text-align:center;">
  <p style="margin:0;font-size:22px;font-weight:700;color:#fff;letter-spacing:0.05em;">felikko</p>
</td></tr>
<tr><td style="padding:32px;">${body}
<p style="margin:24px 0 0;font-size:12px;color:#999;line-height:1.8;">
  ※ このメールアドレスは送信専用です。返信はお受けできません。<br>
  ※ ご不明な点はLINEよりお問い合わせください。
</p>
</td></tr>
<tr><td style="background:#f5f5f5;padding:20px 32px;text-align:center;border-top:1px solid #eee;">
  <p style="margin:0;font-size:11px;color:#aaa;">© ${new Date().getFullYear()} felikko　|　<a href="https://www.felikko.com" style="color:#aaa;text-decoration:none;">felikko.com</a></p>
</td></tr>
</table></td></tr></table></body></html>`;

  // ─── カート（まとめ買い）の明細 ───────────────────────────────
  // metadata.cart が付いた注文だけ、Stripe から商品ごとの明細を取る。
  // 取れなかった場合は空で返し、メールと通知は「◯◯ ほか2商品」の表示のまま送る。
  type CartLine = { name: string; quantity: number; amount: number };
  const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
  const cartLines = async (session: any): Promise<CartLine[]> => {
    if (session?.metadata?.cart !== 'true') return [];
    try {
      const li = await stripe.checkout.sessions.listLineItems(session.id, { limit: 50 });
      return li.data.map((l: any) => ({ name: l.description ?? '商品', quantity: l.quantity ?? 1, amount: l.amount_total ?? 0 }));
    } catch (e) {
      console.error('[webhook] cart line items failed', session?.id, e);
      return [];
    }
  };
  const cartHtml = (lines: CartLine[]) => lines.length === 0 ? '' : `
  <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;">
    ${lines.map((l) => `<tr><td style="font-size:13px;color:#1a1a1a;padding:6px 0;border-top:1px solid #eee;">${esc(l.name)}<span style="color:#888;">　× ${l.quantity}</span></td><td style="font-size:13px;color:#1a1a1a;padding:6px 0;border-top:1px solid #eee;text-align:right;white-space:nowrap;">¥${l.amount.toLocaleString('ja-JP')}</td></tr>`).join('')}
  </table>`;
  const cartDiscord = (lines: CartLine[]) => lines.length === 0 ? [] : [{
    name: `🛒 まとめ買い（${lines.reduce((n, l) => n + l.quantity, 0)}点）`,
    value: lines.map((l) => `・${l.name} × ${l.quantity}（¥${l.amount.toLocaleString('ja-JP')}）`).join('\n').slice(0, 1000),
    inline: false,
  }];

  const orderBox = (productTitle: string, sellerName: string, orderDate: string, orderId: string, receiptUrl: string, amountFormatted: string, itemsHtml = '') => `
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f9f9f9;border-radius:12px;margin-bottom:24px;">
<tr><td style="padding:20px;">
  <p style="margin:0 0 4px;font-size:11px;font-weight:600;color:#888;letter-spacing:0.1em;">■ 注文明細</p>
  ${itemsHtml ? itemsHtml : `<p style="margin:0 0 12px;font-size:15px;font-weight:700;color:#1a1a1a;">${productTitle}</p>`}
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td style="font-size:13px;color:#555;padding:4px 0;">出品者</td><td style="font-size:13px;color:#1a1a1a;font-weight:600;text-align:right;">${sellerName}</td></tr>
    <tr><td style="font-size:13px;color:#555;padding:4px 0;border-top:1px solid #eee;">注文日</td><td style="font-size:13px;color:#1a1a1a;text-align:right;border-top:1px solid #eee;">${orderDate}</td></tr>
    <tr><td style="font-size:13px;color:#555;padding:4px 0;border-top:1px solid #eee;">注文番号</td><td style="font-size:11px;text-align:right;border-top:1px solid #eee;"><a href="${receiptUrl}" style="color:#2e7d32;text-decoration:underline;">${orderId}</a></td></tr>
    <tr><td style="font-size:13px;color:#555;padding:4px 0;border-top:1px solid #eee;">お支払い金額</td><td style="font-size:16px;color:#2e7d32;font-weight:700;text-align:right;border-top:1px solid #eee;">${amountFormatted}</td></tr>
  </table>
</td></tr></table>`;

  const lineBlock = `
<table width="100%" cellpadding="0" cellspacing="0" style="background:#e8f5e9;border-radius:12px;margin-bottom:24px;">
<tr><td style="padding:20px;">
  <p style="margin:0 0 14px;font-size:13px;color:#444;">配送状況はLINEでご確認いただけます。<br>お気軽にお問い合わせください。</p>
  <a href="https://lin.ee/t47Nzid" style="display:inline-block;background:#06c755;color:#fff;font-size:13px;font-weight:700;text-decoration:none;padding:12px 28px;border-radius:100px;">LINEで問い合わせる</a>
</td></tr></table>`;

  // ─── checkout.session.completed ───────────────────────────────
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as any;
    const buyerEmail = session.customer_details?.email;
    const buyerName = session.customer_details?.name ?? 'お客様';
    const meta = session.metadata ?? {};
    const productTitle = meta.product_title ?? '商品';
    const sellerName = meta.seller_name ?? '出品者';
    const productUrl = meta.product_url ?? 'https://felikko.com';
    const amount = session.amount_total ?? 0;
    const orderId = session.payment_intent ?? session.id ?? '';
    const siteUrl2 = env.SITE_URL || import.meta.env.SITE_URL || 'https://www.felikko.com';
    const receiptUrl = `${siteUrl2}/receipts/${orderId}`;
    const orderDate = new Date((session.created ?? Date.now() / 1000) * 1000).toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric' });
    const amountFormatted = `¥${amount.toLocaleString('ja-JP')}`;
    const lines = await cartLines(session);
    const itemsHtml = cartHtml(lines);

    console.log('[webhook] checkout.session.completed payment_status:', session.payment_status, 'email:', buyerEmail);

    // ── 無料お試し: 台帳に記録して cron のキャプチャー対象にする ──
    // payment_status は与信確保のみだと 'unpaid' のままなので、判定は metadata.trial で行う。
    const isTrial = meta.trial === 'true';
    if (isTrial) {
      try {
        const { createSupabaseAdmin } = await import('../../lib/supabaseServer');
        const { computeCaptureDueAt, clampTrialDays, clampDeliveryDays } = await import('../../lib/trial');
        const purchasedAt = new Date((session.created ?? Date.now() / 1000) * 1000);
        const trialDays = clampTrialDays(meta.trial_days);
        const deliveryDays = clampDeliveryDays(meta.delivery_days);
        // metadata の予定日を正とし、壊れていたら購入日から再計算する
        const parsed = meta.capture_due_at ? new Date(meta.capture_due_at) : null;
        const dueAt = parsed && !Number.isNaN(parsed.getTime())
          ? parsed
          : computeCaptureDueAt(purchasedAt, deliveryDays, trialDays);

        await createSupabaseAdmin(env).from('trial_orders').upsert({
          product_id: meta.product_id || null,
          product_title: productTitle,
          checkout_session_id: session.id,
          payment_intent_id: session.payment_intent ?? null,
          customer_email: buyerEmail ?? null,
          customer_name: buyerName,
          amount,
          quantity: 1,
          purchased_at: purchasedAt.toISOString(),
          delivery_days: deliveryDays,
          trial_days: trialDays,
          capture_due_at: dueAt.toISOString(),
          status: 'trialing',
        }, { onConflict: 'checkout_session_id' });
      } catch (e) {
        // 記録に失敗しても Stripe 側の与信は生きている。webhook は 200 を返し、
        // 取りこぼしは Stripe の未キャプチャー一覧から復旧できるようログに残す。
        console.error('[webhook] trial_orders upsert failed', session.id, e);
      }
    }

    await notifyDiscord(
      isTrial
        ? `🎁 無料お試しが開始されました：${productTitle}`
        : session.payment_status === 'paid'
          ? `💰 商品が購入されました：${productTitle}`
          : `🏪 コンビニ支払い番号を発行：${productTitle}`,
      isTrial ? 0x7c3aed : session.payment_status === 'paid' ? 0x2e7d32 : 0xf59e0b,
      [
        { name: '👤 購入者', value: `${buyerName}（${buyerEmail ?? 'メール不明'}）`, inline: false },
        { name: '💴 金額', value: amountFormatted, inline: true },
        { name: '🏷 出品者', value: sellerName, inline: true },
        { name: '🧾 注文ID', value: String(orderId || '-'), inline: false },
        ...cartDiscord(lines),
        ...(meta.ship_to ? [{ name: '📦 お届け先', value: String(meta.ship_to).replace(/　/g, '\n'), inline: false }] : []),
      ]
    );

    if (buyerEmail) {
      if (isTrial) {
        // ── 無料お試し開始 → 課金予定日を明記した案内メール ──
        // 与信確保のみなので payment_status は 'unpaid'。コンビニ扱いにしないこと。
        const { computeCaptureDueAt, clampTrialDays, clampDeliveryDays, formatJaDate } = await import('../../lib/trial');
        const trialDays = clampTrialDays(meta.trial_days);
        const parsedDue = meta.capture_due_at ? new Date(meta.capture_due_at) : null;
        const dueAt = parsedDue && !Number.isNaN(parsedDue.getTime())
          ? parsedDue
          : computeCaptureDueAt(new Date((session.created ?? Date.now() / 1000) * 1000), clampDeliveryDays(meta.delivery_days), trialDays);

        await sendEmail(buyerEmail, `【felikko】${trialDays}日間の無料お試しを開始しました`, emailLayout(`
<p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#1a1a1a;">${trialDays}日間、無料でお試しいただけます</p>
<p style="margin:0 0 24px;font-size:14px;color:#555;">${buyerName} 様、ご注文ありがとうございます。<br><strong>現時点ではまだ請求は発生していません。</strong></p>
${orderBox(productTitle, sellerName, orderDate, orderId, receiptUrl, amountFormatted, itemsHtml)}
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f3ff;border:2px solid #7c3aed;border-radius:12px;margin-bottom:24px;">
<tr><td style="padding:20px;">
  <p style="margin:0 0 10px;font-size:13px;font-weight:700;color:#5b21b6;">お支払いについて</p>
  <p style="margin:0;font-size:13px;color:#555;line-height:1.8;">
    ・ご購入時にカードの利用枠を確保していますが、<strong>まだ引き落とされていません</strong>。<br>
    ・商品到着後${trialDays}日間はご自由にお試しください。<br>
    ・<strong>${formatJaDate(dueAt)}頃に ${amountFormatted} を自動で決済します。</strong><br>
    ・それまでにご返品いただければ請求は発生しません（確保した利用枠を解放します）。<br>
    ・ご返品は support@felikko.com またはLINEへご連絡ください。
  </p>
</td></tr></table>
<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;"><tr><td align="center">
  <a href="${productUrl}" style="display:inline-block;background:#7c3aed;color:#fff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 36px;border-radius:100px;">商品ページを確認する</a>
</td></tr></table>
${lineBlock}`));
      } else if (session.payment_status === 'paid') {
        // ── カード決済完了 → 購入完了メール ──
        await sendEmail(buyerEmail, '【felikko】ご購入ありがとうございます', emailLayout(`
<p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#1a1a1a;">ご購入ありがとうございます！</p>
<p style="margin:0 0 24px;font-size:14px;color:#555;">${buyerName} 様、felikkoをご利用いただきありがとうございます。<br>以下の商品のご購入が完了しました。</p>
${orderBox(productTitle, sellerName, orderDate, orderId, receiptUrl, amountFormatted, itemsHtml)}
<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;"><tr><td align="center">
  <a href="${productUrl}" style="display:inline-block;background:#2e7d32;color:#fff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 36px;border-radius:100px;">商品ページを確認する</a>
</td></tr></table>
${lineBlock}`));
      } else {
        // ── コンビニ支払い番号発行 → 支払い案内メール ──
        const konbini = session.payment_method_options?.konbini ?? {};
        const expiresAt = session.expires_at
          ? new Date(session.expires_at * 1000).toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })
          : '3日以内';

        await sendEmail(buyerEmail, '【felikko】コンビニ支払い番号のご案内', emailLayout(`
<p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#1a1a1a;">コンビニ支払い番号が発行されました</p>
<p style="margin:0 0 24px;font-size:14px;color:#555;">${buyerName} 様、ご注文ありがとうございます。<br>以下の情報をお持ちのコンビニにてお支払いください。</p>
${orderBox(productTitle, sellerName, orderDate, orderId, receiptUrl, amountFormatted, itemsHtml)}
<table width="100%" cellpadding="0" cellspacing="0" style="background:#fff9e6;border:2px solid #f59e0b;border-radius:12px;margin-bottom:24px;">
<tr><td style="padding:20px;">
  <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#92400e;">⚠️ お支払い期限: ${expiresAt}</p>
  <p style="margin:0;font-size:13px;color:#555;line-height:1.7;">
    ・セブン-イレブン・ファミリーマート・ローソンなどの主要コンビニでお支払いいただけます。<br>
    ・支払い番号はStripeの確認メールに記載されています。<br>
    ・期限を過ぎると注文はキャンセルになります。
  </p>
</td></tr></table>
${lineBlock}`));
      }
    }
  }

  // ─── コンビニ支払い完了 → 購入確定メール ─────────────────────
  if (event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data.object as any;
    const buyerEmail = session.customer_details?.email;
    const buyerName = session.customer_details?.name ?? 'お客様';
    const meta = session.metadata ?? {};
    const productTitle = meta.product_title ?? '商品';
    const sellerName = meta.seller_name ?? '出品者';
    const productUrl = meta.product_url ?? 'https://felikko.com';
    const amount = session.amount_total ?? 0;
    const orderId = session.payment_intent ?? session.id ?? '';
    const siteUrl2 = env.SITE_URL || import.meta.env.SITE_URL || 'https://www.felikko.com';
    const receiptUrl = `${siteUrl2}/receipts/${orderId}`;
    const orderDate = new Date((session.created ?? Date.now() / 1000) * 1000).toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric' });
    const amountFormatted = `¥${amount.toLocaleString('ja-JP')}`;
    const lines = await cartLines(session);
    const itemsHtml = cartHtml(lines);

    console.log('[webhook] async_payment_succeeded email:', buyerEmail);

    await notifyDiscord(
      `💰 コンビニ支払い完了：${productTitle}`,
      0x2e7d32,
      [
        { name: '👤 購入者', value: `${buyerName}（${buyerEmail ?? 'メール不明'}）`, inline: false },
        { name: '💴 金額', value: amountFormatted, inline: true },
        { name: '🏷 出品者', value: sellerName, inline: true },
        { name: '🧾 注文ID', value: String(orderId || '-'), inline: false },
        ...cartDiscord(lines),
      ]
    );

    if (buyerEmail) {
      await sendEmail(buyerEmail, '【felikko】お支払いが確認されました', emailLayout(`
<p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#1a1a1a;">お支払いを確認しました！</p>
<p style="margin:0 0 24px;font-size:14px;color:#555;">${buyerName} 様、コンビニでのお支払いを確認しました。<br>ご購入ありがとうございます。発送準備を進めます。</p>
${orderBox(productTitle, sellerName, orderDate, orderId, receiptUrl, amountFormatted, itemsHtml)}
<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;"><tr><td align="center">
  <a href="${productUrl}" style="display:inline-block;background:#2e7d32;color:#fff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 36px;border-radius:100px;">商品ページを確認する</a>
</td></tr></table>
${lineBlock}`));
    }
  }

  // ─── コンビニ支払い期限切れ ──────────────────────────────────
  if (event.type === 'checkout.session.async_payment_failed') {
    const session = event.data.object as any;
    const buyerEmail = session.customer_details?.email;
    const buyerName = session.customer_details?.name ?? 'お客様';
    const meta = session.metadata ?? {};
    const productTitle = meta.product_title ?? '商品';

    console.log('[webhook] async_payment_failed email:', buyerEmail);

    await notifyDiscord(
      `⚠️ コンビニ支払い期限切れ（キャンセル）：${productTitle}`,
      0xef4444,
      [
        { name: '👤 購入者', value: `${buyerName}（${buyerEmail ?? 'メール不明'}）`, inline: false },
      ]
    );

    if (buyerEmail) {
      await sendEmail(buyerEmail, '【felikko】お支払い期限が切れました', emailLayout(`
<p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#1a1a1a;">お支払い期限が切れました</p>
<p style="margin:0 0 24px;font-size:14px;color:#555;">${buyerName} 様、誠に恐れ入りますが、以下の商品のコンビニ支払い期限が切れたため、注文はキャンセルになりました。</p>
<p style="margin:0 0 24px;font-size:15px;font-weight:700;color:#1a1a1a;">${productTitle}</p>
<p style="margin:0 0 24px;font-size:14px;color:#555;">再度ご購入を希望される場合は、商品ページから改めてご注文ください。</p>
${lineBlock}`));
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
