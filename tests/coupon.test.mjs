import test from 'node:test';
import assert from 'node:assert/strict';
import { hasOrderWithPhone, allowCoupon, couponOpen, COUPON } from '../src/lib/coupon.ts';
const past = [{ metadata: { ship_to: '〒100-0001 東京都千代田区1　山田 様　TEL 09012345678' } }, { metadata: {} }];
const stripe = (data) => ({ checkout: { sessions: { list: async () => ({ data, has_more: false }) } } });
test('同じ電話番号の注文があれば入力欄を出さない', async () => {
  assert.equal(hasOrderWithPhone(past, '090-1234-5678'), true);
  assert.equal(await allowCoupon(stripe(past), '09012345678'), false);
});
test('はじめての方には出す', async () => {
  assert.equal(await allowCoupon(stripe(past), '08000000000'), true);
  assert.equal(await allowCoupon(stripe([]), '08000000000'), true);
});
test('確認に失敗しても購入は止めない', async () => {
  assert.equal(await allowCoupon({ checkout: { sessions: { list: async () => { throw new Error('x'); } } } }, '08000000000'), true);
});
test('期限を過ぎたら終わる', () => {
  assert.equal(couponOpen(COUPON.endsAt), true);
  assert.equal(couponOpen(COUPON.endsAt + 1), false);
});
