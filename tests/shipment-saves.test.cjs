const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const vm = require("node:vm");
const {webcrypto} = require("node:crypto");

function storage(){
  const values = new Map();
  return {
    setItem(key, value){ values.set(key, value); },
    getItem(key){ return values.get(key) ?? null; },
    removeItem(key){ values.delete(key); }
  };
}

function openApp({sessionStorage = storage(), localStorage = storage(), online = true} = {}){
  const elements = new Map();
  function element(id){
    if(!elements.has(id)) elements.set(id, {
      style:{}, options:[], value:"", checked:false, parentNode:{clientWidth:0},
      replaceChildren(...items){ this.options = items; },
      set innerHTML(markup){ this.markup = markup; this.options = []; },
      add(option){ this.options.push(option); option.remove = () => { this.options = this.options.filter(x => x !== option); }; },
      focus(){},
      addEventListener(name, handler){ this[name] = handler; }
    });
    return elements.get(id);
  }
  const env = vm.createContext({
    crypto:webcrypto, localStorage, sessionStorage, location:{hash:""}, console,
    document:{body:{classList:{add(){},remove(){}}}, getElementById:element, querySelector:element, querySelectorAll:()=>[], addEventListener(){}},
    window:{navigator:{locks:{request:(_, change) => change()}},addEventListener(){},scrollTo(){}},
    Option:class { constructor(text,value){ this.text = text; this.value = value; } }
  });
  const run = code => vm.runInContext(code, env);
  for(const file of ["config.js","countries.js","customs.js","address-book.js","japan-rates.js","app.js"]) run(readFileSync(join(__dirname,"../js",file),"utf8"));
  run(`online = ${online}; role = "operator"; session = {user_id:"u"};
    addresses = [{id:"a",name:"Test recipient"}];`);
  element("lgTo").value = "a";
  element("lgContents").value = "Books";
  element("lgStatus").value = "booked";
  element("shipmentEntry").open = true;
  return {env, element, run, confirm:() => element("addLog").onclick()};
}

test("lost acknowledgment, double tap and retry create one server row", async () => {
  const app = openApp();
  const rows = new Map(), ids = [];
  app.env.rest = async (path, opts) => {
    if(!opts) return [rows.get(path.match(/id=eq\.([^&]+)/)[1])];
    assert.match(opts.headers.Prefer,/resolution=ignore-duplicates/);
    const row = JSON.parse(opts.body);
    ids.push(row.id);
    if(rows.has(row.id)) return [];
    rows.set(row.id, row);
    throw Error("response lost");
  };
  await Promise.all([app.confirm(),app.confirm()]);
  assert.equal(ids.length,1);
  assert.equal(app.element("lgContents").value,"Books");
  assert.equal(app.element("shipmentEntry").open,true);
  assert.equal(app.element("addLog").textContent,"Retry save");
  await app.confirm();
  assert.deepEqual(ids,[ids[0],ids[0]]);
  assert.equal(rows.size,1);
  assert.equal(app.run("shipments.length"),1);
  assert.equal(app.element("shipmentEntry").open,false);
});

test("same-tab reload recovers an unconfirmed attempt", async () => {
  const sessionStorage = storage();
  const app = openApp({sessionStorage});
  app.env.rest = async () => { throw Error("connection lost"); };
  await app.confirm();
  const retryId = app.run("pendingShipment.row.id");
  const reopened = openApp({sessionStorage});
  reopened.element("lgContents").value = "";
  reopened.run("restorePendingShipment()");
  assert.equal(reopened.element("lgContents").value,"Books");
  reopened.env.rest = async (_,opts) => [JSON.parse(opts.body)];
  await reopened.confirm();
  assert.equal(reopened.run("shipments[0].id"), retryId);
  assert.equal(sessionStorage.getItem("tapal-pending-shipment:u"),null);
});

test("device write failures preserve shipment fields and missing tracking", async () => {
  const localStorage = storage(), write = localStorage.setItem;
  const fail = () => { throw Error("Storage full"); };
  const app = openApp({online:false,localStorage});
  localStorage.setItem = fail;
  await app.confirm();
  assert.equal(app.run("shipments.length"),0);
  assert.match(app.element("status").textContent,/Storage full/);
  assert.equal(app.element("shipmentEntry").open,true);
  assert.equal(app.element("lgContents").value,"Books");
  localStorage.setItem = write;
  await app.confirm();
  assert.equal(app.element("missingCount").textContent,"· 1 missing");
  const id = app.run("shipments[0].id");
  const field = {value:"TRACK123"};
  const event = {target:{dataset:{track:id}, closest:()=>({querySelector:()=>field,querySelectorAll:()=>[]})}};
  localStorage.setItem = fail;
  await app.element("logBody").click(event);
  assert.equal(app.run("shipments[0].consignment_no"),"");
  assert.equal(app.element("missingCount").textContent,"· 1 missing");
  assert.equal(field.value,"TRACK123");
  localStorage.setItem = write;
  await app.element("logBody").click(event);
  assert.equal(app.element("missingCount").textContent,"");
  const saved = JSON.parse(localStorage.getItem("parcel-label-data")).shipments;
  assert.equal(saved.length,1);
  assert.equal(saved[0].consignment_no,"TRACK123");
});

