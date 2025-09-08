export async function handleModals(page) {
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
