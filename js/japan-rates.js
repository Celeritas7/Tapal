/* Japan domestic courier rates — Japan Post, Yamato Transport, Sagawa Express.
   Every price here is the carrier's published cash counter fare in yen, tax included.
   Edit the tables in JP_RATES when a carrier changes its prices; the functions below
   only read them. Sources (read 2026-12-13):
   - Japan Post ゆうパック: ゆうパック約款 運賃料金表 (amended 2026-10-01)
     https://www.post.japanpost.jp/assets/docs/about/disclosure/yakkan/4-1.pdf
     and the 東京発 fare page https://www.post.japanpost.jp/service/domestic/charge/list/yu-pack/13.html
     Drop-off discount 120 yen: https://www.post.japanpost.jp/service/you_pack/advantage/toku.html
     25–30 kg (重量ゆうパック) +620 yen, ゆうパケット, レターパック:
     https://www.post.japanpost.jp/send/fee/kokunai/parcel.html and .../charge/list/pdf/kanto.pdf
   - Yamato 宅急便 / 宅急便コンパクト: 運賃表 2025-10-01 (cash)
     https://www.yamato-hd.co.jp/important/pdf/info_250501_1.pdf
     持込割 100 yen, デジタル割 60 yen: https://www.kuronekoyamato.co.jp/ytc/customer/send/services/takkyubin/
   - Sagawa 飛脚宅配便: per-region fare pages https://www.sagawa-exp.co.jp/fare/faretable01.html … 13
     (持込 100 yen off is printed on each page). */