test("reload recognizes a committed confirmation before offering a retry", async () => {
  const sessionStorage = storage();
  const app = openApp({sessionStorage});
  let committed;
  app.env.rest = async (_,opts) => {
    committed = JSON.parse(opts.body);
    throw Error("response lost");
  };
  await app.confirm();
  const reopened = openApp({sessionStorage});
  reopened.env.fixtureRow = committed;
  reopened.run("shipments = [fixtureRow]; restorePendingShipment()");
  assert.equal(reopened.run("pendingShipment"),null);
  assert.equal(reopened.run("shipments.length"),1);
  assert.equal(sessionStorage.getItem("tapal-pending-shipment:u"),null);
});

test("a lost tracking acknowledgment accepts only the same stored number on retry", async () => {
  const app = openApp();
  app.run('shipments = [{id:"s1",status:"booked",consignment_no:null}]; renderLog()');
  let stored = null;
  app.env.rest = async (path,opts) => {
    if(!opts) return [{consignment_no:stored}];
    if(stored) return [];
    stored = JSON.parse(opts.body).consignment_no;
    throw Error("response lost");
  };
  const field = {value:"TRACK1"};
  const e = {target:{dataset:{track:"s1"},closest:()=>({querySelector:()=>field,querySelectorAll:()=>[]})}};
  await app.element("logBody").click(e);
  assert.equal(app.element("missingCount").textContent,"· 1 missing");
  field.value = "DIFFERENT";
  await app.element("logBody").click(e);
  assert.equal(app.element("missingCount").textContent,"· 1 missing");
  field.value = stored;
  await app.element("logBody").click(e);
  assert.equal(app.element("missingCount").textContent,"");
});

async function labelApp(){
  const localStorage = storage();
  localStorage.setItem("parcel-label-data",JSON.stringify({
    senders:[{id:"j",name:"Japan home",country:"Japan"},{id:"i",name:"India home",country:"India"}],
    addresses:[{id:"a",name:"Recipient A"},{id:"b",name:"Recipient B"}]
  }));
  const app = openApp({online:false,localStorage});
  await app.run("loadAll()");
  app.run("boot = () => {}"); // Start with the loaded device data.
  app.run(readFileSync(join(__dirname,"../js/labels.js"),"utf8"));
  app.element("shipmentEntry").open = false;
  app.element("size").value = "two";
  return app;
}

function pick(app, id, checked, own = false){
  app.element("homeTo").onchange({target:{value:id,checked,dataset:{own:String(own)}}});
}

test("new label has zero recipients and changing destination requires a new preview", async () => {
  const app = await labelApp();
  assert.equal(app.run("recipients().length"),0);
  assert.match(app.element("toSummary").textContent,/Choose recipients/);
  pick(app,"a",true);
  app.element("previewBtn").onclick();
  app.element("hideBtn").onclick();
  assert.match(app.element("recordPrepared").textContent,/Recipient A/);
  app.element("recordPrepared").onclick();
  assert.equal(app.element("lgTo").value,"a");
  pick(app,"a",false);
  pick(app,"i",true,true);
  assert.equal(app.element("recordPrepared").style.display,"none");
  assert.equal(app.element("shipmentEntry").open,false);
  assert.equal(app.element("lgTo").value,"");
  app.element("recordPrepared").onclick();
  assert.equal(app.element("shipmentEntry").open,false);
  app.element("previewBtn").onclick();
  app.element("hideBtn").onclick();
  assert.match(app.element("recordPrepared").textContent,/India home/);
  app.element("recordPrepared").onclick();
  assert.equal(app.element("lgTo").value,"sender:i");
  assert.equal(app.element("lgStatus").value,"booked");
  await app.confirm();
  assert.equal(app.element("missingCount").textContent,"· 1 missing");
});

test("bulk selection is explicit and a partial batch names its remaining destination", async () => {
  const app = await labelApp();
  app.element("selAll").onclick();
  app.element("previewBtn").onclick();
  assert.match(app.element("recordPrepared").textContent,/2 recipients/);
  app.element("recordPrepared").onclick();
  assert.equal(app.element("lgTo").value,"");
  app.element("lgTo").value = "b";
  await app.confirm();
  assert.match(app.element("recordPrepared").textContent,/Recipient A/);
  app.element("previewBtn").onclick();
  app.element("recordPrepared").onclick();
  assert.equal(app.element("lgTo").value,"a");
  app.element("selNone").onclick();
  assert.equal(app.element("recordPrepared").style.display,"none");
});

