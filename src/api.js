import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = 3000;

const productDetailsPath = path.join(__dirname, '../data/product-details.json');
const productsUrlsPath = path.join(__dirname, '../data/products-urls.json');

let productDetails = [];
let productsUrls = [];

try {
  const productDetailsData = fs.readFileSync(productDetailsPath, 'utf8');
  productDetails = JSON.parse(productDetailsData);
} catch (err) {
  console.error('Error reading product-details.json:', err);
}

try {
  const productsUrlsData = fs.readFileSync(productsUrlsPath, 'utf8');
  productsUrls = JSON.parse(productsUrlsData);
} catch (err) {
  console.error('Error reading products-urls.json:', err);
}

app.get('/', (req, res) => {
  res.send('Welcome to the Trendyol Product API');
});

app.get('/status', (req, res) => {
  res.json({
    products: productDetails.length,
    urls: productsUrls.length,
  });
});

app.get('/products', (req, res) => {
  res.json(productDetails);
});

app.get('/products/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (id >= 0 && id < productDetails.length) {
    res.json(productDetails[id]);
  } else {
    res.status(404).json({ error: 'Product not found' });
  }
});

app.listen(port, () => {
  console.log(`API server listening at http://localhost:${port}`);
});