const JP_RATES = {
  yupack: {
    name:"ゆうパック", carrier:"Japan Post", logService:"Japan Post",
    sizes:[60, 80, 100, 120, 140, 160, 170], maxKg:25,
    heavy:{maxKg:30, surcharge:620},           // 重量ゆうパック, 25–30 kg
    dropOff:120,
    /* Areas. Japan Post's fare pages list 山梨 under 関東. */
    areas:{
      "北海道":["北海道"],
      "東北":["青森県","岩手県","宮城県","秋田県","山形県","福島県"],
      "関東":["茨城県","栃木県","群馬県","埼玉県","千葉県","東京都","神奈川県","山梨県"],
      "信越":["新潟県","長野県"],
      "北陸":["富山県","石川県","福井県"],
      "東海":["岐阜県","静岡県","愛知県","三重県"],
      "近畿":["滋賀県","京都府","大阪府","兵庫県","奈良県","和歌山県"],
      "中国":["鳥取県","島根県","岡山県","広島県","山口県"],
      "四国":["徳島県","香川県","愛媛県","高知県"],
      "九州":["福岡県","佐賀県","長崎県","熊本県","大分県","宮崎県","鹿児島県"],
      "沖縄":["沖縄県"]
    },
    /* 地帯表: zone number from area (row) to area (column), same order as areas.
       0 = same area but another prefecture is not possible for 北海道/沖縄 (one prefecture each). */
    zones:[
      /* 北海道 */ [0, 3, 4, 4, 5, 5, 6, 6, 6, 6, 11],
      /* 東北   */ [3, 1, 1, 1, 2, 2, 3, 4, 4, 6, 11],
      /* 関東   */ [4, 1, 1, 1, 1, 1, 2, 3, 3, 4,  9],
      /* 信越   */ [4, 1, 1, 1, 1, 1, 2, 3, 3, 4, 10],
      /* 北陸   */ [5, 2, 1, 1, 1, 1, 1, 2, 2, 3, 10],
      /* 東海   */ [5, 2, 1, 1, 1, 1, 1, 2, 2, 3,  9],
      /* 近畿   */ [6, 3, 2, 2, 1, 1, 1, 1, 1, 2,  9],
      /* 中国   */ [6, 4, 3, 3, 2, 2, 1, 1, 1, 1,  8],
      /* 四国   */ [6, 4, 3, 3, 2, 2, 1, 1, 1, 2,  9],
      /* 九州   */ [6, 6, 4, 4, 3, 3, 2, 1, 2, 1,  7],
      /* 沖縄   */ [11,11, 9,10,10, 9, 9, 8, 9, 7,  0]
    ],
    /* Fare per size (60…170) for 県内 (same prefecture) and zones 1–11. */
    fares:{
      pref:[ 840, 1150, 1480, 1810, 2160, 2500, 3060],
      1:  [ 970, 1320, 1650, 2010, 2600, 3000, 3680],
      2:  [1090, 1440, 1780, 2130, 2760, 3130, 4500],
      3:  [1270, 1580, 1960, 2290, 2930, 3300, 4670],
      4:  [1550, 1880, 2220, 2570, 3220, 3610, 4970],
      5:  [1750, 2080, 2410, 2750, 3420, 3800, 5830],
      6:  [1910, 2240, 2590, 2920, 3610, 4000, 6040],
      7:  [1210, 1600, 2080, 2450, 3010, 3380, 5360],
      8:  [1470, 1860, 2330, 2730, 3280, 3670, 5670],
      9:  [1600, 1990, 2480, 2860, 3430, 3820, 5870],
      10: [1760, 2170, 2670, 3020, 3610, 4000, 6800],
      11: [1930, 2260, 2740, 3080, 3670, 4060, 7130]
    }
  },

  yamato: {
    name:"宅急便", carrier:"Yamato", logService:"Yamato Transport",
    sizes:[60, 80, 100, 120, 140, 160, 180, 200],
    kg:   [ 2,  5,  10,  15,  20,  25,  30,  30],
    dropOff:100, digital:60, compactBox:70,
    compactBoxCm:[25, 20, 5],
    /* Regions. 山梨 is listed with 関東 (not shown clearly in the PDF text; confirm if it matters). */
    regions:{
      "北海道":["北海道"],
      "北東北":["青森県","岩手県","秋田県"],
      "南東北":["宮城県","山形県","福島県"],
      "関東":["茨城県","栃木県","群馬県","埼玉県","千葉県","東京都","神奈川県","山梨県"],
      "信越":["新潟県","長野県"],
      "北陸":["富山県","石川県","福井県"],
      "中部":["岐阜県","静岡県","愛知県","三重県"],
      "関西":["滋賀県","京都府","大阪府","兵庫県","奈良県","和歌山県"],
      "中国":["鳥取県","島根県","岡山県","広島県","山口県"],
      "四国":["徳島県","香川県","愛媛県","高知県"],
      "九州":["福岡県","佐賀県","長崎県","熊本県","大分県","宮崎県","鹿児島県"],
      "沖縄":["沖縄県"]
    },
    /* Between mainland regions the whole fare row follows the 60-size fare,
       so the matrix holds the 60-size fare and `rows` holds the full row:
       [コンパクト, 60, 80, 100, 120, 140, 160, 180, 200]. Okinawa has its own rows. */
    matrix:[
      /* 北海道 */ [ 940,1190,1320,1460,1460,1610,1610,1920,2070,2070,2340],
      /* 北東北 */ [1190, 940, 940,1060,1060,1190,1190,1320,1460,1460,1760],
      /* 南東北 */ [1320, 940, 940, 940, 940,1060,1060,1190,1460,1460,1760],
      /* 関東   */ [1460,1060, 940, 940, 940, 940, 940,1060,1190,1190,1460],
      /* 信越   */ [1460,1060, 940, 940, 940, 940, 940,1060,1190,1190,1460],
      /* 北陸   */ [1610,1190,1060, 940, 940, 940, 940, 940,1060,1060,1190],
      /* 中部   */ [1610,1190,1060, 940, 940, 940, 940, 940,1060,1060,1190],
      /* 関西   */ [1920,1320,1190,1060,1060, 940, 940, 940, 940, 940,1060],
      /* 中国   */ [2070,1460,1460,1190,1190,1060,1060, 940, 940, 940, 940],
      /* 四国   */ [2070,1460,1460,1190,1190,1060,1060, 940, 940, 940,1060],
      /* 九州   */ [2340,1760,1760,1460,1460,1190,1190,1060, 940,1060, 940]
    ],
    rows:{
      940: [ 650, 940,1230,1530,2040,2630,3020,3680,4470],
      1060:[ 710,1060,1350,1650,2170,2780,3160,4480,5410],
      1190:[ 760,1190,1480,1790,2310,2930,3320,4900,6220],
      1320:[ 820,1320,1610,1920,2460,3100,3480,5060,6380],
      1460:[ 870,1460,1740,2050,2610,3250,3630,5220,6540],
      1610:[ 930,1610,1900,2200,2780,3440,3820,6460,8050],
      1760:[ 980,1760,2050,2360,2940,3620,4010,6650,8230],
      1920:[1040,1920,2200,2510,3120,3810,4180,6820,8410],
      2070:[1090,2070,2360,2670,3280,3990,4370,7410,9320],
      2340:[1200,2340,2620,2930,3580,4310,4690,7860,9770]
    },
    /* To or from 沖縄, by the other region. */
    okinawa:{
      "北海道":[1200,2340,2950,3590,4240,4910,5560,9080,10730],
      "北東北":[1040,1920,2530,3170,3820,4490,5140,8550,10200],
      "南東北":[ 980,1760,2380,3020,3670,4340,4990,8290,9940],
      "関東":  [ 870,1460,2070,2710,3360,4030,4680,7210,8860],
      "信越":  [ 930,1610,2230,2860,3510,4180,4830,8020,9670],
      "北陸":  [ 930,1610,2230,2860,3510,4180,4830,8020,9670],
      "中部":  [ 870,1460,2070,2710,3360,4030,4680,7210,8860],
      "関西":  [ 870,1460,2070,2710,3360,4030,4680,7210,8860],
      "中国":  [ 870,1460,2070,2710,3360,4030,4680,7210,8860],
      "四国":  [ 870,1460,2070,2710,3360,4030,4680,7210,8860],
      "九州":  [ 820,1320,1940,2580,3230,3900,4550,6970,8620],
      "沖縄":  [ 650, 940,1230,1530,1850,2190,2510,3060,3720]
    }
  },

  sagawa: {
    name:"飛脚宅配便", carrier:"Sagawa", logService:"Sagawa Express",
    sizes:[60, 80, 100, 140, 160],             // Sagawa has no 120 size
    kg:   [ 2,  5,  10,  20,  30],
    dropOff:100,
    regions:{
      "北海道":["北海道"],
      "北東北":["青森県","岩手県","秋田県"],
      "南東北":["宮城県","山形県","福島県"],
      "関東":["茨城県","栃木県","群馬県","埼玉県","千葉県","東京都","神奈川県","山梨県"],
      "信越":["新潟県","長野県"],
      "東海":["岐阜県","静岡県","愛知県","三重県"],
      "北陸":["富山県","石川県","福井県"],
      "関西":["滋賀県","京都府","大阪府","兵庫県","奈良県","和歌山県"],
      "中国":["鳥取県","島根県","岡山県","広島県","山口県"],
      "四国":["徳島県","香川県","愛媛県","高知県"],
      "北九州":["福岡県","佐賀県","長崎県","大分県"],
      "南九州":["熊本県","宮崎県","鹿児島県"],
      "沖縄":["沖縄県"]
    },
    /* 60-size fare between mainland regions (same order as regions, without 沖縄).
       The 南九州 row comes from the other regions' 南九州 columns (its own page didn't load). */
    matrix:[
      /* 北海道 */ [ 910,1180,1300,1440,1440,1570,1570,1820,1950,2070,2210,2210],
      /* 北東北 */ [1180, 910, 910,1040,1040,1180,1180,1300,1440,1570,1700,1700],
      /* 南東北 */ [1300, 910, 910, 910, 910,1040,1040,1180,1440,1570,1700,1700],
      /* 関東   */ [1440,1040, 910, 910, 910, 910, 910,1040,1180,1300,1440,1440],
      /* 信越   */ [1440,1040, 910, 910, 910, 910, 910,1040,1180,1300,1440,1440],
      /* 東海   */ [1570,1180,1040, 910, 910, 910, 910, 910,1040,1180,1180,1180],
      /* 北陸   */ [1570,1180,1040, 910, 910, 910, 910, 910,1040,1180,1180,1180],
      /* 関西   */ [1820,1300,1180,1040,1040, 910, 910, 910, 910,1040,1040,1040],
      /* 中国   */ [1950,1440,1440,1180,1180,1040,1040, 910, 910,1040, 910, 910],
      /* 四国   */ [2070,1570,1570,1300,1300,1180,1180,1040,1040, 910,1040,1040],
      /* 北九州 */ [2210,1700,1700,1440,1440,1180,1180,1040, 910,1040, 910, 910],
      /* 南九州 */ [2210,1700,1700,1440,1440,1180,1180,1040, 910,1040, 910, 910]
    ],
    /* Full row by 60-size fare: [60, 80, 100, 140, 160]. */
    rows:{
      910: [ 910,1220,1520,2180,2440],
      1040:[1040,1340,1630,2310,2570],
      1180:[1180,1470,1740,2440,2700],
      1300:[1300,1590,1880,2570,2830],
      1440:[1440,1730,2000,2710,2950],
      1570:[1570,1840,2130,2830,3090],
      1700:[1700,1960,2240,2950,3210],
      1820:[1820,2100,2350,3090,3340],
      1950:[1950,2220,2480,3220,3480],
      2070:[2070,2350,2600,3340,3610],
      2210:[2210,2480,2720,3480,3750]
    },
    /* To or from 沖縄 (air), by the other region. */
    okinawa:{
      "北海道":[2552,4807,7579,11220,14740],
      "北東北":[2442,4158,6292, 9185,12595],
      "南東北":[2442,3839,5753, 8965,12067],
      "関東":  [1914,3520,4686, 7579,10560],
      "信越":  [1914,3520,4686, 7579,10560],
      "東海":  [1914,3080,5016, 7260, 9493],
      "北陸":  [1914,3080,5016, 7260, 9493],
      "関西":  [1914,2662,3949, 6083, 8426],
      "中国":  [1914,3201,4587, 6083, 7898],
      "四国":  [1914,2981,4158, 5654, 7359],
      "北九州":[1914,2233,3201, 4807, 6512],
      "南九州":[1914,2233,3201, 4587, 6083],
      "沖縄":  [ 910,1220,1520, 2180, 2440]
    }
  },

  /* Japan Post flat-rate small items (nationwide, no pickup discount). */
  small:{
    yuPacket:{price:360, maxSum:60, maxLong:34, maxThick:3, maxKg:1},
    letterPackLight:{price:430, maxCm:[34, 24.8, 3], maxKg:4},
    /* Letter Pack Plus has no printed thickness limit; the envelope has to close.
       5 cm is a practical guide used here, not an official limit. */
    letterPackPlus:{price:600, maxCm:[34, 24.8, 5], maxKg:4}
  }
};