test("History defaults to booked and preserves an explicit packed choice for that entry", async () => {
  const doc = readFileSync(join(__dirname,"../index.html"),"utf8");
  assert.match(doc,/<select id="lgStatus"><option selected>booked<\/option>/);
  const app = await labelApp();
  app.element("lgTo").value = "a";
  app.element("lgStatus").value = "packed";
  await app.confirm();
  assert.equal(app.run("shipments[0].status"),"packed");
  assert.equal(app.element("missingCount").textContent,"");
  assert.equal(app.element("lgStatus").value,"booked");
  app.element("lgTo").value = "b";
  await app.confirm();
  assert.equal(app.run("shipments[0].status"),"booked");
  assert.equal(app.element("missingCount").textContent,"· 1 missing");
});

test("changing the sender or contents also clears a print-prefilled destination", async () => {
  const app = await labelApp();
  app.env.setTimeout = () => {};
  pick(app,"b",true);
  const print = app.element("printBtn");
  print.onclick();
  assert.equal(app.element("lgTo").value,"b");
  app.element("homeFrom").onchange({target:{value:"i"}});
  assert.equal(app.element("recordPrepared").style.display,"none");
  assert.equal(app.element("lgTo").value,"");
  print.onclick();
  app.element("contents").value = "New contents";
  app.element("contents").input();
  assert.equal(app.element("recordPrepared").style.display,"none");
  assert.equal(app.element("lgTo").value,"");
});

test("booking date uses the local calendar and refreshes when the next form opens", async () => {
  const app = await labelApp();
  app.run(`Date = class extends Date {
    constructor(){ super(2026, 0, 1, 7); }
  }`);
  app.element("shipmentEntry").open = true;
  app.element("shipmentEntry").toggle();
  assert.equal(app.element("lgDate").value,"2026-01-01");
  app.element("cancelShipment").onclick();
  app.run(`Date = class extends globalThis.Date {
    constructor(){ super(); this.setDate(2); }
  }`);
  pick(app,"a",true);
  app.element("previewBtn").onclick();
  app.element("recordPrepared").onclick();
  assert.equal(app.element("lgDate").value,"2026-01-02");
});

test("Japan and India postage keeps its service, currency and amount after device reload", async () => {
  const app = await labelApp();
  const history = app.element("shipmentEntry");
  history.open = true;
  history.toggle();
  assert.equal(app.element("lgService").value,"Japan Post");
  assert.ok(app.element("lgService").options.some(o => o.value === "Yamato Transport"));
  assert.equal(app.element("lgCurrency").value,"JPY");
  app.element("lgTo").value = "a";
  app.element("lgService").value = "Yamato Transport";
  app.element("lgCost").value = "1250";
  await app.confirm();

  app.element("homeFrom").onchange({target:{value:"i"}});
  pick(app,"b",true);
  app.element("previewBtn").onclick();
  app.element("recordPrepared").onclick();
  assert.equal(app.element("lgService").value,"Speed Post");
  assert.equal(app.element("lgCurrency").value,"INR");
  app.element("lgCost").value = "75.50";
  await app.confirm();
  await app.run("loadAll()");
  const rows = JSON.parse(app.run("JSON.stringify(shipments)"));
  assert.deepEqual(rows.map(s => [s.service,s.cost_currency,s.cost]), [
    ["Speed Post","INR",75.5],["Yamato Transport","JPY",1250]
  ]);
  assert.match(app.element("logBody").markup,/JPY 1250/);
  assert.match(app.element("logBody").markup,/INR 75.5/);
});

test("legacy costs remain readable and zero differs from an omitted cost", async () => {
  const app = await labelApp();
  app.run('shipments = [{id:"old",cost:500},{id:"blank",cost:null}]; renderLog()');
  assert.match(app.element("logBody").markup,/500 \(currency unrecorded\)/);
  assert.equal(app.element("logBody").markup.match(/Cost ·/g).length,1);
  app.element("shipmentEntry").open = true;
  app.element("shipmentEntry").toggle();
  app.element("lgTo").value = "a";
  app.element("lgCost").value = "0";
  app.element("lgCurrency").value = "";
  await app.confirm();
  assert.equal(app.run("shipments.length"),2);
  app.element("lgCurrency").value = "INR";
  await app.confirm();
  assert.match(app.element("logBody").markup,/INR 0/);
});

test("retry retains the submitted currency, date and carrier even on a different sender", async () => {
  const sessionStorage = storage(), first = openApp({sessionStorage});
  first.element("lgCurrency").value = "JPY";
  first.element("lgCost").value = "900";
  first.element("lgService").value = "Yamato Transport";
  first.element("lgDate").value = "2026-01-01";
  let submitted;
  first.env.rest = async (_,opts) => { submitted = JSON.parse(opts.body); throw Error("offline"); };
  await first.confirm();

  const retry = openApp({sessionStorage});
  retry.run('senders = [{id:"i",country:"India"}]; activeSenderId = "i"; restorePendingShipment()');
  assert.equal(retry.element("lgDate").value,"2026-01-01");
  assert.equal(retry.element("lgCurrency").value,"JPY");
  assert.equal(retry.element("lgService").value,"Yamato Transport");
  assert.ok(retry.element("lgService").options.some(o => o.value === "Yamato Transport"));
  retry.env.rest = async (_,opts) => {
    assert.deepEqual(JSON.parse(opts.body),submitted);
    return [submitted];
  };
  await retry.confirm();
  assert.equal(retry.run("shipments[0].cost_currency"),"JPY");
});

