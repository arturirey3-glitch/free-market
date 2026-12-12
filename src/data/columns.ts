// コラム（読み物）の中身。記事を足すときは、この配列に1つ追加する。
// - title / description は検索結果に出る。調べる言葉をそのまま入れ、ブランド名は入れない。
// - answer は記事のいちばん上に出す「先に答え」。短く。
// - 本文は長い文章にしない。rows（ラベル＋ひとこと）と steps（番号つきの手順）で書く。
//   1つの text は 40 文字くらいまで。ラベルは 2〜6 文字。
// - productQuery は、記事の下に並べる商品のさがし方（商品名にこの言葉が入っているもの）。

export interface ColumnRow {
  label: string;
  text: string;
  tone?: 'ok' | 'ng' | 'gray';
}

export interface ColumnSection {
  heading: string;
  lead?: string;
  rows?: ColumnRow[];
  steps?: string[];
  note?: string;
}

export interface Column {
  slug: string;
  theme: string;
  tags: string[];
  title: string;
  description: string;
  publishedAt: string; // YYYY-MM-DD
  updatedAt?: string;
  answer: ColumnRow[];
  sections: ColumnSection[];
  faq: { q: string; a: string }[];
  productQuery: string;
  productLabel: string;
  // 商品名に productQuery が入っていない場合の絞り込み（任意）。
  // productTitle で広くさがし、productExclude の言葉を含むものを外し、productSize に合うものを先に並べる。
  productTitle?: string;
  productExclude?: string[];
  productSize?: string; // 正規表現
}

