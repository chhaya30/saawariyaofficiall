const base = (process.env.API_BASE_URL || 'http://localhost:4000/api/v1').replace(/\/$/, '');
const checks = [
  { name: 'health endpoint', path: '/health', expected: 200 },
  { name: 'categories endpoint', path: '/categories', expected: 200 },
  { name: 'products endpoint', path: '/products?limit=5', expected: 200 },
  { name: 'cart rejects anonymous requests', path: '/cart', expected: 401 },
  { name: 'account addresses reject anonymous requests', path: '/account/addresses', expected: 401 },
  { name: 'admin products rejects anonymous requests', path: '/admin/products', expected: 401 },
  { name: 'Razorpay verification rejects anonymous requests', path: '/payments/razorpay/verify', method: 'POST', expected: 401 },
  { name: 'orders reject anonymous requests', path: '/orders', expected: 401 },
];
let failed = 0;
for (const check of checks) {
  try {
    const response = await fetch(`${base}${check.path}`, { method: check.method || 'GET' });
    if (response.status !== check.expected) {
      failed++;
      console.error(`FAIL ${check.name}: expected ${check.expected}, received ${response.status}`);
    } else {
      console.log(`PASS ${check.name} (${response.status})`);
    }
  } catch (error) {
    failed++;
    console.error(`FAIL ${check.name}: ${error instanceof Error ? error.message : error}`);
  }
}
if (failed) {
  console.error(`${failed} smoke check(s) failed.`);
  process.exitCode = 1;
} else {
  console.log('All API smoke checks passed.');
}
