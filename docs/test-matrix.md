# Test Matrix — Initial Baseline

| Area | Scenario | Expected Result | Status |
|---|---|---|---|
| Authentication | Valid login | HTTP 200 with HS256 JWT (24 h) and a user profile without password | Covered by `server/test/authEndpoints.t4.test.js` (T4-B01) |
| Authentication | Invalid login | Wrong password / unknown email → HTTP 401 without token; invalid payload → HTTP 400; 11th failed attempt in 15 min → HTTP 429 | Covered by `server/test/authEndpoints.t4.test.js` (T4-B02–B05) and `server/test/loginRateLimit.t4.test.js` (T4-B09) |
| Authentication | Protected route, public registration, logout | No/forged token → 401; `POST /auth/register` → 404; logged-out token → 401 | Covered by `server/test/authEndpoints.t4.test.js` (T4-B06–B08) |
| Authentication | Password hashing and verification | Password is stored as a bcrypt hash; matching and non-matching passwords are handled correctly | Covered by `server/test/authSecurity.test.js` |
| Authentication | JWT generation and signature | Token contains user claims, expires after 24 hours, and fails verification with the wrong secret | Covered by `server/test/authSecurity.test.js` |
| Products | Create product | Product is stored and visible | Planned |
| Products | Update product | Product data is updated | Planned |
| Products | Delete product | Product is removed according to business rules | Planned |
| Transactions | Create transaction | Transaction is saved and stock decreases | Planned |
| Dashboard | Load summary | Revenue, transaction, product, and stock metrics are displayed | Planned |
| Reports | Filter date range | Report reflects selected period | Planned |