test("preview counter follows the visible sheet and reaches the last slip on a tall phone", async () => {
  const app = await labelApp();
  const scroller = app.element("sheets");
  Object.assign(scroller, {scrollTop:0, clientHeight:800, scrollHeight:1600});
  app.element("previewHeading").getBoundingClientRect = () => ({bottom:42});
  app.element(".bar").getBoundingClientRect = () => ({top:739});
  app.element("scalerInner").children = [528, 1021, 1514].map(bottom => ({
    getBoundingClientRect:() => ({bottom:bottom - scroller.scrollTop})
  }));
  for(const [scrollTop, expected] of [[0,1], [80,1], [250,2], [799.5,3], [250,2], [0,1]]){
    scroller.scrollTop = scrollTop;
    scroller.scroll();
    assert.equal(app.element("pageNumber").textContent, expected + " of 3");
  }
  // Two sheets can nearly fit together in a very tall viewport.
  scroller.clientHeight = 1000;
  scroller.scrollHeight = 1108;
  app.element("scalerInner").children.pop();
  scroller.scrollTop = 108;
  scroller.scroll();
  assert.equal(app.element("pageNumber").textContent, "2 of 2");
});

test("stale tabs preserve each other's shipments and address edits", async () => {
  const localStorage = storage();
  const a = openApp({online:false,localStorage}), b = openApp({online:false,localStorage});
  await a.confirm();
  await b.run('saveDeviceAddress("addresses", {id:"second",name:"New address"}, false)');
  await b.confirm();
  const saved = JSON.parse(localStorage.getItem("parcel-label-data"));
  assert.equal(new Set(saved.shipments.map(row => row.id)).size,2);
  assert.equal(saved.addresses[0].id,"second");
});

test("a failed device address write preserves the form and retries only once", async () => {
  const localStorage = storage(), write = localStorage.setItem;
  const app = openApp({online:false,localStorage});
  app.run('readForm = () => ({name:"Retry recipient",country:"India",pin:"400001"}); closeAddrModal = () => {};');
  localStorage.setItem = () => { throw Error("Storage full"); };
  await app.element("saveAddr").onclick();
  assert.match(app.element("rNote").textContent,/Storage full/);
  assert.equal(app.run('addresses.some(a => a.name === "Retry recipient")'),false);
  localStorage.setItem = write;
  await Promise.all([app.element("saveAddr").onclick(),app.element("saveAddr").onclick()]);
  assert.equal(JSON.parse(localStorage.getItem("parcel-label-data")).addresses.length,1);
});

test("reopening a partial prepared batch restores only outstanding destinations", async () => {
  const first = await labelApp();
  first.element("selAll").onclick();
  first.element("contents").value = "Books";
  first.element("previewBtn").onclick();
  first.element("recordPrepared").onclick();
  first.element("lgTo").value = "a";
  await first.confirm();
  const reopen = openApp({online:false,localStorage:first.env.localStorage});
  await reopen.run("loadAll()");
  assert.match(reopen.element("recordPrepared").textContent,/Recipient B/);
  reopen.element("recordPrepared").onclick();
  assert.equal(reopen.element("lgTo").value,"b");
  assert.equal(reopen.element("lgContents").value,"Books");
  reopen.element("lgCn").value = "CANCELED";
  reopen.element("lgUntracked").checked = true;
  reopen.element("cancelShipment").onclick();
  for(const id of ["lgTo","lgCn","lgContents","lgCost"]) assert.equal(reopen.element(id).value,"");
  assert.equal(reopen.element("lgUntracked").checked,false);
  assert.equal(reopen.element("lgCn").disabled,false);
  const other = openApp({online:false,localStorage:first.env.localStorage});
  other.run('session = {user_id:"another"}');
  await other.run("loadAll()");
  assert.equal(other.run("preparedParcels.length"),0);
});

test("booking a packed cloud row recovers after a lost acknowledgment", async () => {
  const app = openApp();
  app.run('shipments = [{id:"p",status:"packed",consignment_no:""}]');
  const row = {id:"p",status:"packed",consignment_no:""};
  const actions = [];
  app.env.rest = async (path, opts) => {
    if(!opts) return [row];
    actions.push(opts.method);
    assert.match(path,/status=eq.packed/);
    if(row.status !== "packed") return [];
    Object.assign(row,JSON.parse(opts.body));
    throw Error("Response lost");
  };
  const event = {target:{dataset:{book:"p"}}};
  await app.element("logBody").click(event);
  await app.element("logBody").click(event);
  assert.deepEqual(actions,["PATCH","PATCH"]);
  assert.equal(app.run("shipments.length"),1);
  assert.equal(app.run("shipments[0].status"),"booked");
  assert.equal(app.element("missingCount").textContent,"· 1 missing");
});

