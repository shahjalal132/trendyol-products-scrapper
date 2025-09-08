const puppeteer = require("puppeteer");
const fs = require("fs");

async function scrapeTrendyol(url, maxProducts = 40) {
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
    const maxProducts = parseInt(process.argv[3]) || 20;

    const products = await scrapeTrendyol(url, maxProducts);

    // Save results to JSON file
    const filename = `data/trendyol-products-urls.json`;

    fs.writeFileSync(filename, JSON.stringify(products, null, 2));
    console.log(
      `Successfully scraped ${products.length} products. Saved to ${filename}`
    );

  } catch (error) {
    console.error("Error during scraping:", error);
  }
}

// Run the main function
main();
