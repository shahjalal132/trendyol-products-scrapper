import fs from "fs";
import path from "path";
import puppeteer from "puppeteer";
// import { handleModals } from "./helpers";

async function handleModals(page) {
  try {
    // --- Accept Cookies Modal ---
    const acceptBtn = await page.$("#onetrust-accept-btn-handler");
    if (acceptBtn) {
      console.log("Accepting cookies...");
      await acceptBtn.click();
      await page.waitForTimeout(1000); // small delay after clicking
    }

    // --- Country Selection Modal ---
    const countrySelect = await page.$('select[data-testid="country-select"]');
    if (countrySelect) {
      console.log("Selecting country Bulgaria...");

      // Use evaluate to trigger the change event manually
      await page.evaluate(() => {
        const select = document.querySelector(
          'select[data-testid="country-select"]'
        );
        if (select) {
          select.value = "Bulgaria"; // Set value
          select.dispatchEvent(new Event("change", { bubbles: true })); // Trigger change event
        }
      });

      // Click the Select button
      const selectBtn = await page.$(
        'button[data-testid="country-select-btn"]'
      );
      if (selectBtn) {
        await selectBtn.click();
        await page.waitForTimeout(1000); // wait for modal to disappear
      }
    }

    console.log("Modals handled successfully.");
  } catch (err) {
    console.warn("Error handling modals:", err.message || err);
  }
}

async function scrapeProductsUrls(url, maxProducts = 100) {
  // Launch browser
  const browser = await puppeteer.launch({
    headless: false, // Set to true for headless mode
    defaultViewport: null,
  });

  const page = await browser.newPage();

  // Set user agent to avoid detection
  await page.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
  );

  console.log("Navigating to URL:", url);
  await page.goto(url, { waitUntil: "networkidle2", timeout: 60000 });

  // Handle modals
  await handleModals(page);

  let products = [];
  let previousHeight;
  let scrollAttempts = 0;
  const maxScrollAttempts = 20;

  console.log("Starting to scrape products...");

  while (products.length < maxProducts && scrollAttempts < maxScrollAttempts) {
    // Scroll to the bottom of the page
    previousHeight = await page.evaluate("document.body.scrollHeight");
    await page.evaluate("window.scrollTo(0, document.body.scrollHeight)");

    // Wait for content to load
    if (page.waitForTimeout) {
      await page.waitForTimeout(3000);
    } else {
      await new Promise((r) => setTimeout(r, 3000));
    }

    // Check if we've reached the bottom
    const newHeight = await page.evaluate("document.body.scrollHeight");
    if (newHeight === previousHeight) {
      scrollAttempts++;
      console.log(
        `No new content loaded. Attempt ${scrollAttempts}/${maxScrollAttempts}`
      );
    } else {
      scrollAttempts = 0;
    }

    // Extract product data
    const newProducts = await page.evaluate(() => {
      const productCards = Array.from(
        document.querySelectorAll('div.product[data-testid="product-card"]')
      );

      return productCards
        .map((card) => {
          try {
            const getText = (selector) => {
              const el = card.querySelector(selector);
              return el ? el.innerText.trim() : null;
            };

            const getAttr = (selector, attr) => {
              const el = card.querySelector(selector);
              return el ? el[attr] : null;
            };

            return {
              url: getAttr('a[data-testid="product-url"]', "href"),
            };
          } catch (error) {
            console.error("Error extracting product data:", error);
            return null;
          }
        })
        .filter((product) => product !== null);
    });

    // Add new products to our collection
    products = [...products, ...newProducts];

    // Remove duplicates by product URL
    const uniqueProducts = [];
    const productUrls = new Set();
    for (const product of products) {
      if (product && product.url && !productUrls.has(product.url)) {
        productUrls.add(product.url);
        uniqueProducts.push(product);
      }
    }
    products = uniqueProducts;

    console.log(`Scraped ${products.length} products so far...`);

    // If we have enough products, break the loop
    if (products.length >= maxProducts) {
      break;
    }
  }

  await browser.close();

  // Limit to the requested number of products
  return products.slice(0, maxProducts);
}

// Main function
async function main() {
  try {
    // Get URL from command line arguments or use default
    const url =
      process.argv[2] ||
      "https://www.trendyol.com/en/sr?wc=56%2C55%2C1117&wg=1&sst=BEST_SELLER";

    // maxProducts from command line arguments or use default
    const maxProducts = parseInt(process.argv[3]) || 20;

    // Scrape product URLs
    const products = await scrapeProductsUrls(url, maxProducts);

    // Convert to simple array of URLs
    const urlsOnly = products.map((p) => p.url);

    // Prepare to save data
    const dataDir = path.resolve("./data"); // Project-relative path
    const filename = path.join(dataDir, "products-urls.json");

    // Create directory if it doesn't exist
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    // Save JSON
    fs.writeFileSync(filename, JSON.stringify(urlsOnly, null, 2));
    console.log(
      `Successfully scraped ${urlsOnly.length} products. Saved to ${filename}`
    );
  } catch (error) {
    console.error("Error during scraping:", error);
  }
}

// Run the main function
main();
