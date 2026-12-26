const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const vm = require("node:vm");

// Only the prefecture list is needed from countries.js; the rest of that file builds forms.
const prefs = readFileSync(join(__dirname,"../js/countries.js"),"utf8").match(/^const JP_PREFS = .*;$/m)[0];
const env = vm.createContext({});
vm.runInContext(prefs, env);
vm.runInContext(readFileSync(join(__dirname,"../js/japan-rates.js"),"utf8"), env);
const run = code => vm.runInContext(code, env);
const R = run("JP_RATES");
const quotes = args => run(`jpQuotes(${JSON.stringify(args)})`);
const byId = (list, id) => list.find(q => q.id === id);

test("ゆうパック matches Japan Post's published fares", () => {
  const fare = (from, to, size) => run(`jpYuPackFare(${JSON.stringify(from)},${JSON.stringify(to)},${R.yupack.sizes.indexOf(size)})`);
  // 東京発 fare page
  assert.equal(fare("東京都","東京都",60), 840);
  assert.equal(fare("東京都","神奈川県",60), 970);
  assert.equal(fare("東京都","大阪府",80), 1440);
  assert.equal(fare("東京都","広島県",120), 2290);
  assert.equal(fare("東京都","福岡県",100), 2220);
  assert.equal(fare("東京都","北海道",140), 3220);
  assert.equal(fare("東京都","沖縄県",170), 5870);
  // 地帯表 is the same both ways
  const z = R.yupack.zones;
  z.forEach((row, a) => row.forEach((zone, b) => assert.equal(zone, z[b][a], `zone ${a}->${b}`)));
});

test("宅急便 matches Yamato's 2025-10 cash fare table", () => {
  const row = (from, to) => run(`jpYamatoRow(${JSON.stringify(from)},${JSON.stringify(to)})`);
  const col = size => R.yamato.sizes.indexOf(size) + 1;
  assert.equal(row("東京都","千葉県")[col(60)], 940);
  assert.equal(row("北海道","福岡県")[col(200)], 9770);
  assert.equal(row("青森県","大阪府")[col(160)], 3480);
  assert.equal(row("東京都","沖縄県")[col(120)], 3360);
  assert.equal(row("福岡県","沖縄県")[col(80)], 1940);
  assert.equal(row("沖縄県","沖縄県")[col(120)], 1850);
  assert.equal(row("北海道","沖縄県")[col(80)], 2950);
  assert.equal(row("東京都","広島県")[0], 760); // コンパクト column
  const m = R.yamato.matrix;
  m.forEach((r, a) => r.forEach((v, b) => {
    assert.equal(v, m[b][a], `Yamato ${a}->${b} is symmetric`);
    assert.ok(R.yamato.rows[v], `Yamato has a full row for ${v}`);
  }));
});

test("飛脚宅配便 matches Sagawa's regional fare pages", () => {
  const row = (from, to) => run(`jpSagawaRow(${JSON.stringify(from)},${JSON.stringify(to)})`);
  const col = size => R.sagawa.sizes.indexOf(size);
  assert.equal(row("東京都","神奈川県")[col(60)], 910);
  assert.equal(row("東京都","北海道")[col(160)], 2950);
  assert.equal(row("香川県","北海道")[col(140)], 3340);
  assert.equal(row("広島県","福岡県")[col(100)], 1520);
  assert.equal(row("沖縄県","北海道")[col(160)], 14740);
  assert.equal(row("東京都","沖縄県")[col(80)], 3520);
  const m = R.sagawa.matrix;
  m.forEach((r, a) => r.forEach((v, b) => {
    assert.equal(v, m[b][a], `Sagawa ${a}->${b} is symmetric`);
    assert.ok(R.sagawa.rows[v], `Sagawa has a full row for ${v}`);
  }));
});

test("every prefecture belongs to exactly one region for each carrier", () => {
  const prefs = run("JP_PREFS");
  assert.equal(prefs.length, 47);
  for(const groups of [R.yupack.areas, R.yamato.regions, R.sagawa.regions]){
    const all = Object.values(groups).flat();
    assert.equal(all.length, 47);
    for(const [, kanji] of prefs) assert.equal(all.filter(x => x === kanji).length, 1, kanji);
  }
  assert.equal(run('jpPrefKanji("Tokyo-to")'), "東京都");
  assert.equal(run('jpPrefKanji("Kyoto")'), "京都府");
  assert.equal(run('jpPrefKanji("埼玉県")'), "埼玉県");
});

test("a 100-size box from Saitama to Osaka compares pickup and drop-off", () => {
  const base = {from:"Saitama-ken", to:"Osaka-fu", dims:[40,30,25], kg:8};
  const pickup = quotes({...base, dropOff:false});
  assert.deepEqual([byId(pickup,"yupack").price, byId(pickup,"yamato").price, byId(pickup,"sagawa").price], [1780,1650,1630]);
  assert.ok(pickup.every(q => q.size === undefined || q.size === 100 || typeof q.size === "string"));
  const drop = quotes({...base, dropOff:true});
  assert.deepEqual([byId(drop,"yupack").price, byId(drop,"yamato").price, byId(drop,"sagawa").price], [1660,1550,1530]);
  assert.equal(byId(drop,"compact"), undefined);
});