test("Retry restores online History atomically and keeps device parcels after a failed retry", async () => {
  const data = storage();
  data.setItem("parcel-label-data",JSON.stringify({shipments:[{id:"local",recipient:"Device parcel"}]}));
  const app = openApp({online:false,localStorage:data});
  const original = data.getItem("parcel-label-data");
  app.env.document.querySelector = selector => selector.includes(".modal.open") ? null : app.element(selector);
  app.run("ensureSession = async () => session");
  let fail = "settings", probes = 0;
  app.env.rest = async path => {
    if(path.startsWith("tapal_settings")){
      probes++;
      if(fail === "settings") throw Error("offline");
    }
    if(path.startsWith("rpc/")) return "operator";
    if(path.startsWith("tapal_shipments")){
      if(fail === "history") throw Error("busy");
      return [{id:"cloud",recipient:"Cloud parcel"}];
    }
    return [];
  };
  app.element("shipmentEntry").open = false;
  await app.run("boot()");
  assert.equal(app.element("retryLoad").style.display,"");
  assert.equal(app.run("shipments[0].id"),"local");
  fail = "history";
  await app.element("retryLoad").onclick();
  assert.equal(app.run("online"),false);
  assert.equal(app.run("shipments[0].id"),"local");
  fail = "";
  await Promise.all([app.element("retryLoad").onclick(),app.element("retryLoad").onclick()]);
  assert.equal(probes,3);
  assert.equal(app.element("retryLoad").style.display,"none");
  assert.equal(app.run("online"),true);
  assert.equal(app.run("shipments[0].id"),"cloud");
  assert.match(app.element("deviceHistoryRows").markup,/Device parcel/);
  assert.equal(data.getItem("parcel-label-data"),original);
});

test("customs worksheets follow the sender's postal service and clear when the parcel changes", () => {
  const app = openApp();
  app.run('updateCustoms({id:"in",country:"India"}, [{id:"jp",name:"Recipient",country:"Japan"}])');
  assert.equal(app.element("customsCurrency").value,"INR");
  assert.match(app.element("customsService").href,/indiapost/);
  app.element("includeCustoms").checked = true;
  const input = value => ({value, valueAsNumber:Number(value), validity:{valid:true}});
  app.element("customsItems").children = [{querySelectorAll:()=>[input("Cotton & silk"),input("3"),input("11.75")]}];
  const sheet = app.run('customsSheets({id:"in",country:"India"},{id:"jp",country:"Japan"})');
  assert.match(sheet,/INR 35.25/);
  assert.match(sheet,/Cotton &amp; silk/);
  app.run('updateCustoms({id:"in",country:"India"}, [{id:"in2",country:"India"}])');
  assert.equal(app.element("customsOptions").hidden,true);
  assert.equal(app.element("includeCustoms").checked,false);
  assert.equal(app.run("customsSheets({}, {})"),"");
});

