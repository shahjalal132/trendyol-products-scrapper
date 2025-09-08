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

// Reads URLs from a JSON file and validates them
function readUrlsFromFile(filePath) {
  const absPath = path.resolve(filePath); // Get absolute path

  if (!fs.existsSync(absPath)) {
    throw new Error(`Input file not found: ${absPath}`);
  }

  const raw = fs.readFileSync(absPath, "utf-8"); // Read file
  const data = JSON.parse(raw); // Parse JSON content

  if (!Array.isArray(data)) {
    throw new Error("products-urls.json must contain an array of URLs");
  }

  // Return only valid URLs (strings starting with http)
  return data.filter((u) => typeof u === "string" && u.startsWith("http"));
}

// Scrape details of a single product page
async function scrapeSingleProduct(page, url) {
  await page.goto(url, { waitUntil: "networkidle2", timeout: 60000 }); // Open product page

  // Handle popups/modals before scraping
  await handleModals(page);

  // Wait for product container to appear (some elements may be lazy-loaded)
  await page
    .waitForSelector(
      '[data-testid="product-detail"], [data-testid="product-info"]',
      { timeout: 30000 }
    )
    .catch(() => {}); // Ignore if not found

  if (page.waitForTimeout) await page.waitForTimeout(1000); // Small delay for lazy content

  // Evaluate page DOM to extract product information
  const details = await page.evaluate(() => {
    // Helper to get text from a selector
    function getText(selector, root = document) {
      const el = root.querySelector(selector);
      return el ? el.textContent.trim() : null;
    }

    // Helper to get attribute value from a selector
    function getAttr(selector, attr, root = document) {
      const el = root.querySelector(selector);
      return el ? el.getAttribute(attr) : null;
    }

    // Helper to get all text contents from multiple elements
    function getAllTexts(selector) {
      return Array.from(document.querySelectorAll(selector))
        .map((el) => el.textContent.trim())
        .filter(Boolean);
    }

    // Helper to extract numbers from text
    function parseNumberFromText(text) {
      if (!text) return null;
      const m = text.replace(/\s+/g, " ").match(/([0-9]+[\.,]?[0-9]*)/);
      return m ? parseFloat(m[1].replace(",", ".")) : null;
    }

    // --- Product identity ---
    const name = getText('[data-testid="product-name"]');
    const brand = getText(".brand-name");

    // --- Ratings ---
    const averageRatingText = getText(
      ".product-info-rating .p-typography-wrapper"
    );
    const averageRating = averageRatingText
      ? parseFloat(averageRatingText.replace(",", "."))
      : null;
    const totalRatingCount = parseNumberFromText(
      getText(".total-rating-count")
    );

    // --- Prices ---
    const integerPart = getText(".p-sale-price .integer-part");
    const decimalPart = getText(".p-sale-price .decimal-part");
    const salePrice = integerPart
      ? parseFloat(
          `${integerPart.replace(/[^0-9]/g, "")}.${(
            decimalPart || "00"
          ).replace(/[^0-9]/g, "")}`
        )
      : null;
    const currency = getText(".p-sale-price-wrapper .p-currency");
    const oldPrice = parseNumberFromText(getText(".p-strikethrough-price"));
    const discountPercent = parseNumberFromText(
      getText('[data-testid="binary-price-discount-badge"] p')
    );

    // --- Images ---
    const imageUrls = Array.from(
      new Set(
        [
          // Images from carousel
          ...Array.from(
            document.querySelectorAll(".carousel .carousel-item img[src]")
          ).map((img) => img.getAttribute("src")),
          // Images from image list
          ...Array.from(document.querySelectorAll(".image-list img[src]")).map(
            (img) => img.getAttribute("src")
          ),
        ].filter(Boolean)
      )
    );

    // --- Description blocks ---
    const productDetails = Array.from(
      document.querySelectorAll('[data-testid="product-desc-item"] .item')
    )
      .map((el) => el.textContent.trim())
      .filter(Boolean);

    // --- Key-value features ---
    const features = Array.from(
      document.querySelectorAll('[data-testid="product-beauty-feature-item"]')
    )
      .map((item) => {
        const strong = item.querySelector("strong");
        const key = strong
          ? strong.textContent.replace(/:|\u00A0/g, "").trim()
          : null;
        const value = strong
          ? item.textContent.replace(strong.textContent, "").trim()
          : item.textContent.trim();
        return key && value ? { key, value } : null;
      })
      .filter(Boolean);

    // --- Sizes ---
    const sizes = Array.from(
      document.querySelectorAll("#size-picker .options li")
    )
      .map((li) => {
        const label = li.textContent.replace(/\(.*?\)/, "").trim();
        const isTitle = li.classList.contains("title");
        const isDisabled =
          li.classList.contains("disabled-option") ||
          /out of stock/i.test(li.textContent);
        return isTitle || !label ? null : { label, inStock: !isDisabled };
      })
      .filter(Boolean);

    // --- Seller and misc ---
    const seller = getText(".seller-name-item") || getText(".merchant-name");
    const origin = getText('[data-testid="origin-info"]');
    const barcode = parseNumberFromText(getText('[data-testid="barcode-no"]'));

    // --- Social proof ---
    const favoritesCount = parseNumberFromText(
      getText('[data-testid="social-proof-content-favoriteCount"] .description')
    );
    const pageViews24h = parseNumberFromText(
      getText('[data-testid="social-proof-content-pageViewCount"] .description')
    );
    const addedToCart3d = parseNumberFromText(
      getText('[data-testid="social-proof-content-basketCount"] .description')
    );

    // Return all scraped data as an object
    return {
      name,
      brand,
      averageRating,
      totalRatingCount,
      pricing: {
        currency,
        salePrice,
        oldPrice,
        discountPercent,
      },
      imageUrls,
      productDetails,
      features,
      sizes,
      seller,
      origin,
      barcode,
      socialProof: {
        favoritesCount,
        pageViews24h,
        addedToCart3d,
      },
    };
  });

  return { url, ...details }; // Include URL in returned object
}

