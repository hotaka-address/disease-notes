'use strict';
/* =========================================================
   検査項目の辞書（並べ替え用）
   書式：「#区分」行のあとに、1行に1項目。「|」で同じ検査の別の書き方を並べる。
   区分の順番・区分の中の順番が、そのまま並べ替えの順番になる。
   ========================================================= */
const LAB_DICT = `
#血算
血算|CBC|血球算定|末梢血|血球数
WBC|白血球|白血球数
白血球分画|分画|血液像|白血球像|像
RBC|赤血球|赤血球数
Hb|ヘモグロビン|血色素|Hgb|血色素量
Ht|ヘマトクリット|Hct
MCV
MCH
MCHC
RDW
Plt|血小板|血小板数|PLT
網赤血球|Ret|レチクロ|網状赤血球|網赤血球数
#凝固
PT|プロトロンビン時間
PT-INR|INR|PT INR
APTT|aPTT|活性化部分トロンボプラスチン時間
Fib|フィブリノゲン|フィブリノーゲン|Fbg
FDP
Dダイマー|D-dimer|DD|Dimer|D-Dダイマー
AT-III|ATIII|AT3|アンチトロンビン|アンチトロンビンIII|アンチトロンビン3|AT活性
TAT
PIC
SFMC|可溶性フィブリン
HPT|ヘパプラスチンテスト
#生化
TP|総蛋白|総たんぱく|総タンパク|総蛋白質
Alb|アルブミン|ALB
A/G比|AG比|A/G
BUN|尿素窒素|UN
Cr|クレアチニン|CRE|Cre|CRTN
eGFR|推算GFR
UA|尿酸
シスタチンC|CysC|Cys-C
Na|ナトリウム
K|カリウム
Cl|クロール|クロル
Ca|カルシウム
補正Ca|補正カルシウム
P|IP|リン|無機リン
Mg|マグネシウム
Fe|鉄|血清鉄
TIBC|総鉄結合能
UIBC|不飽和鉄結合能
フェリチン|Ferritin
Zn|亜鉛
Cu|銅
T-Bil|総ビリルビン|TB|T-BIL|TBil
D-Bil|直接ビリルビン|DB|直接Bil
I-Bil|間接ビリルビン
AST|GOT
ALT|GPT
LD|LDH|乳酸脱水素酵素
ALP|アルカリホスファターゼ
γ-GTP|GGT|γGTP|ガンマGTP|γ-GT|ガンマ-GTP
ChE|コリンエステラーゼ
Amy|アミラーゼ|AMY|血清アミラーゼ
リパーゼ|Lipase|LIP
CK|CPK|クレアチンキナーゼ
CK-MB|CKMB
CRP|C反応性蛋白|C反応性たんぱく
PCT|プロカルシトニン
NH3|アンモニア
乳酸|Lac|ラクテート|乳酸値
浸透圧|血漿浸透圧|Osm|血清浸透圧
#脂質
TC|総コレステロール|T-CHO|T-Cho|コレステロール|TCHO
TG|中性脂肪|トリグリセリド
HDL-C|HDL|HDLコレステロール|HDLCHO
LDL-C|LDL|LDLコレステロール|LDLCHO
non-HDL-C|nonHDL|non-HDL
#糖代謝
血糖|BS|Glu|グルコース|随時血糖|空腹時血糖|FPG|PG|血糖値|GLU
HbA1c|A1c|ヘモグロビンA1c|HbA1C
GA|グリコアルブミン
1,5-AG|15AG
CPR|Cペプチド|C-ペプチド|血中Cペプチド|Cペプタイド|CPR(血中)
IRI|インスリン|インスリン値
抗GAD抗体|GAD抗体|抗GAD|GAD
ケトン体|総ケトン体|血中ケトン体
3-ヒドロキシ酪酸|βヒドロキシ酪酸|BHB|3HB|β-ヒドロキシ酪酸
#心筋
トロポニンT|TnT|hs-TnT|心筋トロポニンT|高感度トロポニンT|トロポニン
トロポニンI|TnI|hs-TnI|心筋トロポニンI|高感度トロポニンI
H-FABP|心臓型脂肪酸結合蛋白
BNP|脳性ナトリウム利尿ペプチド
NT-proBNP|NTproBNP|NT-pro BNP
ミオグロビン|Mb
#内分泌
TSH|甲状腺刺激ホルモン
FT4|fT4|遊離T4|フリーT4
FT3|fT3|遊離T3|フリーT3
コルチゾール|Cortisol
ACTH|副腎皮質刺激ホルモン
レニン|PRA|レニン活性|ARC|活性型レニン濃度
アルドステロン|PAC
intact PTH|PTH|iPTH|副甲状腺ホルモン|PTH-intact|intactPTH|whole PTH
25(OH)D|25OHD|ビタミンD|25-OHビタミンD|25-ヒドロキシビタミンD|25(OH)ビタミンD
1,25(OH)2D|1,25-ジヒドロキシビタミンD
ビタミンB12|VB12|B12
葉酸
ビタミンB1|VB1|B1
#骨代謝
TRACP-5b|TRACP5b|TRAP-5b
P1NP|PINP|total P1NP|トータルP1NP|TP1NP
BAP|骨型ALP|骨型アルカリホスファターゼ
ucOC|低カルボキシル化オステオカルシン
#免疫
IgG
IgA
IgM
IgE
C3
C4
CH50
抗核抗体|ANA
RF|リウマトイド因子|RA
抗CCP抗体|CCP抗体|抗CCP
MPO-ANCA|P-ANCA
PR3-ANCA|C-ANCA
#感染症
HBs抗原|HBsAg|高感度HBs抗原|HBs-Ag|HBs
HBs抗体|HBsAb
HBc抗体|HBcAb
HCV抗体|HCV|HCVAb
HIV抗原・抗体|HIV|HIV抗体|HIV-1/2抗体|HIV抗原抗体|HIV1/2
梅毒|RPR|TPHA|TP抗体|梅毒TP抗体|STS|梅毒血清反応|梅毒検査
β-Dグルカン|βDグルカン|BDG
エンドトキシン
インフルエンザ抗原|インフルエンザ
SARS-CoV-2|新型コロナ|COVID-19|コロナ抗原|コロナPCR
#腫瘍マーカー
CEA
CA19-9|CA199
AFP
PIVKA-II|PIVKA2|PIVKA
PSA
CA125
SCC
CYFRA|シフラ
NSE
ProGRP
sIL-2R|可溶性IL-2レセプター|sIL2R
#血液ガス
血液ガス|動脈血ガス|ABG|VBG|静脈血ガス|血ガス
pH
PaCO2|pCO2
PaO2|pO2
HCO3|HCO3-|重炭酸
BE|ベースエクセス
AG|アニオンギャップ
#尿
尿定性|尿一般|尿一般定性|検尿
尿沈渣|沈渣
尿蛋白|U-TP|尿中蛋白|尿タンパク|尿たんぱく
尿蛋白/Cr比|UPCR|尿蛋白クレアチニン比
尿中アルブミン|U-Alb|尿アルブミン|微量アルブミン|尿中Alb
尿中Cr|尿Cr|尿中クレアチニン|U-Cr
尿中Cペプチド|U-CPR|尿CPR|尿中CPR
尿中Na|U-Na|尿Na|尿中ナトリウム
尿中K|U-K|尿K
尿中Ca|尿Ca|尿Ca/Cr|尿中カルシウム
尿中NTX|NTX|尿NTX
尿浸透圧|尿中浸透圧
尿中肺炎球菌抗原|肺炎球菌尿中抗原|肺炎球菌抗原
尿中レジオネラ抗原|レジオネラ尿中抗原|レジオネラ抗原
尿中薬物|トライエージ|薬物スクリーニング
妊娠反応|尿中hCG|hCG
#培養
血液培養|血培|血液培養2セット
尿培養
喀痰培養|痰培養
#その他
エタノール|アルコール|血中アルコール|血中エタノール
`;

