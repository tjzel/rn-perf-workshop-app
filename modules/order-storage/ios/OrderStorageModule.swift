import CryptoKit
import ExpoModulesCore
import Foundation
import OSLog
import SQLite3

let orderStorageSignposter = OSSignposter(subsystem: "com.swmansion.workshopops", category: .pointsOfInterest)

public class OrderStorageModule: Module {
  private let store = OrderStore.shared
  private let syncQueue = DispatchQueue(label: "com.swmansion.workshopops.SyncWorker", qos: .utility)

  public func definition() -> ModuleDefinition {
    Name("OrderStorage")

    Events("onSyncProgress")

    OnCreate {
      self.store.openIfNeeded()
    }

    AsyncFunction("syncOrderHistory") { (orders: [[String: Any]], promise: Promise) in
      let signpostID = orderStorageSignposter.makeSignpostID()
      let interval = orderStorageSignposter.beginInterval("OrderSync", id: signpostID, "\(orders.count) rows")
      self.syncQueue.async {
        defer { orderStorageSignposter.endInterval("OrderSync", interval) }
        do {
          let stats = try self.store.persistOrders(orders) { written in
            self.sendEvent("onSyncProgress", ["written": written, "total": orders.count])
          }
          promise.resolve(stats)
        } catch {
          promise.reject("ERR_ORDER_SYNC", error.localizedDescription)
        }
      }
    }

    AsyncFunction("readCachedSession") { () -> [String: Any] in
      try self.store.readSession()
    }

    AsyncFunction("persistProductCache") { (snapshot: String) -> [String: Any] in
      try ProductCacheWriter.persist(snapshot)
    }.runOnQueue(.main)

    AsyncFunction("resetStore") { () -> Bool in
      try self.store.reset()
      return true
    }

    Function("getStoreInfo") { () -> [String: Any] in
      self.store.info()
    }
  }
}

enum OrderStoreError: Error, LocalizedError {
  case sqlite(String)

  var errorDescription: String? {
    switch self {
    case .sqlite(let message): return message
    }
  }
}

final class OrderStore {
  static let shared = OrderStore()

  let connectionLock = NSLock()
  private let readLock = NSLock()
  private var db: OpaquePointer?
  private var readDb: OpaquePointer?
  private let key = SymmetricKey(data: Data(repeating: 7, count: 32))

  lazy var path: String = {
    let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    return directory.appendingPathComponent("orders.sqlite").path
  }()