/* Prefecture name → kanji, accepting the address book's Latin keys ("Tokyo-to") or kanji. */
function jpPrefKanji(name){
  const s = String(name || "").trim();
  if(!s) return null;
  const prefs = typeof JP_PREFS === "undefined" ? [] : JP_PREFS;
  const hit = prefs.find(([latin, kanji]) => latin.toLowerCase() === s.toLowerCase() || kanji === s
    || latin.toLowerCase().replace(/-(ken|to|fu)$/, "") === s.toLowerCase().replace(/[- ](ken|to|fu|prefecture)$/, ""));
  return hit ? hit[1] : null;
}
function jpRegionIndex(groups, kanji){
  return Object.values(groups).findIndex(list => list.includes(kanji));
}
const jpSorted = cm => cm.map(Number).sort((a, b) => b - a);
function jpFits(dims, box){
  const d = jpSorted(dims), b = jpSorted(box);
  return d.every((x, i) => x <= b[i]);
}
/* Smallest size class whose three-side total (and weight limit, if the carrier has one) fits. */
function jpSizeIndex(rate, sum, kg){
  return rate.sizes.findIndex((s, i) => sum <= s && (!rate.kg || kg <= rate.kg[i]));
}

function jpYuPackFare(from, to, sizeIdx){
  const r = JP_RATES.yupack;
  if(from === to) return r.fares.pref[sizeIdx];
  const a = jpRegionIndex(r.areas, from), b = jpRegionIndex(r.areas, to);
  if(a < 0 || b < 0) return null;
  const zone = r.zones[a][b];
  return zone ? r.fares[zone][sizeIdx] : r.fares.pref[sizeIdx];
}
/* Full Yamato row [コンパクト, 60…200] between two prefectures. */
function jpYamatoRow(from, to){
  const r = JP_RATES.yamato, names = Object.keys(r.regions);
  const a = jpRegionIndex(r.regions, from), b = jpRegionIndex(r.regions, to);
  if(a < 0 || b < 0) return null;
  const ok = names.indexOf("沖縄");
  if(a === ok || b === ok) return r.okinawa[names[a === ok ? b : a]];
  return r.rows[r.matrix[a][b]];
}
function jpSagawaRow(from, to){
  const r = JP_RATES.sagawa, names = Object.keys(r.regions);
  const a = jpRegionIndex(r.regions, from), b = jpRegionIndex(r.regions, to);
  if(a < 0 || b < 0) return null;
  const ok = names.indexOf("沖縄");
  if(a === ok || b === ok) return r.okinawa[names[a === ok ? b : a]];
  return r.rows[r.matrix[a][b]];
}

