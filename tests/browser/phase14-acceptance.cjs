// Run with Playwright available. CHROMIUM_PATH optionally selects an installed browser.
// SHOTS_DIR optionally saves screenshots of each checked screen.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");

const senders = [
  {id:"s-owner",user_id:"owner",name:"Owner",label:"Bengaluru home",line:"Flat 4B\nVarthur Road",city:"Bengaluru",district:"Bengaluru Urban",state:"Karnataka",pin:"560087",country:"India"}
];
const recipients = [
  {id:"r1",name:"Meena Iyer",line:"12 Gandhi Street\nT Nagar",city:"Chennai",district:"Chennai",state:"Tamil Nadu",pin:"600017",country:"India",archived:false},
  {id:"r2",name:"Rahul Sharma",line:"House 221",city:"Gurugram",district:"Gurugram",state:"Haryana",pin:"122001",country:"India",archived:false},
  {id:"r3",name:"Priya Nair",line:"Flat 9",city:"Kochi",district:"Ernakulam",state:"Kerala",pin:"682001",country:"India",archived:false}
];

async function openTapal(browser, {role = "operator", userId = "owner", theme = "", hash = "", signedIn = true} = {}){
  const page = await browser.newPage({viewport:{width:1100,height:900}});
  page.setDefaultTimeout(5000);
  const senderQueries = [];
  await page.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if(url.origin === "https://tapal.test") return route.fulfill({path:path.join(root,url.pathname === "/" ? "index.html" : url.pathname)});
    if(url.pathname === "/auth/v1/health") return route.fulfill({json:{}});
    if(!url.pathname.startsWith("/rest/v1/")) return route.abort();
    const table = url.pathname.slice("/rest/v1/".length);
    if(table === "rpc/tapal_my_role") return route.fulfill({json:role});
    if(table === "tapal_senders"){
      senderQueries.push(url.search);
      const own = url.searchParams.get("user_id");
      return route.fulfill({json:own ? senders.filter(s => "eq." + s.user_id === own) : senders});
    }
    if(table === "tapal_addresses") return route.fulfill({json:recipients});
    if(["tapal_shipments","tapal_settings"].includes(table)) return route.fulfill({json:[]});
    return route.abort();
  });
  await page.addInitScript(([signedIn, theme, userId]) => {
    if(signedIn) localStorage.setItem("tapal-session",JSON.stringify({
      user_id:userId,email:"sample@example.test",access_token:"fixture",expires_at:Date.now()/1000+3600
    }));
    if(theme) localStorage.setItem("tapal-theme", theme);
  }, [signedIn, theme, userId]);
  await page.goto("https://tapal.test/" + hash);
  return {page, senderQueries};
}

async function shot(page, name){
  if(process.env.SHOTS_DIR) await page.screenshot({path:path.join(process.env.SHOTS_DIR, name + ".png"), fullPage:true});
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    // 1. A viewer picks a member's sender and can preview labels.
    {
      const {page, senderQueries} = await openTapal(browser, {role:"viewer", userId:"viewer"});
      await page.locator("#connTxt", {hasText:"Synced"}).waitFor();
      assert.ok(senderQueries.every(q => !q.includes("user_id=")), "viewer loads all senders");
      assert.equal(await page.locator("#homeFrom").inputValue(), "s-owner");
      assert.match(await page.locator("#roleNote").innerText(), /Pick any member's sender/);
      await page.locator("#toSummary").click();
      await page.locator('#homeTo input[value="r1"]').check();
      await page.locator("#previewBtn").click();
      await page.locator("#sheets").waitFor();
      assert.equal(await page.locator("#scalerInner .label:not(.blank)").count() >= 1, true);
      await shot(page, "1-viewer-preview");
      await page.close();
    }

    // 2. Address window: problems show inside it, Tab stays inside, Escape returns focus, Enter saves.
    {
      const {page} = await openTapal(browser);
      await page.locator("#connTxt", {hasText:"Synced"}).waitFor();
      await page.locator('[data-tab="book"]').click();
      await page.locator("#showAdd").click();
      await page.locator("#saveAddr").click();
      assert.match(await page.locator("#rNote").innerText(), /recipient name/);
      await shot(page, "2-address-error-in-window");
      for(let i = 0; i < 40; i++){
        await page.keyboard.press(i % 7 === 6 ? "Shift+Tab" : "Tab");
        assert.ok(await page.evaluate(() => !!document.activeElement.closest("#addModal")), "focus stays in the window");
      }
      // Switching country keeps fields the other country doesn't show.
      await page.locator("#r_name").fill("Meena");
      await page.locator("#r_district").fill("Chennai");
      await page.locator("#r_country").selectOption("Other");
      await page.locator("#r_country").selectOption("India");
      assert.equal(await page.locator("#r_district").inputValue(), "Chennai");
      await page.keyboard.press("Escape");
      assert.equal(await page.evaluate(() => document.activeElement.id), "showAdd");
      // Enter in a text field submits.
      await page.locator("#showAdd").click();
      await page.locator("#r_name").fill("Sample");
      await page.locator("#r_name").press("Enter");
      assert.match(await page.locator("#rNote").innerText(), /PIN code is required/);
      await page.close();
    }

    // 3. Tabs are a tab list that arrow keys move through.
    {
      const {page} = await openTapal(browser);
      await page.locator("#connTxt", {hasText:"Synced"}).waitFor();
      assert.equal(await page.locator('#tabs[role="tablist"] [role="tab"]').count(), 4);
      await page.locator("#tab-labels").focus();
      await page.keyboard.press("ArrowRight");
      assert.equal(await page.locator("#tab-book").getAttribute("aria-selected"), "true");
      assert.ok(await page.locator("#tabBook").isVisible());
      await page.keyboard.press("End");
      assert.equal(await page.evaluate(() => document.activeElement.id), "tab-settings");
      await page.close();
    }

    // 4. Night theme: stripes print in fixed colours; blank slots print none; no "Chennai, Chennai".
    {
      const {page} = await openTapal(browser, {theme:"night"});
      await page.locator("#connTxt", {hasText:"Synced"}).waitFor();
      await page.locator("#toSummary").click();
      for(const id of ["r1","r2","r3"]) await page.locator(`#homeTo input[value="${id}"]`).check();
      await page.locator("#previewBtn").click();
      await page.locator("#sheets").waitFor();
      const stripe = await page.locator("#scalerInner .label:not(.blank)").first().evaluate(el => getComputedStyle(el, "::before").backgroundImage);
      assert.match(stripe, /rgb\(179, 17, 28\)/);
      assert.match(stripe, /rgb\(18, 58, 122\)/);
      const blank = await page.locator("#scalerInner .label.blank").first().evaluate(el => getComputedStyle(el, "::before").content);
      assert.equal(blank, "none");
      const text = await page.locator("#scalerInner").innerText();
      assert.ok(!/Chennai, Chennai/i.test(text));
      await shot(page, "4-night-theme-labels");
      await page.close();
    }

    // 5. An expired sign-in link explains itself on the sign-in screen.
    {
      const {page} = await openTapal(browser, {signedIn:false, hash:"#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"});
      await page.locator("#authCard").waitFor();
      assert.match(await page.locator("#authStatus").innerText(), /expired or was already used/);
      assert.equal(new URL(page.url()).hash, "");
      await shot(page, "5-expired-link");
      await page.close();
    }

    console.log("PASS: viewer printing, address window errors and keyboard, tab list, fixed label colours, blank slots, expired link message.");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