test("History offers a barcode only for an encodable saved tracking number", async () => {
  const app = await labelApp();
  app.run('shipments = ["001a/JP", "", UNTRACKED, "日本", "x".repeat(49)].map((consignment_no,i) => ({id:String(i),status:"booked",consignment_no})); renderLog()');
  assert.deepEqual(app.element("logBody").markup.match(/data-barcode="[^"]*"/g),['data-barcode="0"']);
  // Start B (104), 'A' (33), checksum (34), stop (106).
  assert.equal(app.run('consignmentBars("A")'),"211214"+"111323"+"131123"+"2331112");
});

test("Japanese address labels preserve both scripts and allow clearing romaji", async () => {
  const app = await labelApp();
  const lines = app.run(`addrLines({country:"Japan", state:"Saitama-ken", city:"上尾市",
    pin:"362-0001", address_romaji:"Ageo-shi, Saitama-ken"}, {country:true})`);
  assert.deepEqual(Array.from(lines), ["〒 362-0001", "埼玉県, 上尾市", "Ageo-shi, Saitama-ken", "JAPAN"]);
  assert.equal(app.run('toRec({country:"Japan", romaji:""}, {address_romaji:"Ageo"}).address_romaji'), null);
  assert.equal(app.run('Object.hasOwn(toRec({country:"India"}), "address_romaji")'), false);
});

test("CSV round trips multiline bilingual records and skips duplicates", async () => {
  const app = await labelApp();
  app.run(`const sourceRow = {name:'A, "B"',phone:'+81 123',addr:'上尾市\\nRoom 02',country:'Japan',pin:'362-0001',address_romaji:'Ageo'};
    const csv = [csvFields,recipientCells(sourceRow)].map(row => row.map(encodeCell).join(",")).join("\\r\\n");
    const imported = parseRecipientCSV(csv);`);
  assert.equal(app.run("imported[0].line"), "上尾市\nRoom 02");
  assert.equal(app.run("imported[0].phone"), "+81 123");
  assert.equal(app.run("newRecipients([sourceRow],imported).length"), 0);
  assert.throws(() => app.run('parseRecipientCSV(csv + String.fromCharCode(34))'));
});

test("archived device recipients survive reload and restore under the same ID", async () => {
  const app = await labelApp();
  await app.run('changeArchive("a",true)');
  await app.run("loadAll()");
  assert.equal(app.run('addresses.some(a => a.id === "a")'), false);
  assert.equal(app.run('archivedRecipients[0].id'), "a");
  await app.run('changeArchive("a",false)');
  await app.run("loadAll()");
  assert.equal(app.run('addresses.filter(a => a.id === "a").length'), 1);
  assert.equal(app.run('archivedRecipients.length'), 0);
});

test("estimate selection opens the chosen recipient's editable INR shipment", async () => {
  const app = await labelApp();
  app.run('closeShipmentEntry(); activeSenderId = "i"; ui.a = {sel:true}; sui.j = {sel:true}; renderCosts()');
  const click = index => app.element("costOut").click({target:{dataset:{estimate:String(index)}}});
  const ems = app.run('estimateOptions.findIndex(x => x.service === "Speed Post EMS" && x.key === "sender:j")');
  assert.ok(ems >= 0);
  click(ems);
  assert.equal(app.element("lgTo").value,"sender:j");
  assert.equal(app.element("lgService").value,"Speed Post EMS");
  assert.equal(app.element("lgCurrency").value,"INR");
  assert.equal(app.element("lgCost").value,"1310");
  app.element("lgCost").value = "1299";
  click(0);
  assert.equal(app.element("lgCost").value,"1299");
  await app.element("addLog").onclick();
  assert.equal(app.run("shipments[0].cost"),1299);
  assert.equal(app.run("shipments[0].service"),"Speed Post EMS");
});

test("Japan sender compares Japan Post, Yamato and Sagawa in yen and fills a JPY shipment", async () => {
  const app = await labelApp();
  app.run(`closeShipmentEntry(); senders[0].state = "Saitama-ken"; activeSenderId = "j";
    addresses[0].country = "Japan"; addresses[0].state = "Osaka-fu"; ui.a = {sel:true}; renderCosts()`);
  assert.match(app.element("costOut").markup,/Enter the box size/);
  assert.equal(app.element("jpEstOpts").hidden,false);
  assert.equal(app.element("estHintIn").hidden,true);
  app.element("estL").value = "40"; app.element("estW").value = "30"; app.element("estH").value = "25";
  app.element("estWeight").value = "8"; app.element("jpHandover").value = "dropoff";
  app.run("renderCosts()");
  const table = app.element("costOut").markup;
  assert.match(table,/Sagawa 飛脚宅配便/);
  assert.match(table,/class="best">¥1,530/);
  const sagawa = app.run('estimateOptions.findIndex(x => x.service === "Sagawa Express")');
  assert.ok(sagawa >= 0);
  app.element("costOut").click({target:{dataset:{estimate:String(sagawa)}}});
  assert.equal(app.element("lgService").value,"Sagawa Express");
  assert.equal(app.element("lgCurrency").value,"JPY");
  assert.equal(app.element("lgCost").value,"1530");
});

test("History shows carrier results and recovers from unavailable tracking without changing the shipment", async t => {
  const {handler} = require("../netlify/functions/parcel-status.js");
  const app = openApp();
  app.run('Object.assign(session,{access_token:"fictional-session",expires_at:Date.now()/1000+3600}); shipments=[{id:"p",status:"booked",consignment_no:"TEST123JP"}]');
  const before = app.run("JSON.stringify(shipments)");
  const priorKey = process.env.EASYPOST_API_KEY;
  delete process.env.EASYPOST_API_KEY;
  t.after(() => {
    if(priorKey === undefined) delete process.env.EASYPOST_API_KEY;
    else process.env.EASYPOST_API_KEY = priorKey;
  });
  let available = false, calls = 0;
  t.mock.method(global,"fetch",async (url,options) => {
    if(url.endsWith("/rpc/tapal_my_role")){
      assert.equal(options.headers.authorization,"Bearer fictional-session");
      return Response.json("operator");
    }
    assert.equal(url,"https://api.easypost.com/v2/trackers");
    assert.equal(JSON.parse(options.body).tracker.tracking_code,"TEST123JP");
    calls++;
    return available ? Response.json({tracking_code:"TEST123JP",carrier:"Example Post",status:"in_transit"}) : new Response(null,{status:503});
  });
  app.env.fetch = async (url,options) => {
    assert.equal(url,"/.netlify/functions/parcel-status");
    const result = await handler({httpMethod:options.method,body:options.body,headers:{authorization:options.headers.Authorization}});
    return new Response(result.body,{status:result.statusCode,headers:result.headers});
  };
  app.element("trackingCode").value = " TEST123JP ";
  async function submit(){
    await app.element("trackingLookup").onsubmit({preventDefault(){}});
    return app.element("trackingResult").textContent;
  }
  assert.equal(await submit(),"Live tracking has not been configured.");
  assert.equal(calls,0);
  process.env.EASYPOST_API_KEY = "fixture-key";
  assert.match(await submit(),/provider unavailable/i);
  available = true;
  assert.equal(await submit(),"TEST123JP · Example Post · in transit");
  app.run("online=false");
  assert.match(await submit(),/Sign in online/);
  assert.equal(calls,2);
  assert.equal(app.run("JSON.stringify(shipments)"),before);
});

test("viewers load every member's senders; writers load only their own", async () => {
  for(const [who, expected] of [["viewer", false], ["operator", true]]){
    const app = openApp();
    const paths = [];
    app.env.rest = async path => { paths.push(path); return []; };
    app.run(`role = "${who}"; online = false;`); // the first load runs before online is set
    await app.run("loadAll(true)");
    const senderQuery = paths.find(p => p.startsWith("tapal_senders"));
    assert.equal(senderQuery.includes("user_id=eq.u"), expected, who);
  }
});

test("address form problems are reported inside the address window", async () => {
  const app = openApp({online:false});
  app.run('readForm = () => ({name:"",country:"India",pin:""}); closeAddrModal = () => {};');
  await app.element("saveAddr").onclick();
  assert.match(app.element("rNote").textContent,/recipient name/);
  app.run('readForm = () => ({name:"Meena",country:"India",pin:"123"});');
  await app.element("saveAddr").onclick();
  assert.match(app.element("rNote").textContent,/PIN code should look like/);
  assert.equal(app.element("status").textContent || "","");
});

test("server and network failures read as sentences; app messages pass through", () => {
  const app = openApp();
  const say = (message, status) => app.env.friendlyError(Object.assign(Error(message), status ? {status} : {}));
  const quiet = app.env.console.error;
  app.env.console.error = () => {};
  try{
    assert.match(say("TypeError: Failed to fetch"),/Couldn't reach the server/);
    assert.match(say('{"code":"42501","message":"permission denied"}', 403),/role can't/);
    assert.match(say('{"code":"23505","details":null}', 409),/already exists/);
    assert.match(say('{"code":"PGRST204"}', 400),/error 400/);
    assert.equal(say("Storage full"),"Storage full");
  }finally{ app.env.console.error = quiet; }
});

test("a district named like its town prints once", () => {
  const app = openApp();
  const lines = a => app.env.addrLines({country:"India", addr:"12 Gandhi Street", pin:"600017", state:"Tamil Nadu", ...a});
  assert.ok(lines({city:"Chennai", district:"chennai "}).includes("Chennai"));
  assert.ok(lines({city:"Gurugram", district:"Gurgaon"}).includes("Gurugram, Gurgaon"));
});

test("unused label slots are marked blank so they print no stripe", async () => {
  const app = await labelApp();
  const html = app.env.buildSheets("four", ['<div class="label">A</div>']);
  assert.equal((html.match(/label blank/g) || []).length, 3);
});

test("Japan sender sees Japan Post prices to India, the 2027 rise, and a JPY estimate", async () => {
  const app = await labelApp();
  // No prefecture needed when every recipient is abroad.
  app.run(`closeShipmentEntry(); senders[0].state = ""; activeSenderId = "j"; ui.a = {sel:true};
    jpTokyoDate = () => "2027-01-20"; renderCosts()`);
  app.element("estL").value = "30"; app.element("estW").value = "20"; app.element("estH").value = "10";
  app.element("estWeight").value = "1";
  app.run("renderCosts()");
  let table = app.element("costOut").markup;
  assert.match(table,/India · Japan Post/);
  assert.match(table,/Japan Post EMS/);
  assert.match(table,/¥3,150/);
  assert.match(table,/¥3,800 from 1 Feb 2027/);
  assert.match(table,/class="best">¥1,460/);        // small packet is cheapest at 1 kg
  assert.doesNotMatch(table,/Yamato/);
  app.run('jpTokyoDate = () => "2027-02-01"; renderCosts()');
  table = app.element("costOut").markup;
  assert.match(table,/¥3,800/);
  assert.doesNotMatch(table,/from 1 Feb 2027/);
  const ems = app.run('estimateOptions.findIndex(x => x.service === "Japan Post EMS")');
  app.element("costOut").click({target:{dataset:{estimate:String(ems)}}});
  assert.equal(app.element("lgService").value,"Japan Post EMS");
  assert.equal(app.element("lgCurrency").value,"JPY");
  assert.equal(app.element("lgCost").value,"3800");
});

test("address book lists recently sent recipients first and filters by search", async () => {
  const app = await labelApp();
  app.run(`shipments = [{id:"s1", address_id:"b", recipient:"Recipient B", booked_on:"2026-12-20"}]; render()`);
  let list = app.element("list").markup;
  assert.ok(list.indexOf("Recipient B") < list.indexOf("Recipient A"), "B was sent to, so it comes first");
  assert.match(list,/Last sent 20 Dec 2026/);
  assert.match(list,/data-copy="a"/);
  assert.match(app.element("homeTo").markup,/value="b"[\s\S]*value="a"/);
  app.element("bookSearch").value = "recipient a";
  app.run("render()");
  list = app.element("list").markup;
  assert.match(list,/Recipient A/);
  assert.doesNotMatch(list,/Recipient B/);
  app.element("bookSearch").value = "nobody";
  app.run("render()");
  assert.match(app.element("list").markup,/No recipients match “nobody”/);
});

test("device shipments without an address link still count by recipient name", async () => {
  const app = await labelApp();
  app.run(`shipments = [{id:"s1", address_id:null, recipient:"recipient a", booked_on:"2026-11-02"}]`);
  assert.deepEqual(Array.from(app.run("byRecent(addresses).map(a => a.id)")), ["a","b"]);
  assert.equal(app.run('lastSent(addresses.find(a => a.id === "a"), lastSentMap())'), "2026-11-02");
});

test("the Home recipient search appears for long lists and keeps ticked recipients visible", async () => {
  const app = await labelApp();
  app.run(`for(let i = 0; i < 8; i++) addresses.push({id:"x" + i, name:"Extra " + i, city:i === 3 ? "Kochi" : "Pune"}); ui.a = {sel:true}; renderHome()`);
  assert.equal(app.element("toSearch").hidden, false);
  app.element("toSearch").value = "kochi";
  app.run("renderHome()");
  const markup = app.element("homeTo").markup;
  assert.match(markup,/<label class="opt"><input[^>]*value="x3"/);
  assert.match(markup,/<label class="opt" hidden><input[^>]*value="x4"/);
  assert.match(markup,/<label class="opt"><input[^>]*value="a"[^>]*checked/);
});

test("each recipient can have its own contents line on the label and in History", async () => {
  const app = await labelApp();
  pick(app, "a", true); pick(app, "b", true);
  app.element("contents").value = "Snacks";
  assert.match(app.element("recipientOptions").markup,/class="rcontents"/);
  app.element("recipientOptions").input({target:{value:"Books", classList:{contains:c => c === "rcontents"}, closest:() => ({dataset:{id:"b", own:"false"}})}});
  assert.match(app.run('labelHTML(addresses.find(a => a.id === "b"), false)'),/class="contents">Books</);
  assert.match(app.run('labelHTML(addresses.find(a => a.id === "a"), false)'),/class="contents">Snacks</);
  app.run("rememberPreparedParcels()");
  assert.deepEqual(Array.from(app.run("preparedParcels.map(p => p.contents)")), ["Snacks","Books"]);
  app.element("recordPrepared").onclick();
  app.element("lgTo").value = "b";
  app.element("lgTo").change();
  assert.equal(app.element("lgContents").value, "Books");
  app.element("lgContents").value = "Books and a letter";
  app.element("lgTo").value = "a";
  app.element("lgTo").change();
  assert.equal(app.element("lgContents").value, "Books and a letter", "hand edits are kept");
});

test("a single recipient has no separate contents box", async () => {
  const app = await labelApp();
  pick(app, "a", true);
  assert.doesNotMatch(app.element("recipientOptions").markup,/rcontents/);
});

test("label size and the inside slip are remembered on this device", () => {
  const localStorage = storage();
  const first = openApp({localStorage});
  first.element("size").value = "four";
  first.element("optInside").checked = false;
  first.element("size").change();
  assert.deepEqual(JSON.parse(localStorage.getItem("tapal-label-options")), {size:"four", inside:false});
  const second = openApp({localStorage});
  assert.equal(second.element("size").value, "four");
  assert.equal(second.element("optInside").checked, false);
});

test("returning to the tab reloads shared data, but never under unfinished work", async () => {
  const app = openApp();
  let loads = 0;
  app.run(`document.visibilityState = "visible"; document.querySelector = () => null; document.body.classList.contains = () => false;
    ensureSession = async () => true; lastLoad = 0;`);
  app.env.loadAll = async (server, refresh) => { assert.equal(refresh, true); loads++; app.run("lastLoad = Date.now()"); };
  app.element("shipmentEntry").open = true;
  await app.run("refreshOnReturn()");
  assert.equal(loads, 0, "an open shipment entry blocks the reload");
  app.element("shipmentEntry").open = false;
  await app.run("refreshOnReturn()");
  assert.equal(loads, 1);
  await app.run("refreshOnReturn()");
  assert.equal(loads, 1, "a second return within 30 seconds doesn't reload again");
  app.run("lastLoad = 0; online = false");
  await app.run("refreshOnReturn()");
  assert.equal(loads, 1, "device-only mode has nothing to reload");
});
