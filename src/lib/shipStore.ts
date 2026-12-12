// お届け先フォームの入力内容を、この端末（localStorage）に覚えておく。
// Stripe の支払い画面から戻ったときや、次の買い物のときに、もう一度入力しなくて済むようにする。
// サーバーには保存しない。「入力内容を消す」で消せる。
const KEY = 'felikko_ship';
const FIELDS = ['last_name', 'first_name', 'postal_code', 'prefecture', 'city', 'line1', 'phone'];

type Field = HTMLInputElement | HTMLSelectElement;

export function bindShipForm(form: HTMLFormElement | null, clearButton?: HTMLElement | null) {
  if (!form) return;
  const field = (name: string) => form.elements.namedItem(name) as Field | null;
  const paintClear = () => {
    if (!clearButton) return;
    let has = false;
    try { has = !!localStorage.getItem(KEY); } catch {}
    clearButton.classList.toggle('hidden', !has);
  };

  // 覚えている内容を入れる（すでに入力されている欄は上書きしない）
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const name of FIELDS) {
      const el = field(name);
      const v = typeof saved?.[name] === 'string' ? saved[name].slice(0, 120) : '';
      if (el && v && !el.value) el.value = v;
    }
  } catch {}

  const save = () => {
    const data: Record<string, string> = {};
    for (const name of FIELDS) data[name] = (field(name)?.value ?? '').trim().slice(0, 120);
    try {
      if (Object.values(data).some(Boolean)) localStorage.setItem(KEY, JSON.stringify(data));
      else localStorage.removeItem(KEY);
    } catch {}
    paintClear();
  };
  form.addEventListener('input', save);
  form.addEventListener('change', save);
  form.addEventListener('submit', save);

  clearButton?.addEventListener('click', () => {
    try { localStorage.removeItem(KEY); } catch {}
    for (const name of FIELDS) { const el = field(name); if (el) el.value = ''; }
    paintClear();
  });
  paintClear();
}
