# Module 3 — Exercise 2 Reference Changes (D5)

Exact before/after code for Step 3 of [module-3-exercise-2.md](./module-3-exercise-2.md).

D5 freezes the Main thread (`main`) during checkout for three reasons:

1. **Unbatched per-row `fsync`:** `persistOrders` / `insertUnbatched` runs every `INSERT` outside a
   transaction, forcing SQLite to flush to disk after every row while holding `connectionLock` for
   seconds.
2. **Rollback journal (`DELETE` mode) + shared lock:** `journal_mode = DELETE` and the shared
   `connectionLock` serialize readers behind the active writer.
3. **Main-thread read:** `AsyncFunction("readCachedSession")` is pinned to `.runOnQueue(.main)`
   (iOS) / `.runOnQueue(Queues.MAIN)` (Android), so `main` blocks waiting for `SyncWorker` to
   release `connectionLock`.

The two native changes below remove `.runOnQueue(...)` so `readCachedSession` runs on Expo's default
background queue, enable SQLite WAL mode so reads run concurrently with writes, and wrap the batch
insert in one transaction.

---

## 1. `modules/order-storage/ios/OrderStorageModule.swift` (iOS)

Removes `.runOnQueue(.main)`, switches SQLite to `WAL` with a dedicated `readDb` + `readLock` handle
so reads do not wait on `connectionLock`, and wraps `persistOrders` inserts in `BEGIN IMMEDIATE` /
`COMMIT`.

### Before (`modules/order-storage/ios/OrderStorageModule.swift`)

```swift
    AsyncFunction("readCachedSession") { () -> [String: Any] in
      try self.store.readSession()
    }.runOnQueue(.main)
```

```swift
  let connectionLock = NSLock()
  private var db: OpaquePointer?
```

```swift
    sqlite3_open_v2(path, &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX, nil)
    try? exec("PRAGMA journal_mode = DELETE")
    try? exec("PRAGMA synchronous = FULL")
    // ...
    try? exec("INSERT OR IGNORE INTO session (key, value) VALUES ('cart', '{\"items\":3,\"currency\":\"EUR\"}')")
```

```swift
    let statement = try prepare(
      "INSERT OR REPLACE INTO orders (id, customer, total, status, payload, digest, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    defer { sqlite3_finalize(statement) }
    for (index, order) in orders.enumerated() {
      // ...
    }
```

```swift
    connectionLock.lock()
    defer { connectionLock.unlock() }
    let countStatement = try prepare("SELECT COUNT(*) FROM orders")
    // ...
    let sessionStatement = try prepare("SELECT value FROM session WHERE key = 'cart'")
```

### After (`modules/order-storage/ios/OrderStorageModule.swift`)

```swift
    AsyncFunction("readCachedSession") { () -> [String: Any] in
      try self.store.readSession()
    }
```

```swift
  let connectionLock = NSLock()
  private let readLock = NSLock()
  private var db: OpaquePointer?
  private var readDb: OpaquePointer?
```

```swift
    sqlite3_open_v2(path, &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX, nil)
    try? exec("PRAGMA journal_mode = WAL")
    try? exec("PRAGMA synchronous = FULL")
    // ...
    try? exec("INSERT OR IGNORE INTO session (key, value) VALUES ('cart', '{\"items\":3,\"currency\":\"EUR\"}')")
    sqlite3_open_v2(path, &readDb, SQLITE_OPEN_READWRITE | SQLITE_OPEN_FULLMUTEX, nil)
```

```swift
    let statement = try prepare(
      "INSERT OR REPLACE INTO orders (id, customer, total, status, payload, digest, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    defer { sqlite3_finalize(statement) }
    try exec("BEGIN IMMEDIATE")
    do {
      try insert(orders, with: statement, progress: progress)
      try exec("COMMIT")
    } catch {
      try? exec("ROLLBACK")
      throw error
    }
```

```swift
    readLock.lock()
    defer { readLock.unlock() }
    let countStatement = try prepare("SELECT COUNT(*) FROM orders", on: readDb)
    // ...
    let sessionStatement = try prepare("SELECT value FROM session WHERE key = 'cart'", on: readDb)
```

```swift
  private func prepare(_ sql: String, on connection: OpaquePointer? = nil) throws -> OpaquePointer? {
    let target = connection ?? db
    var statement: OpaquePointer?
    guard sqlite3_prepare_v2(target, sql, -1, &statement, nil) == SQLITE_OK else {
      throw OrderStoreError.sqlite(String(cString: sqlite3_errmsg(target)))
    }
    return statement
  }
```

**Apply this file with a patch**
([01-ios-order-storage.diff](./diffs/module-3-exercise-2/01-ios-order-storage.diff)):

```bash
git apply exercises/diffs/module-3-exercise-2/01-ios-order-storage.diff
```

---

## 2. `modules/order-storage/android/src/main/java/expo/modules/orderstorage/OrderStorageModule.kt` (Android)

Removes `.runOnQueue(Queues.MAIN)`, enables WAL via `database.enableWriteAheadLogging()`, wraps the
insert loop in `beginTransaction()` / `setTransactionSuccessful()` / `endTransaction()`, and drops
`synchronized(connectionLock)` from `readSession()`.

### Before (`modules/order-storage/android/src/main/java/expo/modules/orderstorage/OrderStorageModule.kt`)

```kotlin
    AsyncFunction("readCachedSession") {
      OrderStore.readSession()
    }.runOnQueue(Queues.MAIN)
```

```kotlin
    val database = SQLiteDatabase.openOrCreateDatabase(file, null)
    database.rawQuery("PRAGMA journal_mode = DELETE", null).use { it.moveToFirst() }
```

```kotlin
  private fun insertUnbatched(orders: List<Map<String, Any?>>, progress: (Int) -> Unit) {
    val database = requireNotNull(db)
    val statement = database.compileStatement(
      "INSERT OR REPLACE INTO orders (id, customer, total, status, payload, digest, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    // ...
  }
```

```kotlin
    try {
      return synchronized(connectionLock) {
        querySession(started)
      }
    } finally {
      Trace.endSection()
    }
```

### After (`modules/order-storage/android/src/main/java/expo/modules/orderstorage/OrderStorageModule.kt`)

```kotlin
    AsyncFunction("readCachedSession") {
      OrderStore.readSession()
    }
```

```kotlin
    val database = SQLiteDatabase.openOrCreateDatabase(file, null)
    database.enableWriteAheadLogging()
```

```kotlin
  private fun insertBatched(orders: List<Map<String, Any?>>, progress: (Int) -> Unit) {
    val database = requireNotNull(db)
    database.beginTransaction()
    try {
      insertAll(database, orders, progress)
      database.setTransactionSuccessful()
    } finally {
      database.endTransaction()
    }
  }

  private fun insertAll(database: SQLiteDatabase, orders: List<Map<String, Any?>>, progress: (Int) -> Unit) {
    val statement = database.compileStatement(
      "INSERT OR REPLACE INTO orders (id, customer, total, status, payload, digest, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    // ...
  }
```

```kotlin
    try {
      return querySession(started)
    } finally {
      Trace.endSection()
    }
```

**Apply this file with a patch**
([02-android-order-storage.diff](./diffs/module-3-exercise-2/02-android-order-storage.diff)):

```bash
git apply exercises/diffs/module-3-exercise-2/02-android-order-storage.diff
```

---

## Apply Both Patches at Once

```bash
git apply exercises/diffs/module-3-exercise-2/*.diff
```

To inspect or jump straight to the D5 checkpoint branch instead:

```bash
git switch step/module-3-d5-sqlite-lock-contention
```
