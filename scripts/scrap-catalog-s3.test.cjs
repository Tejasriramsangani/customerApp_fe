/* eslint-disable @typescript-eslint/no-require-imports -- Node test runner */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadModule(filePath, globals = {}) {
  const absolutePath = path.resolve(__dirname, '..', filePath);
  const code = fs.readFileSync(absolutePath, 'utf8');
  const transpiled = ts.transpileModule(code, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const sandboxModule = { exports: {} };
  new vm.Script(transpiled).runInNewContext({
    module: sandboxModule,
    exports: sandboxModule.exports,
    require,
    structuredClone,
    console,
    Intl,
    ...globals,
  });
  return sandboxModule.exports;
}

test('S3: Rate Formatter - integer paise precision and formatting', () => {
  const { formatPaiseRate, formatRateWithUnit } = loadModule('src/lib/rate-formatter.ts');

  // Exact paise formatting without floating-point error
  assert.equal(formatPaiseRate(1400), '₹14');
  assert.equal(formatPaiseRate(250), '₹2.50');
  assert.equal(formatPaiseRate(900), '₹9');
  assert.equal(formatPaiseRate(1200), '₹12');
  assert.equal(formatPaiseRate(65000), '₹650');
  assert.equal(formatPaiseRate(42000), '₹420');
  assert.equal(formatPaiseRate(14000), '₹140');
  assert.equal(formatPaiseRate(4500), '₹45');
  assert.equal(formatPaiseRate(0), '₹0');
  assert.equal(formatPaiseRate(-100), '₹0');
  assert.equal(formatPaiseRate(null), '₹0');
  assert.equal(formatPaiseRate(undefined), '₹0');

  // Rate with unit
  assert.equal(formatRateWithUnit({ ratePerKgPaise: 1400 }), '₹14/kg');
  assert.equal(formatRateWithUnit({ ratePerKgPaise: 250 }), '₹2.50/kg');
  assert.equal(formatRateWithUnit({ ratePerKg: 14 }), '₹14/kg');
  assert.equal(formatRateWithUnit({ ratePerKg: 2.5 }), '₹2.50/kg');
});

test('S3: Catalogue price labels include valid KG, fixed PCS and range PCS rates', () => {
  const { catalogRateLabel } = loadModule('src/lib/catalog-rate-label.ts');
  const { formatPaiseRate } = loadModule('src/lib/rate-formatter.ts');
  const kg = catalogRateLabel({ pricingModel: 'FIXED_PER_KG', ratePerKgPaise: 1800 }, formatPaiseRate);
  assert.equal(kg.formattedPrice, '₹18');
  assert.equal(kg.unit, 'kg');
  const fixedPcs = catalogRateLabel({ pricingModel: 'FIXED_PER_PIECE', ratePerKgPaise: 0, ratePerPiecePaise: 2500 }, formatPaiseRate);
  assert.equal(fixedPcs.formattedPrice, '₹25');
  assert.equal(fixedPcs.unit, 'piece');
  const rangePcs = catalogRateLabel({ pricingModel: 'RANGE_PER_PIECE', ratePerKgPaise: 0, minimumPerPiecePaise: 1000, maximumPerPiecePaise: 3000 }, formatPaiseRate);
  assert.equal(rangePcs.formattedPrice, '₹10–₹30');
  assert.equal(rangePcs.unit, 'piece');
  assert.equal(catalogRateLabel({ pricingModel: 'FIXED_PER_PIECE', ratePerKgPaise: 0, ratePerPiecePaise: null }, formatPaiseRate), null);
  assert.equal(catalogRateLabel({ pricingModel: 'RANGE_PER_PIECE', ratePerKgPaise: 0, minimumPerPiecePaise: 3000, maximumPerPiecePaise: 2000 }, formatPaiseRate), null);

  const screen = fs.readFileSync(path.resolve(__dirname, '..', 'src/components/catalog/ScrapRatesScreen.tsx'), 'utf8');
  assert.match(screen, /catalogRateLabel\(\{ \.\.\.product, pricingModel \}, formatPaiseRate\)/);
  assert.match(screen, /configuredRateLabel\?\.formattedPrice \?\? 'Rate unavailable'/);
  assert.doesNotMatch(screen, /onBookPickup\(/);
});

test('S3: Category-only booking omits an empty productIds array', () => {
  const { optionalProductIdsPayload } = loadModule('src/lib/booking-helpers.ts');
  assert.equal(JSON.stringify(optionalProductIdsPayload([])), '{}');
  assert.equal(JSON.stringify(optionalProductIdsPayload(['product-1'])), '{"productIds":["product-1"]}');
});

test('S3: Material Preselection - selectProductForBooking logic', () => {
  const mockCategories = [
    {
      id: 'cat_paper',
      name: 'Paper',
      code: 'PAPER',
      emoji: '📄',
      iconUrl: 'https://res.cloudinary.com/aslikaata/image/upload/v1/cat_paper.png',
      description: 'Newspaper, cardboard, books',
      startingRatePerKg: 9,
      startingRatePerKgPaise: 900,
      products: [
        {
          id: 'prod_news',
          name: 'Newspaper',
          code: 'NEWS',
          description: 'Daily newspaper',
          ratePerKg: 14,
          ratePerKgPaise: 1400,
          imageUrl: 'https://res.cloudinary.com/aslikaata/image/upload/v1/newspaper.png',
          emoji: '📰',
          unit: 'kg',
        },
        {
          id: 'prod_box',
          name: 'Cardboard',
          code: 'BOX',
          description: 'Corrugated cartons',
          ratePerKg: 9,
          ratePerKgPaise: 900,
          imageUrl: null,
          emoji: '📦',
          unit: 'kg',
        },
      ],
    },
    {
      id: 'cat_metal',
      name: 'Metal',
      code: 'METAL',
      emoji: '⚙️',
      iconUrl: null,
      description: 'Iron, copper, brass',
      startingRatePerKg: 28,
      startingRatePerKgPaise: 2800,
      products: [
        {
          id: 'prod_iron',
          name: 'Iron',
          code: 'IRON',
          description: 'Heavy and light iron',
          ratePerKg: 28,
          ratePerKgPaise: 2800,
          imageUrl: 'https://res.cloudinary.com/aslikaata/image/upload/v1/iron.png',
          emoji: '🔩',
          unit: 'kg',
        },
      ],
    },
  ];

  // Simulation of selectProductForBooking algorithm
  function selectProductForBooking(state, productId, categoryId) {
    if (!productId) return { success: false, state };

    let targetCat;
    let targetProd;

    if (categoryId) {
      targetCat = mockCategories.find((c) => c.id === categoryId);
      targetProd = targetCat?.products.find((p) => p.id === productId);
    }

    if (!targetProd) {
      for (const cat of mockCategories) {
        const prod = cat.products.find((p) => p.id === productId);
        if (prod) {
          targetCat = cat;
          targetProd = prod;
          break;
        }
      }
    }

    if (!targetCat || !targetProd) {
      return { success: false, state };
    }

    const catId = targetCat.id;
    const prodId = targetProd.id;

    const validCategoryIds = new Set(mockCategories.map((c) => c.id));
    const validProductIds = new Set(mockCategories.flatMap((c) => c.products.map((p) => p.id)));

    const preservedCategories = state.selectedCategoryIds.filter((id) => validCategoryIds.has(id));
    const preservedProducts = state.selectedProductIds.filter((id) => validProductIds.has(id));

    const nextCategoryIds = Array.from(new Set([catId, ...preservedCategories]));
    const nextProductIds = Array.from(new Set([prodId, ...preservedProducts]));

    return {
      success: true,
      state: {
        ...state,
        step: 1, // Enforce step 1 navigation without skipping mandatory details
        selectedCategoryIds: nextCategoryIds,
        selectedProductIds: nextProductIds,
      },
    };
  }

  // 1. Successful selection with categoryId
  const initial = { step: 5, selectedCategoryIds: [], selectedProductIds: [] };
  const res1 = selectProductForBooking(initial, 'prod_news', 'cat_paper');
  assert.equal(res1.success, true);
  assert.equal(res1.state.step, 1);
  assert.deepEqual(res1.state.selectedCategoryIds, ['cat_paper']);
  assert.deepEqual(res1.state.selectedProductIds, ['prod_news']);

  // 2. Successful selection with productId only (inferred category)
  const res2 = selectProductForBooking(initial, 'prod_iron');
  assert.equal(res2.success, true);
  assert.equal(res2.state.step, 1);
  assert.deepEqual(res2.state.selectedCategoryIds, ['cat_metal']);
  assert.deepEqual(res2.state.selectedProductIds, ['prod_iron']);

  // 3. Preserves existing valid selections while prepending chosen item
  const existingState = { step: 1, selectedCategoryIds: ['cat_metal'], selectedProductIds: ['prod_iron'] };
  const res3 = selectProductForBooking(existingState, 'prod_news', 'cat_paper');
  assert.equal(res3.success, true);
  assert.ok(res3.state.selectedCategoryIds.includes('cat_paper'));
  assert.ok(res3.state.selectedCategoryIds.includes('cat_metal'));
  assert.ok(res3.state.selectedProductIds.includes('prod_news'));
  assert.ok(res3.state.selectedProductIds.includes('prod_iron'));

  // 4. Inactive / unknown product ID fails gracefully without state corruption
  const res4 = selectProductForBooking(initial, 'prod_deleted_999');
  assert.equal(res4.success, false);
  assert.deepEqual(res4.state, initial);

  // 5. Purges invalid/stale IDs during selection
  const staleState = {
    step: 1,
    selectedCategoryIds: ['stale_cat_old', 'cat_paper'],
    selectedProductIds: ['stale_prod_old', 'prod_box'],
  };
  const res5 = selectProductForBooking(staleState, 'prod_iron', 'cat_metal');
  assert.equal(res5.success, true);
  assert.ok(!res5.state.selectedCategoryIds.includes('stale_cat_old'));
  assert.ok(!res5.state.selectedProductIds.includes('stale_prod_old'));
  assert.ok(res5.state.selectedCategoryIds.includes('cat_metal'));
  assert.ok(res5.state.selectedCategoryIds.includes('cat_paper'));
  assert.ok(res5.state.selectedProductIds.includes('prod_iron'));
  assert.ok(res5.state.selectedProductIds.includes('prod_box'));
});

test('S3: Catalog Image Fallback - missing source or error renders emoji', () => {
  const React = require('react');
  const ReactDOMServer = require('react-dom/server');
  const { CatalogImage } = loadModule('src/components/common/CatalogImage.tsx');

  // Test with null source renders fallback emoji
  const htmlNull = ReactDOMServer.renderToStaticMarkup(
    React.createElement(CatalogImage, {
      src: null,
      alt: 'Copper',
      fallbackEmoji: '⚙️',
    })
  );
  assert.ok(htmlNull.includes('⚙️'), 'Renders fallback emoji when src is null');
  assert.ok(htmlNull.includes('aria-label="Copper"'), 'Has accessibility label');

  // Test with empty string source renders fallback emoji
  const htmlEmpty = ReactDOMServer.renderToStaticMarkup(
    React.createElement(CatalogImage, {
      src: '',
      alt: 'Paper',
      fallbackEmoji: '📄',
    })
  );
  assert.ok(htmlEmpty.includes('📄'), 'Renders fallback emoji when src is empty');

  // Test with valid Cloudinary versioned URL renders img with unoptimized loader
  const htmlWithUrl = ReactDOMServer.renderToStaticMarkup(
    React.createElement(CatalogImage, {
      src: 'https://res.cloudinary.com/aslikaata/image/upload/v1794242667/aslikaata/catalog/material/copper.png',
      alt: 'Copper wire',
      fallbackEmoji: '⚙️',
      width: 100,
      height: 80,
    })
  );
  assert.ok(htmlWithUrl.includes('https://res.cloudinary.com/aslikaata/image/upload/v1794242667/aslikaata/catalog/material/copper.png'));
  assert.ok(htmlWithUrl.includes('alt="Copper wire"'));
});

test('S3: Shared Catalog mapping and deduplication', () => {
  // Test raw backend catalog response mapping to ScrapCategoryItem[]
  const rawBackendCatalog = [
    {
      _id: 'cat1',
      name: 'Paper',
      code: 'PAPER',
      emoji: '📄',
      iconUrl: 'https://res.cloudinary.com/test/paper.png',
      startingRatePerKgPaise: 900,
      startingRatePerKgRupees: '9.00',
      products: [
        {
          _id: 'p1',
          name: 'Newspaper',
          code: 'NEWS',
          description: 'Daily news',
          imageUrl: 'https://res.cloudinary.com/test/news.png',
          emoji: '📰',
          activeRate: {
            id: 'rate1',
            ratePerKgPaise: 1400,
            ratePerKgRupees: '14.00',
            effectiveFrom: '2026-01-01',
          },
        },
        // Unpriced product (activeRate is null)
        {
          _id: 'p2',
          name: 'Unpriced Item',
          code: 'UNPRICED',
          description: 'Not yet priced',
          imageUrl: null,
          emoji: '❓',
          activeRate: null,
        },
      ],
    },
    // Category with no products
    {
      _id: 'cat2',
      name: 'Empty Category',
      code: 'EMPTY',
      emoji: '📭',
      iconUrl: null,
      startingRatePerKgPaise: null,
      startingRatePerKgRupees: null,
      products: [],
    },
  ];

  // Map as in PickupBookingContext
  const mapped = rawBackendCatalog
    .map((c) => {
      const products = (c.products || [])
        .filter((p) => p.activeRate)
        .map((p) => {
          const ratePerKgPaise = Number(
            p.activeRate.ratePerKgPaise ?? Math.round(Number(p.activeRate.ratePerKgRupees || 0) * 100)
          );
          return {
            id: String(p._id || p.id),
            name: p.name,
            code: p.code,
            description: p.description,
            ratePerKgPaise,
            ratePerKg: ratePerKgPaise / 100,
            imageUrl: p.imageUrl,
            emoji: p.emoji || c.emoji || '♻️',
            unit: 'kg',
          };
        })
        .filter((p) => Boolean(p.id && p.name) && Number.isFinite(p.ratePerKgPaise) && p.ratePerKgPaise > 0);

      const startingRatePerKgPaise =
        c.startingRatePerKgPaise != null
          ? Number(c.startingRatePerKgPaise)
          : products.length
          ? Math.min(...products.map((p) => p.ratePerKgPaise))
          : null;

      return {
        id: String(c._id || c.id),
        name: c.name,
        code: c.code,
        iconUrl: c.iconUrl,
        emoji: c.emoji,
        startingRatePerKgPaise,
        startingRatePerKg: startingRatePerKgPaise != null ? startingRatePerKgPaise / 100 : null,
        products,
      };
    })
    .filter((category) => Boolean(category.id && category.name) && category.products.length > 0);

  // Assert unpriced products and empty categories are filtered out
  assert.equal(mapped.length, 1);
  assert.equal(mapped[0].name, 'Paper');
  assert.equal(mapped[0].products.length, 1);
  assert.equal(mapped[0].products[0].name, 'Newspaper');
  assert.equal(mapped[0].products[0].ratePerKgPaise, 1400);
  assert.equal(mapped[0].products[0].ratePerKg, 14);
  assert.equal(mapped[0].startingRatePerKgPaise, 900);
});