/* Every option for one parcel. dims = [L, W, H] in cm, kg = weight, dropOff = true when the
   sender takes it to a counter / store (applies that carrier's drop-off discount).
   Returns [{id, name, carrier, logService, price, size, note, fits, reason}]. */
function jpQuotes({from, to, dims, kg, dropOff}){
  const f = jpPrefKanji(from), t = jpPrefKanji(to);
  if(!f || !t) return [];
  const sum = dims.reduce((s, x) => s + Number(x), 0);
  const out = [];
  const add = (o) => out.push(Object.assign({fits:true, note:""}, o));
  const off = (n) => dropOff ? n : 0;

  /* ゆうパック */
  const yp = JP_RATES.yupack;
  const ypSize = yp.sizes.findIndex(s => sum <= s);
  if(ypSize < 0) add({id:"yupack", name:yp.name, carrier:yp.carrier, logService:yp.logService, fits:false, reason:"over 170 size"});
  else if(kg > yp.heavy.maxKg) add({id:"yupack", name:yp.name, carrier:yp.carrier, logService:yp.logService, fits:false, reason:"over 30 kg"});
  else {
    const heavy = kg > yp.maxKg;
    add({id:"yupack", name:yp.name, carrier:yp.carrier, logService:yp.logService, size:yp.sizes[ypSize],
      price:jpYuPackFare(f, t, ypSize) + (heavy ? yp.heavy.surcharge : 0) - off(yp.dropOff),
      note:heavy ? "重量ゆうパック +¥" + yp.heavy.surcharge + (dropOff ? "; post office counter only" : "") : ""});
  }

  /* 宅急便 */
  const ym = JP_RATES.yamato, ymRow = jpYamatoRow(f, t);
  const ymSize = jpSizeIndex(ym, sum, kg);
  if(ymSize < 0) add({id:"yamato", name:ym.name, carrier:ym.carrier, logService:ym.logService, fits:false, reason:kg > 30 ? "over 30 kg" : "over 200 size"});
  else add({id:"yamato", name:ym.name, carrier:ym.carrier, logService:ym.logService, size:ym.sizes[ymSize],
    price:ymRow[ymSize + 1] - off(ym.dropOff),
    note:dropOff ? "" : "¥" + ym.digital + " less with a digital label (デジタル割)"});

  /* 飛脚宅配便 */
  const sg = JP_RATES.sagawa, sgRow = jpSagawaRow(f, t);
  const sgSize = jpSizeIndex(sg, sum, kg);
  const okinawa = f === "沖縄県" || t === "沖縄県";
  if(sgSize < 0) add({id:"sagawa", name:sg.name, carrier:sg.carrier, logService:sg.logService, fits:false, reason:kg > 30 ? "over 30 kg" : "over 160 size"});
  else add({id:"sagawa", name:sg.name, carrier:sg.carrier, logService:sg.logService, size:sg.sizes[sgSize],
    price:sgRow[sgSize] - off(sg.dropOff), note:okinawa && f !== t ? "by air to Okinawa" : ""});

  /* 宅急便コンパクト (special box, fare + box) */
  if(jpFits(dims, ym.compactBoxCm))
    add({id:"compact", name:"宅急便コンパクト", carrier:ym.carrier, logService:ym.logService, size:"BOX",
      price:ymRow[0] + ym.compactBox - off(ym.dropOff), note:"incl. ¥" + ym.compactBox + " box"});

  /* Japan Post flat-rate items: post box or counter, same price either way */
  const sm = JP_RATES.small, d = jpSorted(dims);
  const yk = sm.yuPacket;
  if(sum <= yk.maxSum && d[0] <= yk.maxLong && d[2] <= yk.maxThick && kg <= yk.maxKg)
    add({id:"yupacket", name:"ゆうパケット", carrier:"Japan Post", logService:"Japan Post", size:"≤3 cm",
      price:yk.price, note:"post box OK; thinner items may cost less"});
  for(const [id, name] of [["letterPackLight","レターパックライト"], ["letterPackPlus","レターパックプラス"]]){
    const lp = sm[id];
    if(jpFits(dims, lp.maxCm) && kg <= lp.maxKg)
      add({id, name, carrier:"Japan Post", logService:"Japan Post", size:"A4",
        price:lp.price, note:id === "letterPackPlus" ? "envelope must close; handed over in person" : "post box OK"});
  }
  return out;
}