test("weight moves Yamato and Sagawa up a size but not Japan Post", () => {
  const q = quotes({from:"Tokyo-to", to:"Tokyo-to", dims:[30,20,10], kg:6, dropOff:false});
  assert.equal(byId(q,"yupack").size, 60);
  assert.equal(byId(q,"yupack").price, 840);
  assert.equal(byId(q,"yamato").size, 100);
  assert.equal(byId(q,"sagawa").size, 100);
});

test("heavy and oversized parcels", () => {
  const heavy = quotes({from:"Tokyo-to", to:"Fukuoka-ken", dims:[50,40,40], kg:27, dropOff:false});
  assert.equal(byId(heavy,"yupack").price, 3220 + 620);        // 140 size, zone 4, 重量ゆうパック
  assert.equal(byId(heavy,"yamato").size, 180);                // 27 kg is over the 160 size's 25 kg
  assert.equal(byId(heavy,"sagawa").size, 160);
  const tooHeavy = quotes({from:"Tokyo-to", to:"Fukuoka-ken", dims:[50,40,40], kg:31, dropOff:false});
  assert.ok(["yupack","yamato","sagawa"].every(id => byId(tooHeavy,id).fits === false));
  const long = quotes({from:"Tokyo-to", to:"Tokyo-to", dims:[90,50,40], kg:10, dropOff:false});
  assert.equal(byId(long,"yupack").fits, false);
  assert.equal(byId(long,"yamato").size, 180);
  assert.equal(byId(long,"sagawa").fits, false);
});

test("small flat items show only when they fit", () => {
  const thin = quotes({from:"Tokyo-to", to:"Aichi-ken", dims:[30,22,2], kg:0.5, dropOff:true});
  assert.equal(byId(thin,"yupacket").price, 360);
  assert.equal(byId(thin,"letterPackLight").price, 430);
  assert.equal(byId(thin,"letterPackPlus").price, 600);
  assert.equal(byId(thin,"compact"), undefined);
  const book = quotes({from:"Tokyo-to", to:"Aichi-ken", dims:[24,19,4], kg:1, dropOff:true});
  assert.equal(byId(book,"compact").price, 650 + 70 - 100);   // Kanto→中部 compact, box, drop-off
  assert.equal(byId(book,"letterPackLight"), undefined);
  assert.equal(byId(book,"letterPackPlus").price, 600);
});

const intl = args => run(`jpIntlQuotes(${JSON.stringify(args)})`);

test("Japan → India prices match Japan Post's zone 2 tables before and after 1 Feb 2027", () => {
  const price = (table, id, kg) => run(`jpIntlPrice(JP_INTL.tables.${table}.${id}, ${kg})`);
  // Current tables (zone2_en pages and the Air Packet page)
  assert.equal(price("current","ems",0.5), 1900);
  assert.equal(price("current","ems",0.501), 2150);   // weight rounds up to the next step
  assert.equal(price("current","ems",6.5), 10350);
  assert.equal(price("current","ems",30), 33350);
  assert.equal(price("current","airParcel",20), 19800);
  assert.equal(price("current","surfaceParcel",10.2), 7000);
  assert.equal(price("current","smallPacket",2), 2660);
  assert.equal(price("current","airPacket",1.3), 2190);
  // New tables (fee_revision_2027/charges.pdf)
  assert.equal(price("from2027","ems",0.5), 3800);
  assert.equal(price("from2027","ems",20), 30750);
  assert.equal(price("from2027","airParcel",1), 3420);
  assert.equal(price("from2027","surfaceParcel",20), 15650);
  assert.equal(price("from2027","smallPacket",0.1), 680);
  assert.equal(price("from2027","airPacket",2), 3920);
});

test("the India estimate switches tables on 1 Feb 2027 in Japan time", () => {
  const box = {country:"India", dims:[30,20,10], kg:1};
  const before = byId(intl({...box, date:"2027-01-31"}), "ems");
  assert.equal(before.price, 3150);
  assert.equal(before.next, 3800);
  const after = byId(intl({...box, date:"2027-02-01"}), "ems");
  assert.equal(after.price, 3800);
  assert.equal(after.next, undefined);
  assert.equal(run('jpTokyoDate(new Date("2027-01-31T14:59:59Z"))'), "2027-01-31");
  assert.equal(run('jpTokyoDate(new Date("2027-01-31T15:00:00Z"))'), "2027-02-01");
});

test("India limits: parcels 20 kg, EMS 30 kg, small packets 2 kg and 90 cm", () => {
  const heavy = intl({country:"India", dims:[50,40,30], kg:25, date:"2026-12-26"});
  assert.equal(byId(heavy,"ems").fits, true);
  assert.equal(byId(heavy,"airParcel").reason, "over 20 kg");
  assert.equal(byId(heavy,"airPacket").reason, "over 2 kg");
  const long = intl({country:"India", dims:[110,10,10], kg:3, date:"2026-12-26"});
  assert.equal(byId(long,"airParcel").reason, "longest side over 105 cm");
  assert.equal(byId(long,"ems").fits, true);
  const wide = intl({country:"India", dims:[40,30,25], kg:1, date:"2026-12-26"});
  assert.equal(byId(wide,"smallPacket").reason, "over 90 cm (L+W+H)");
  assert.equal(byId(wide,"airParcel").price, 2500);
  assert.equal(intl({country:"Nepal", dims:[10,10,10], kg:1}), null);
});
