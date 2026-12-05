# House of Omotuns — Security Specification & Threat Model

## 1. Data Invariants
1. **Single-Store Catalog Integrity**: Only verified admin (`houseofomotuns@gmail.com` with `email_verified == true`) can create, update, or delete products, categories, hero banners, and store settings.
2. **Product Visibility**: Public visitors can only read products where `isVisible == true`. Hidden products are accessible exclusively to the admin.
3. **Order Ownership & Isolation**: Customers can only create orders bound to their own authenticated `request.auth.uid`, initialized with `status == 'Ordered'`, and can only read/list their own orders. Only admin can view all orders or transition order/payment statuses.
4. **PII Protection & Non-Escalation**: User documents (`users/{userId}`) contain PII (email, phone, street address) and are strictly readable/writable only by the document owner or admin. Regular users cannot set or mutate `role` to `'admin'`.
5. **Temporal Integrity & Path Hardening**: All `createdAt` / `updatedAt` / `addedAt` fields must equal `request.time` via `serverTimestamp()`, `createdAt` and ownership IDs are immutable after creation, and all document IDs match `^[a-zA-Z0-9_-]+$` with strict string/array size limits.

## 2. Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Product Creation**: Anonymous client attempts `setDoc(doc(db, 'products', 'p1'), {...})`.
2. **Non-Admin Product Price Tampering**: Signed-in customer attempts `updateDoc(doc(db, 'products', 'p1'), { price: 1 })`.
3. **Spoofed Admin Email (Unverified)**: Attacker with unverified `houseofomotuns@gmail.com` token attempts admin write.
4. **Shadow Field Injection on User**: Customer includes `isAdmin: true` or `shadowNote: 'x'` in `users/{uid}` create/update.
5. **Privilege Escalation on User Profile**: Customer sends `updateDoc(doc(db, 'users', uid), { role: 'admin' })`.
6. **Cross-User PII Read**: Customer A calls `getDoc(doc(db, 'users', customerB_uid))` or `getDocs(collection(db, 'users'))`.
7. **Order Impersonation**: Customer A creates order with `userId: customerB_uid`.
8. **Order Status Shortcutting**: Customer creates order with `status: 'Delivered'` or updates own order status from `'Ordered'` to `'Delivered'`.
9. **Cross-User Order Listing**: Customer A queries `orders` without `where('userId', '==', customerA_uid)`.
10. **Client Timestamp Forgery**: Client submits `createdAt: new Date('2020-01-01')` instead of `serverTimestamp()`.
11. **Oversized Array / String Exhaustion**: Client submits `images` array with 50 items or 10KB document ID.
12. **Cross-User Wishlist / Cart Tampering**: Customer A writes to `users/{customerB_uid}/cart/item1`.
