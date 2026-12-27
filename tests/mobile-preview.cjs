/* oxlint-disable no-await-in-loop -- sequential gestures share one mobile page */
// Isolated mobile component test with no Clerk, Convex or Sheets credentials.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

async function run() {
  const folder = fs.mkdtempSync("./.finance-test-");
  try {
    for (const item of [
      "src",
      "public",
      "package.json",
      "postcss.config.mjs",
      "rsbuild.config.ts",
      "tsconfig.json",
    ])
      fs.cpSync(item, folder + "/" + item, { recursive: true });
    const root = folder + "/src/routes/__root.tsx";
    const layout = fs
      .readFileSync(root, "utf8")
      .replace(/^import .*from "(?:@clerk\/clerk-react|\.\.\/lib\/use-finance)";$/gm, "")
      .replace("const { signOut } = useClerk();", "const signOut = () => {};")
      .replace("const finance = useFinance();", "const finance = true;");
    fs.rmSync(folder + "/src/routes", { recursive: true });
    fs.mkdirSync(folder + "/src/routes");
    fs.writeFileSync(root, layout);
    fs.writeFileSync(
      folder + "/src/routes/finance.tsx",
      `
      import {createFileRoute} from "@tanstack/react-router";
      import {ExpensePad} from "../components/expense-pad";
      export const Route=createFileRoute('/finance')({component:()=> <ExpensePad userId="test" send={async data=>{
        window.sent.push(data);
        if(window.sent.length===1)throw Error("Simulate network failure");
        return "2027!C3";
      }}/>});
    `,
    );
    fs.writeFileSync(
      folder + "/src/index.tsx",
      `
      import ReactDOM from "react-dom/client";
      import {RouterProvider,createRouter} from "@tanstack/react-router";
      import {routeTree} from "./routeTree.gen";
      import "./styles/globals.css";
      window.sent=[];
      const router=createRouter({routeTree});
      ReactDOM.createRoot(document.getElementById('root')).render(<RouterProvider router={router}/>);
    `,
    );
    execFileSync(process.cwd() + "/node_modules/.bin/rsbuild", ["build"], {
      cwd: folder,
      stdio: "inherit",
    });
    const browser = await chromium.launch({ channel: "chrome" });
    try {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        hasTouch: true,
        isMobile: true,
      });
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (["fonts.gstatic.com", "fonts.googleapis.com"].includes(url.host))
          return route.continue();
        if (url.host !== "localhost") return route.abort();
        return route.fulfill({
          path: folder + "/dist" + (url.pathname === "/finance" ? "/index.html" : url.pathname),
        });
      });
      await page.goto("http://localhost/finance");
      const tap = (name) => page.getByRole("button", { name, exact: true }).tap();
      await page.getByLabel("Budget month").selectOption("2027-01");
      for (const key of ["4", ".", "2", "1", "Backspace", "0"]) await tap(key);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: "Summit-Finance.png" });
      await tap("Send");
      await tap("Retry");
      await page.getByText(/added to Groceries/).waitFor();
      const [first, retry] = await page.evaluate(() => window.sent);
      assert.deepEqual(first, retry);
      assert.equal(first.cents, 420);
      for (const width of [320, 375, 430, 1024]) {
        await page.setViewportSize({ width, height: 770 });
        await page.getByLabel("Category", { exact: true }).selectOption("Home insurance");
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
    } finally {
      await browser.close();
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
