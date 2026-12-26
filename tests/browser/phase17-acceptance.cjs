// Run with Playwright available. CHROMIUM_PATH optionally selects an installed browser.
// SHOTS_DIR optionally saves screenshots of each checked screen.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");

const senders = [
  {id:"s1",user_id:"me",name:"Owner",label:"Bengaluru home",line:"Flat 4B\nVarthur Road",city:"Bengaluru",state:"Karnataka",pin:"560087",country:"India"}
];
const names = ["Arjun Rao","Bina Shah","Chitra Menon","Dev Patel","Esha Gupta","Farhan Ali","Gita Nair","Hari Kumar","Isha Verma"];
const recipients = names.map((name, i) => ({
  id:"r" + i, name, line:(i + 1) + " Main Road", city:i === 6 ? "Kochi" : "Pune", state:i === 6 ? "Kerala" : "Maharashtra",
  pin:i === 6 ? "682001" : "411001", phone:"98450" + String(10000 + i), country:"India", archived:false
}));
const shipments = [{id:"h1", address_id:"r7", recipient:"Hari Kumar", booked_on:"2026-12-18", status:"delivered", service:"Speed Post"}];

async function shot(page, name){
  if(process.env.SHOTS_DIR) await page.screenshot({path:path.join(process.env.SHOTS_DIR, name + ".png"), fullPage:true});
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const context = await browser.newContext({viewport:{width:1100,height:900}});
    await context.grantPermissions(["clipboard-read","clipboard-write"], {origin:"https://tapal.test"});
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    let addressReads = 0;
    await page.route("**/*", async route => {
      const req = route.request(), url = new URL(req.url());
      if(url.origin === "https://tapal.test") return route.fulfill({path:path.join(root,url.pathname === "/" ? "index.html" : url.pathname)});
      if(!url.pathname.startsWith("/rest/v1/")) return route.abort();
      const table = url.pathname.slice("/rest/v1/".length);
      if(table === "rpc/tapal_my_role") return route.fulfill({json:"operator"});
      if(table === "tapal_senders") return route.fulfill({json:senders});
      if(table === "tapal_addresses"){ addressReads++; return route.fulfill({json:recipients}); }
      if(table === "tapal_shipments") return route.fulfill({json:shipments});
      if(table === "tapal_settings") return route.fulfill({json:[]});
      return route.abort();
    });
    await page.addInitScript(() => localStorage.setItem("tapal-session",JSON.stringify({
      user_id:"me",email:"sample@example.test",access_token:"fixture",expires_at:Date.now()/1000+3600
    })));
    await page.goto("https://tapal.test/");
    await page.locator("#connTxt", {hasText:"Synced"}).waitFor();

    // 1. Address book: recently sent first, search, copy.
    await page.locator('[data-tab="book"]').click();
    assert.equal(await page.locator("#list .entry .who").first().innerText(), "Hari Kumar");
    assert.match(await page.locator("#list .entry").first().innerText(), /Last sent 18 Dec 2026/);
    await page.fill("#bookSearch", "kochi");
    assert.equal(await page.locator("#list .entry").count(), 1);
    assert.equal(await page.locator("#list .entry .who").innerText(), "Gita Nair");
    await page.locator('#list [data-copy="r6"]').click();
    await page.locator('#list [data-copy="r6"]', {hasText:"Copied"}).waitFor();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(copied, /^Gita Nair\n7 Main Road\nKochi/);
    assert.match(copied, /682001/);
    assert.match(copied, /98450/);
    await shot(page, "17-1-book-search-copy");
    await page.fill("#bookSearch", "");

    // 2. Home: search box for long lists, per-recipient contents on the labels.
    await page.locator('[data-tab="labels"]').click();
    await page.locator("#toSummary").click();
    assert.ok(await page.locator("#toSearch").isVisible());
    assert.equal(await page.locator("#homeTo label").first().innerText(), "Hari Kumar · India");
    await page.fill("#toSearch", "bina");
    assert.equal(await page.locator("#homeTo label:visible").count(), 1);
    await page.locator('#homeTo input[value="r1"]').check();
    await page.fill("#toSearch", "");
    await page.locator('#homeTo input[value="r7"]').check();
    await page.locator("summary", {hasText:"Label options"}).click();
    await page.fill("#contents", "Snacks");
    await page.locator('#recipientOptions [data-id="r7"] input.rcontents').fill("Books");
    await shot(page, "17-2-per-recipient-contents");
    await page.locator("#previewBtn").click();
    await page.locator("#sheets").waitFor({state:"attached"});
    const labels = await page.locator("#scalerInner .label:not(.blank)").allInnerTexts();
    const hari = labels.find(t => t.includes("HARI KUMAR") || t.includes("Hari Kumar"));
    const bina = labels.find(t => t.includes("BINA SHAH") || t.includes("Bina Shah"));
    assert.match(hari, /Books/);
    assert.match(bina, /Snacks/);
    await page.locator("#backBtn, button:has-text('Back')").first().click();

    // 3. Label size and inside slip survive a reload.
    await page.selectOption("#size", "four");
    await page.locator("#optInside").uncheck();
    await page.reload();
    await page.locator("#connTxt", {hasText:"Synced"}).waitFor();
    assert.equal(await page.locator("#size").inputValue(), "four");
    assert.equal(await page.locator("#optInside").isChecked(), false);

    // 4. Coming back to the tab picks up a recipient another member added.
    recipients.push({id:"r9", name:"Jaya Iyer", line:"10 Main Road", city:"Chennai", state:"Tamil Nadu", pin:"600017", country:"India", archived:false});
    const before = addressReads;
    await page.evaluate(() => { lastLoad = 0; Object.defineProperty(document, "visibilityState", {value:"visible", configurable:true}); document.dispatchEvent(new Event("visibilitychange")); });
    await page.locator('[data-tab="book"]').click();
    await page.locator("#list .who", {hasText:"Jaya Iyer"}).waitFor();
    assert.equal(addressReads, before + 1);

    console.log("PASS: recent-first book, search, copy address, Home search, per-recipient contents, remembered label options, refresh on return.");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
