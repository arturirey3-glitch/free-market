// はじめての方限定クーポン。割引額・最低金額・期限の本体は Stripe のプロモーションコード側にある。
// ここは「入力欄を出すか」と「サイトの案内文」だけを決める。
export const COUPON = {
  code: 'HAJIMETE200',
  amountOff: 200,
  minAmount: 1000,
  // 2027-01-31 23:59:59 JST
  endsAt: Date.UTC(2027, 0, 31, 14, 59, 59),
  endsLabel: '1/31',
};

export const couponOpen = (now = Date.now()) => now <= COUPON.endsAt;

const digits = (v: unknown) => String(v ?? '').replace(/[^0-9]/g, '');

/** 完了した注文の中に、同じ電話番号のお届け先があるか */
export function hasOrderWithPhone(sessions: any[], phone: string): boolean {
  const p = digits(phone);
  if (p.length < 10) return false;
  return sessions.some((s) => {
    const tel = String(s?.metadata?.ship_to ?? '').split('TEL ')[1];
    return digits(tel) === p || digits(s?.customer_details?.phone) === p;
  });
}

/**
 * クーポンの入力欄を出してよいか。
 * Stripe の「初回のみ」はゲスト購入だと毎回初回あつかいになるため、電話番号で過去の注文を確かめる。
 * 確かめられないときは購入を止めず、入力欄を出す。
 */
export async function allowCoupon(stripe: any, phone: string): Promise<boolean> {
  if (!couponOpen()) return false;
  try {
    let after: string | undefined;
    for (let page = 0; page < 5; page++) {
      const r = await stripe.checkout.sessions.list({ limit: 100, status: 'complete', ...(after ? { starting_after: after } : {}) });
      if (hasOrderWithPhone(r.data, phone)) return false;
      if (!r.has_more || r.data.length === 0) break;
      after = r.data[r.data.length - 1].id;
    }
  } catch (e) {
    console.error('[coupon] order lookup failed', e);
  }
  return true;
}