/* ---------- Japan → India (Japan Post international, 第2地帯 / zone 2) ----------
   Zone 2 prices in yen, tax not applicable. Two tables: the rates in force now, and the
   rates from 2027-02-01 (Japan time), when Japan Post's price rise starts. The estimate
   picks the table for today's date in Japan, so it switches on its own.
   Sources (read 2026-12-26):
   - Current: https://www.post.japanpost.jp/send/oversea/charge/list-ems/zone2_en.html,
     .../list-parcel/zone2_en.html, .../list-normal/zone2_en.html (small packets) and
     https://www.post.japanpost.jp/service/send/oversea/list/delivery/airpacket.html
     Zone 2 tables carry no 特別追加料金 (special surcharge) note.
   - From 2027-02-01: https://www.post.japanpost.jp/service/send/oversea/information/fee_revision_2027/charges.pdf
     (notice: .../fee_revision_2027/). The surcharge becomes 0 yen; EMS uses 1 kg steps.
   - India limits: https://www.post.japanpost.jp/cgi-kokusai/country.php?cid=101
     Parcels (air and surface) 20 kg, length 1.05 m, length + girth 2 m. EMS 30 kg, 1.5 m, 3 m.
     Small packet and Air Packet 2 kg, L+W+H 90 cm, longest side 60 cm. Registration is not
     offered for small packets to India; Air Packet includes 国際特定記録 tracking.
     SAL (economy air) is suspended for every country, so it isn't listed. */