const LAB_CATS = [];          // 区分名の並び
const LAB_INDEX = new Map();  // 正規化した名前 -> { cat, ci, ord, name }
const LAB_SOURCE_LABELS = ['血液', '静脈血', '動脈血', '血清', '血漿', '全血', '新鮮尿', '蓄尿', '随時尿', '尿', '緊急', '総合', '生化学'];

/* 比べるための正規化：全角半角・大文字小文字・カタカナ/ひらがな・区切り記号の違いをなくす */
function labNorm(s) {
  return String(s || '').normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, k => String.fromCharCode(k.charCodeAt(0) - 0x60))
    .replace(/[\s　・･\-‐‑–—−_.ー]/g, '');
}
(function buildLabIndex() {
  let cat = null, ci = -1, ord = 0;
  LAB_DICT.split('\n').forEach(line => {
    line = line.trim(); if (!line) return;
    if (line.startsWith('#')) { cat = line.slice(1); LAB_CATS.push(cat); ci = LAB_CATS.length - 1; ord = 0; return; }
    const names = line.split('|').map(x => x.trim()).filter(Boolean);
    const variants = new Set(names);
    const entry = { cat, ci, ord: ord++, name: names[0] };
    variants.forEach(v => { const k = labNorm(v); if (k && !LAB_INDEX.has(k)) LAB_INDEX.set(k, entry); });
  });
  const cn = LAB_CATS.indexOf('その他');
  if (cn > 0) { LAB_CATS.splice(cn, 1); LAB_CATS.push('その他'); LAB_INDEX.forEach(e => { e.ci = LAB_CATS.indexOf(e.cat); }); }
})();