export const COLUMNS: Column[] = [
  {
    slug: 'toilet-mat-wash',
    theme: 'マット',
    tags: ['洗い方', '洗濯機OK', '滑り止め', '洗い替え'],
    title: 'トイレマットは何日おきに洗う？ 洗濯機で洗うときの手順と注意',
    description: 'トイレマットを洗う頻度の目安は週に1回。洗濯機で洗うときの手順、滑り止めをいためない干し方、洗い替えの枚数をまとめました。',
    publishedAt: '2026-12-12',
    answer: [
      { label: '頻度', text: '週に1回が目安' },
      { label: '洗い方', text: 'ネットに入れて、弱めのコースで' },
      { label: '干し方', text: '風通しのよい日かげで' },
      { label: '注意', text: '滑り止め付きは乾燥機と熱いお湯を避ける', tone: 'ng' },
    ],
    sections: [
      {
        heading: '洗う頻度の目安',
        lead: 'きれいに見えても、ほこり・水はね・皮脂がたまります。',
        rows: [
          { label: 'ふつう', text: '週に1回' },
          { label: '家族が多い', text: '週に2回' },
          { label: '一人暮らし', text: '2週間に1回でもOK' },
          { label: 'すぐ洗う', text: 'よごれ・においに気づいたとき', tone: 'gray' },
        ],
      },
      {
        heading: '洗う前に見るところ',
        rows: [
          { label: '洗濯表示', text: '洗濯機OKか、手洗いだけかを確認' },
          { label: '裏面', text: '滑り止め付きは熱に弱い' },
          { label: '色落ち', text: '濃い色は、はじめの数回だけ単独で' },
        ],
      },
      {
        heading: '洗濯機で洗う手順',
        steps: [
          '外でかるくはたいて、ほこりを落とす',
          'よごれた面を外にしてたたみ、ネットに入れる',
          'ふだんの洗剤で、弱めのコースで洗う',
          '脱水は短めにする',
          '形をととのえて、日かげで干す',
        ],
        note: 'ほかの洗濯物と分けるかどうかは、ご家庭の考え方で大丈夫です。',
      },
      {
        heading: 'やってはいけないこと',
        rows: [
          { label: '乾燥機', text: '滑り止めがとける・はがれる', tone: 'ng' },
          { label: '熱いお湯', text: '滑り止めがいたむ。水かぬるま湯で', tone: 'ng' },
          { label: '直射日光', text: '色あせ・裏面の劣化のもと', tone: 'ng' },
          { label: '生がわき', text: '床のよごれ・カビのもと', tone: 'ng' },
        ],
      },
      {
        heading: '洗い替えの枚数',
        rows: [
          { label: 'おすすめ', text: '2枚あると、洗っている間も困らない' },
          { label: '乾く時間', text: '厚手は半日〜1日かかることも' },
          { label: 'セット', text: 'フタカバーと同じ日に洗うと色がそろう' },
        ],
      },
    ],
    faq: [
      { q: 'トイレマットは何日おきに洗えばいいですか？', a: '週に1回が目安です。家族が多いご家庭や、よごれやにおいが気になるときは週に2回にすると安心です。' },
      { q: 'トイレマットは洗濯機で洗えますか？', a: '洗濯表示で洗濯機が使えるものは洗えます。洗濯ネットに入れ、弱めのコースで洗い、脱水は短めにします。' },
      { q: '滑り止め付きのトイレマットを乾燥機にかけてもいいですか？', a: 'おすすめしません。熱で滑り止めがとけたり、はがれたりすることがあります。風通しのよい日かげで干してください。' },
    ],
    productQuery: 'トイレマット',
    productLabel: 'トイレマット',
  },
  {
    slug: 'cushion-cover-size',
    theme: 'クッションカバー',
    tags: ['サイズ', '45×45cm', '測り方', '中身の選び方'],
    title: 'クッションカバー 45×45cm に合う中身のサイズは？ 測り方と選び方',
    description: '45×45cmのクッションカバーには、同じ45×45cmか、ひとまわり大きい中身が合います。カバーと中身の測り方、ふっくら見せる選び方をまとめました。',
    publishedAt: '2026-12-12',
    answer: [
      { label: '基本', text: '45×45cm の中身' },
      { label: 'ふっくら', text: 'ひとまわり大きい 50×50cm 前後' },
      { label: '測り方', text: '縫い目から縫い目まで、平らに置いて' },
      { label: '注意', text: 'カバーより小さい中身は、しわが目立つ', tone: 'ng' },
    ],
    sections: [
      {
        heading: '中身の選び方',
        lead: 'カバーの「45×45cm」は、平らに置いたときの大きさです。',
        rows: [
          { label: 'ちょうど', text: 'カバーと同じサイズの中身' },
          { label: 'ふっくら', text: 'カバーより約5cm 大きい中身' },
          { label: '小さい中身', text: '角がぺたんとして、しわが出る', tone: 'ng' },
        ],
      },
      {
        heading: 'カバーの測り方',
        steps: [
          '平らな場所に置いて、しわをのばす',
          '左右の縫い目から縫い目までを測る（よこ）',
          '上下の縫い目から縫い目までを測る（たて）',
        ],
        note: '布はのびちぢみするので、1cm ほどの差はよくあります。',
      },
      {
        heading: '中身の測り方',
        rows: [
          { label: 'コツ', text: 'かるく平らに押さえて、縫い目から縫い目まで' },
          { label: '注意', text: '上からメジャーをあてると大きく出る', tone: 'gray' },
          { label: '買い替え', text: '測った大きさと同じか、少し小さいカバーを' },
        ],
      },
      {
        heading: 'よくあるサイズと使う場所',
        rows: [
          { label: '40×40cm', text: 'ひとり掛けのいす・小さめのソファ' },
          { label: '45×45cm', text: 'いちばん定番。ソファにもベッドにも' },
          { label: '50×50cm', text: '大きめのソファ・床に座るときの背あて' },
          { label: '30×50cm', text: '腰あて・ソファのアクセント' },
        ],
      },
      {
        heading: '中身の入れ方',
        steps: [
          '中身を二つ折りにして、奥まで入れる',
          '中で広げて、四つの角を合わせる',
          'ファスナーを閉めて、かるくたたいて形をととのえる',
        ],
      },
    ],
    faq: [
      { q: '45×45cmのクッションカバーに合う中身のサイズは？', a: '45×45cm の中身が基本です。ふっくら見せたい場合は、ひとまわり大きい 50×50cm 前後を選びます。' },
      { q: 'クッションカバーのサイズはどこを測りますか？', a: 'カバーを平らに置き、縫い目から縫い目までを、よことたてそれぞれまっすぐ測ります。' },
      { q: 'カバーより小さい中身を入れても大丈夫ですか？', a: '入りますが、角がぺたんとして、しわが目立ちます。同じサイズか、少し大きい中身のほうがきれいに見えます。' },
    ],
    productQuery: 'クッションカバー',
    productLabel: 'クッションカバー',
  },
  {
    slug: 'entrance-mat-size',
    theme: 'マット',
    tags: ['サイズ', '40×60cm', '50×80cm', '選び方'],
    title: '玄関マットのサイズの選び方｜40×60cm と 50×80cm のちがい',
    description: '玄関マットは、上がり口の幅の半分から3分の2が目安。40×60cmと50×80cmのちがい、ドアに当たらない厚み、測るときのポイントをまとめました。',
    publishedAt: '2026-12-12',
    answer: [
      { label: '目安', text: '上がり口の幅の半分〜3分の2' },
      { label: '40×60cm', text: 'マンション・一人暮らしの玄関に' },
      { label: '50×80cm', text: '戸建て・広めの玄関に' },
      { label: '買う前に', text: '幅と、ドアに当たらないかを測る', tone: 'gray' },
    ],
    sections: [
      {
        heading: 'サイズの目安',
        lead: '室内用は、くつをぬいで上がるところの幅に合わせます。',
        rows: [
          { label: '幅 90cm', text: 'よこ 45〜60cm のマット' },
          { label: '幅 120cm', text: 'よこ 60〜80cm のマット' },
          { label: '幅いっぱい', text: '窮屈に見える', tone: 'ng' },
          { label: '小さすぎ', text: '頼りなく見える', tone: 'ng' },
        ],
      },
      {
        heading: '40×60cm と 50×80cm のちがい',
        rows: [
          { label: '40×60cm', text: 'コンパクト。幅 90〜100cm の玄関に' },
          { label: '50×80cm', text: 'ゆったり。幅 120cm 以上の玄関に' },
        ],
        note: '迷ったら、新聞紙やテープで床に同じ大きさを作ると、見え方が分かります。',
      },
      {
        heading: '買う前に測る3つのところ',
        steps: [
          '上がり口の幅（かべからかべまで）',
          'おく行き（上がり口から、ろうかやとびらまで）',
          'ドアやとびらの下のすき間（マットの厚みで当たらないか）',
        ],
      },
      {
        heading: '大きさのほかに見ること',
        rows: [
          { label: '滑り止め', text: 'フローリングには滑り止め付きが安心' },
          { label: '洗える', text: '洗濯機OKだと手入れが楽' },
          { label: '厚み', text: '厚いとふかふか。うすいとつまずきにくい' },
          { label: '色', text: '濃い色・柄ものは、よごれが目立ちにくい' },
        ],
      },
      {
        heading: '室内用と屋外用はべつもの',
        rows: [
          { label: '室内用', text: 'くつをぬいだあとに敷く（この記事）' },
          { label: '屋外用', text: 'ドアの外でどろを落とす。素材がちがう' },
          { label: '注意', text: '室内用を外に置くと、いたむ・すべる', tone: 'ng' },
        ],
      },
    ],
    faq: [
      { q: '玄関マットのサイズはどうやって選びますか？', a: '上がり口（上がりかまち）の幅を測り、その半分から3分の2のよこ幅のマットを選ぶのが目安です。' },
      { q: '40×60cmと50×80cmはどちらがいいですか？', a: '上がり口の幅が 90〜100cm ほどなら 40×60cm、120cm 以上あるなら 50×80cm がおさまりよく見えます。' },
      { q: '玄関マットがドアに当たらないか心配です。', a: '近くのドアやとびらの下のすき間を測り、マットの厚みより大きいことを確かめてください。心配な場合は、うすめのマットを選びます。' },
    ],
    productQuery: '玄関マット',
    productLabel: '玄関マット',
    productTitle: 'マット',
    productExclude: ['トイレ', 'ランチ', 'バス'],
    productSize: '40\\s*(センチ|cm)?\\s*[×xX]\\s*60|50\\s*(センチ|cm)?\\s*[×xX]\\s*80',
  },
];

export function findColumn(slug: string): Column | undefined {
  return COLUMNS.find(c => c.slug === slug);
}