// Main scraper function
async function main() {
  try {
    const inputFile = process.argv[2] || "./data/products-urls.json"; // Input file
    const maxProductsArg = process.argv[3] ? parseInt(process.argv[3]) : null;

    // Read and filter URLs
    const urls = readUrlsFromFile(inputFile);
    const urlsToScrape =
      typeof maxProductsArg === "number" && !Number.isNaN(maxProductsArg)
        ? urls.slice(0, Math.max(0, maxProductsArg)) // Limit number of URLs
        : urls;

    // Launch browser
    const browser = await puppeteer.launch({
      headless: false,
      defaultViewport: null,
    });
    const page = await browser.newPage();
    await page.setUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
    );

    const results = [];

    // Loop through each URL and scrape details
    for (let i = 0; i < urlsToScrape.length; i++) {
      const url = urlsToScrape[i];
      try {
        console.log(`[${i + 1}/${urlsToScrape.length}] Scraping:`, url);
        const product = await scrapeSingleProduct(page, url); // Scrape product
        results.push(product);
        if (page.waitForTimeout) await page.waitForTimeout(800); // Polite delay
      } catch (err) {
        console.error(`Failed to scrape ${url}:`, err.message || err);
      }
    }

    await browser.close();

    // Save scraped results
    const outDir = path.resolve("./data");
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true }); // Ensure output directory exists
    }
    const outFile = path.join(outDir, "product-details.json");
    fs.writeFileSync(outFile, JSON.stringify(results, null, 2));
    console.log(`Saved ${results.length} product details to ${outFile}`);
  } catch (error) {
    console.error("Error in details scraper:", error);
    process.exitCode = 1;
  }
}

// Execute scraper
main();