/* 自分で登録した読み替え（「名前 = 既知の名前 または 区分名」）を辞書の上にかぶせる */
function parseLabUser(text) {
  const m = new Map();
  String(text || '').split('\n').forEach(line => {
    const p = line.split(/\s*(?:=|＝|→|->)\s*/);
    if (p.length < 2) return;
    const from = labNorm(p[0]), to = p.slice(1).join('').trim();
    if (!from || !to) return;
    const known = LAB_INDEX.get(labNorm(to));
    if (known) { m.set(from, known); return; }
    const ci = LAB_CATS.indexOf(to);
    if (ci >= 0) m.set(from, { cat: to, ci, ord: 999, name: p[0].trim() });
  });
  return m;
}

function labLookup(token, user) {
  const tries = [];
  const t = String(token).trim();
  tries.push(t);
  tries.push(t.replace(/[（(][^）)]*[）)]\s*$/, ''));              // LD(IF) → LD
  tries.push(t.replace(/^(血清|血中|血漿|高感度|hs-?|s-)/i, ''));     // 血清鉄・高感度CRP など
  tries.push(t.replace(/(定量|精密|測定|値)$/, ''));
  for (const x of tries) {
    const k = labNorm(x); if (!k) continue;
    if (user.has(k)) return user.get(k);
    if (LAB_INDEX.has(k)) return LAB_INDEX.get(k);
  }
  return null;
}

/* 1行を「区分名」と「項目の並び」に分ける */
function splitLabLine(text) {
  const t = String(text || '').trim();
  const m = t.match(/^([^：:、，,]{1,12})[：:]\s*(.*)$/);
  const label = m ? m[1].trim() : '';
  const rest = m ? m[2] : t;
  const items = rest.split(/[、，]|,(?!\d)/).map(x => x.trim().replace(/^[・•]\s*/, '')).filter(Boolean);
  return { label, items };
}

/* 項目の並び（文字列の配列）を、区分ごと・決まった順に並べ替えて返す */
function sortLabItems(items, userText) {
  const user = parseLabUser(userText);
  const seen = new Set(), known = [], unknown = [];
  items.forEach((raw, i) => {
    const e = labLookup(raw, user);
    if (e) {
      const key = `${e.cat}|${e.name}|${e.ord === 999 ? labNorm(raw) : ''}`;
      if (seen.has(key)) return; seen.add(key);
      known.push({ raw, e, i });
    } else {
      const key = `?|${labNorm(raw)}`;
      if (seen.has(key)) return; seen.add(key);
      unknown.push(raw);
    }
  });
  known.sort((a, b) => a.e.ci - b.e.ci || a.e.ord - b.e.ord || a.i - b.i);
  const groups = [];
  known.forEach(k => {
    let g = groups.find(x => x.cat === k.e.cat);
    if (!g) { g = { cat: k.e.cat, ci: k.e.ci, items: [] }; groups.push(g); }
    g.items.push(k.raw);
  });
  if (unknown.length) {
    let g = groups.find(x => x.cat === 'その他');
    if (!g) { g = { cat: 'その他', items: [] }; groups.push(g); }
    g.items.push(...unknown);
  }
  return { groups, unknownCount: unknown.length };
}

/* その行が「検査項目の並び」かどうか */
function isLabLine(text, userText) {
  const { label, items } = splitLabLine(text);
  if (!items.length) return false;
  const user = parseLabUser(userText);
  const hit = items.filter(x => labLookup(x, user)).length;
  const labelIsLab = !!label && (LAB_CATS.includes(label) || LAB_SOURCE_LABELS.includes(label) || !!labLookup(label, user));
  if (items.length === 1) return hit === 1 && (labelIsLab || items[0].length <= 12);
  return hit / items.length >= 0.5 || (labelIsLab && hit >= 1);
}