const JP_INTL = {
  switchOn:"2027-02-01",
  countries:{ India:{zone:2, parcelMaxKg:20, emsMaxKg:30} },
  /* Per-weight-step prices. `steps` are upper limits in kg; `yen` is the price for each. */
  tables:{
    current:{
      ems:{
        steps:[0.5,0.6,0.7,0.8,0.9,1,1.25,1.5,1.75,2,2.5,3,3.5,4,4.5,5,5.5,6,
               7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30],
        yen:[1900,2150,2400,2650,2900,3150,3500,3850,4200,4550,5150,5750,6350,6950,7550,8150,8750,9350,
             10350,11350,12350,13350,14350,15350,16350,17350,18350,19350,20350,21350,22350,23350,
             24350,25350,26350,27350,28350,29350,30350,31350,32350,33350]
      },
      airParcel:{ perKg:[2500,3700,4900,6100,7300,8500,9700,10900,12100,13300,13950,14600,15250,15900,16550,
                         17200,17850,18500,19150,19800,20450,21100,21750,22400,23050,23700,24350,25000,25650,26300] },
      surfaceParcel:{ perKg:[2100,2600,3100,3600,4100,4600,5100,5600,6100,6600,7000,7400,7800,8200,8600,
                             9000,9400,9800,10200,10600,11000,11400,11800,12200,12600,13000,13400,13800,14200,14600] },
      /* Small packet and Air Packet: first 100 g, then each further 100 g, up to 2 kg. */
      smallPacket:{ first:380, per100g:120 },
      airPacket:{ first:750, per100g:120 }
    },
    from2027:{
      ems:{ perKg:[3800,5450,6900,8350,9800,11550,12850,14150,15450,16750,18600,19950,21300,22650,24000,
                   25350,26700,28050,29400,30750,32100,33450,34800,36150,37500,38850,40200,41550,42900,44250] },
      airParcel:{ perKg:[3420,4910,6210,7520,8820,10400,11570,12740,13910,15080,16740,17960,19170,20390,21600,
                         22820,24030,25250,26460,27680,28890,30110,31320,32540,33750,34970,36180,37400,38610,39830] },
      surfaceParcel:{ perKg:[2400,3150,3900,4650,5400,6150,6900,7650,8400,9150,9800,10450,11100,11750,12400,
                             13050,13700,14350,15000,15650,16300,16950,17600,18250,18900,19550,20200,20850,21500,22150] },
      smallPacket:{ first:680, per100g:150 },
      airPacket:{ first:1070, per100g:150 }
    }
  }
};