  func openIfNeeded() {
    connectionLock.lock()
    defer { connectionLock.unlock() }
    guard db == nil else { return }
    sqlite3_open_v2(path, &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX, nil)
    try? exec("PRAGMA journal_mode = WAL")
    try? exec("PRAGMA synchronous = FULL")
    try? exec("""
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        customer TEXT NOT NULL,
        total REAL NOT NULL,
        status TEXT NOT NULL,
        payload BLOB NOT NULL,
        digest TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
      """)
    try? exec("CREATE TABLE IF NOT EXISTS session (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    try? exec("INSERT OR IGNORE INTO session (key, value) VALUES ('cart', '{\"items\":3,\"currency\":\"EUR\"}')")
    sqlite3_open_v2(path, &readDb, SQLITE_OPEN_READWRITE | SQLITE_OPEN_FULLMUTEX, nil)
  }

  func persistOrders(_ orders: [[String: Any]], progress: (Int) -> Void) throws -> [String: Any] {
    let started = CFAbsoluteTimeGetCurrent()
    connectionLock.lock()
    defer { connectionLock.unlock() }
    let interval = orderStorageSignposter.beginInterval("OrderStore.persistOrders")
    defer { orderStorageSignposter.endInterval("OrderStore.persistOrders", interval) }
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
    progress(orders.count)
    return [
      "rows": orders.count,
      "durationMs": (CFAbsoluteTimeGetCurrent() - started) * 1000,
      "thread": Thread.current.isMainThread ? "main" : "SyncWorker",
    ]
  }

  private func insert(_ orders: [[String: Any]], with statement: OpaquePointer?, progress: (Int) -> Void) throws {
    for (index, order) in orders.enumerated() {
      let json = try JSONSerialization.data(withJSONObject: order, options: [.sortedKeys])
      let sealed = try AES.GCM.seal(json, using: key).combined ?? Data()
      let digest = SHA256.hash(data: json).map { String(format: "%02x", $0) }.joined()
      bindText(statement, 1, order["id"] as? String ?? "order-\(index)")
      bindText(statement, 2, order["customer"] as? String ?? "")
      sqlite3_bind_double(statement, 3, (order["total"] as? NSNumber)?.doubleValue ?? 0)
      bindText(statement, 4, order["status"] as? String ?? "")
      _ = sealed.withUnsafeBytes { bytes in
        sqlite3_bind_blob(statement, 5, bytes.baseAddress, Int32(sealed.count), SQLITE_TRANSIENT)
      }
      bindText(statement, 6, digest)
      bindText(statement, 7, order["createdAt"] as? String ?? "")
      guard sqlite3_step(statement) == SQLITE_DONE else {
        throw OrderStoreError.sqlite(lastError())
      }
      sqlite3_reset(statement)
      if index % 100 == 0 {
        progress(index)
      }
    }
  }

  func readSession() throws -> [String: Any] {
    let interval = orderStorageSignposter.beginInterval("OrderStore.readSession")
    defer { orderStorageSignposter.endInterval("OrderStore.readSession", interval) }
    let started = CFAbsoluteTimeGetCurrent()
    readLock.lock()
    defer { readLock.unlock() }
    let countStatement = try prepare("SELECT COUNT(*) FROM orders", on: readDb)
    defer { sqlite3_finalize(countStatement) }
    sqlite3_step(countStatement)
    let count = sqlite3_column_int64(countStatement, 0)
    let sessionStatement = try prepare("SELECT value FROM session WHERE key = 'cart'", on: readDb)
    defer { sqlite3_finalize(sessionStatement) }
    var cart = ""
    if sqlite3_step(sessionStatement) == SQLITE_ROW, let text = sqlite3_column_text(sessionStatement, 0) {
      cart = String(cString: text)
    }
    return [
      "orders": count,
      "cart": cart,
      "waitedMs": (CFAbsoluteTimeGetCurrent() - started) * 1000,
      "onMainThread": Thread.isMainThread,
    ]
  }

  func info() -> [String: Any] {
    connectionLock.lock()
    defer { connectionLock.unlock() }
    return ["path": path, "journalMode": pragma("journal_mode"), "synchronous": pragma("synchronous")]
  }

  private func pragma(_ name: String) -> String {
    guard let statement = try? prepare("PRAGMA \(name)") else { return "" }
    defer { sqlite3_finalize(statement) }
    guard sqlite3_step(statement) == SQLITE_ROW, let text = sqlite3_column_text(statement, 0) else { return "" }
    return String(cString: text)
  }

  func reset() throws {
    connectionLock.lock()
    defer { connectionLock.unlock() }
    try exec("DELETE FROM orders")
  }

  private func exec(_ sql: String) throws {
    guard sqlite3_exec(db, sql, nil, nil, nil) == SQLITE_OK else {
      throw OrderStoreError.sqlite(lastError())
    }
  }

  private func prepare(_ sql: String, on connection: OpaquePointer? = nil) throws -> OpaquePointer? {
    let target = connection ?? db
    var statement: OpaquePointer?
    guard sqlite3_prepare_v2(target, sql, -1, &statement, nil) == SQLITE_OK else {
      throw OrderStoreError.sqlite(String(cString: sqlite3_errmsg(target)))
    }
    return statement
  }

  private func bindText(_ statement: OpaquePointer?, _ index: Int32, _ value: String) {
    sqlite3_bind_text(statement, index, value, -1, SQLITE_TRANSIENT)
  }

  private func lastError() -> String {
    String(cString: sqlite3_errmsg(db))
  }
}

enum ProductCacheWriter {
  static func persist(_ snapshot: String) throws -> [String: Any] {
    let interval = orderStorageSignposter.beginInterval("ProductCacheWriter.persist")
    defer { orderStorageSignposter.endInterval("ProductCacheWriter.persist", interval) }
    let started = CFAbsoluteTimeGetCurrent()
    let directory = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let url = directory.appendingPathComponent("product-cache.json")
    var normalized = Data(snapshot.utf8)
    var digestBytes = Data()
    for _ in 0..<45 {
      let parsed = try JSONSerialization.jsonObject(with: normalized)
      normalized = try JSONSerialization.data(withJSONObject: parsed, options: [.sortedKeys, .prettyPrinted])
      digestBytes = Data(SHA256.hash(data: normalized + digestBytes))
    }
    let digest = digestBytes.map { String(format: "%02x", $0) }.joined()
    FileManager.default.createFile(atPath: url.path, contents: nil)
    let handle = try FileHandle(forWritingTo: url)
    try handle.write(contentsOf: normalized)
    _ = fcntl(handle.fileDescriptor, F_FULLFSYNC)
    try handle.close()
    return [
      "bytes": normalized.count,
      "digest": digest,
      "durationMs": (CFAbsoluteTimeGetCurrent() - started) * 1000,
    ]
  }
}

private let SQLITE_TRANSIENT = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