/* Today's date in Japan as YYYY-MM-DD (the price change follows Japan time). */
function jpTokyoDate(now = new Date()){
  return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}
/* Price for one weight in kg, or null when over the table. Weights round up to the next step. */
function jpIntlPrice(table, kg){
  if(table.first != null){
    const steps = Math.max(1, Math.ceil(Math.round(kg * 1000) / 100));
    return steps > 20 ? null : table.first + (steps - 1) * table.per100g;
  }
  if(table.perKg){
    const i = Math.max(1, Math.ceil(Math.round(kg * 1000) / 1000)) - 1;
    return i < table.perKg.length ? table.perKg[i] : null;
  }
  const i = table.steps.findIndex(limit => Math.round(kg * 1000) <= Math.round(limit * 1000));
  return i < 0 ? null : table.yen[i];
}

/* Every Japan Post option to a supported country for one parcel.
   dims = [L, W, H] cm, kg = weight, date = YYYY-MM-DD in Japan (defaults to today).
   Returns [{id, name, carrier, logService, price, next, fits, reason, note}] — `next` is the
   price under the 2027 table while the current one is still in force, so the change can be shown.
   Returns null when the country isn't covered. */
function jpIntlQuotes({country, dims, kg, date = jpTokyoDate()}){
  const c = JP_INTL.countries[country];
  if(!c) return null;
  const before = date < JP_INTL.switchOn;
  const now = JP_INTL.tables[before ? "current" : "from2027"], later = JP_INTL.tables.from2027;
  const d = jpSorted(dims), sum = d[0] + d[1] + d[2], lengthGirth = d[0] + 2 * (d[1] + d[2]);
  const out = [];
  const add = (id, name, logService, limit, note) => {
    const o = {id, name, carrier:"Japan Post", logService, fits:!limit, reason:limit || "", note:note || ""};
    if(!limit){
      o.price = jpIntlPrice(now[id], kg);
      if(before) o.next = jpIntlPrice(later[id], kg);
    }
    out.push(o);
  };
  const smallLimit = kg > 2 ? "over 2 kg" : sum > 90 ? "over 90 cm (L+W+H)" : d[0] > 60 ? "longest side over 60 cm" : "";
  const parcelLimit = kg > c.parcelMaxKg ? "over " + c.parcelMaxKg + " kg" : d[0] > 105 ? "longest side over 105 cm" : lengthGirth > 200 ? "length + girth over 200 cm" : "";
  const emsLimit = kg > c.emsMaxKg ? "over " + c.emsMaxKg + " kg" : d[0] > 150 ? "longest side over 150 cm" : lengthGirth > 300 ? "length + girth over 300 cm" : "";
  add("ems", "EMS", "Japan Post EMS", emsLimit, "fastest, tracked");
  add("airParcel", "国際小包 航空便", "Japan Post air parcel", parcelLimit, "tracked");
  add("surfaceParcel", "国際小包 船便", "Japan Post surface parcel", parcelLimit, "by sea, 1–3 months");
  add("airPacket", "国際エアパケット", "Japan Post Air Packet", smallLimit, "tracked; label printed online");
  add("smallPacket", "小形包装物 航空便", "Japan Post small packet (air)", smallLimit, "no tracking to India");
  return out;
}

if(typeof module !== "undefined") module.exports = {JP_RATES, jpQuotes, jpPrefKanji, jpYuPackFare, jpYamatoRow, jpSagawaRow,
  JP_INTL, jpIntlQuotes, jpIntlPrice, jpTokyoDate};
