package expo.modules.orderstorage

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.os.Build
import android.os.Looper
import android.os.SystemClock
import android.os.Trace
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

class OrderStorageModule : Module() {
  private val syncExecutor = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "SyncWorker")
  }

  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("OrderStorage")

    Events("onSyncProgress")

    OnCreate {
      OrderStore.openIfNeeded(context)
    }

    AsyncFunction("syncOrderHistory") { orders: List<Map<String, Any?>>, promise: Promise ->
      val cookie = syncCookie.incrementAndGet()
      beginAsyncTrace("OrderSync", cookie)
      syncExecutor.execute {
        try {
          val stats = OrderStore.persistOrders(orders) { written ->
            sendEvent("onSyncProgress", mapOf("written" to written, "total" to orders.size))
          }
          promise.resolve(stats)
        } catch (error: Exception) {
          promise.reject("ERR_ORDER_SYNC", error.message, error)
        } finally {
          endAsyncTrace("OrderSync", cookie)
        }
      }
    }

    AsyncFunction("readCachedSession") {
      OrderStore.readSession()
    }

    AsyncFunction("persistProductCache") { snapshot: String ->
      ProductCacheWriter.persist(context, snapshot)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("resetStore") {
      OrderStore.reset()
      true
    }

    Function("getStoreInfo") {
      OrderStore.info()
    }
  }

  private val syncCookie = AtomicInteger()

  private fun beginAsyncTrace(name: String, cookie: Int) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      Trace.beginAsyncSection(name, cookie)
    }
  }

  private fun endAsyncTrace(name: String, cookie: Int) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      Trace.endAsyncSection(name, cookie)
    }
  }
}

object OrderStore {
  private val connectionLock = Any()
  private var db: SQLiteDatabase? = null
  var path: String = ""
    private set
  private val key = SecretKeySpec(ByteArray(32) { 7 }, "AES")

  fun openIfNeeded(context: Context) = synchronized(connectionLock) {
    if (db != null) return@synchronized
    val file = context.getDatabasePath("orders.sqlite")
    file.parentFile?.mkdirs()
    path = file.absolutePath
    val database = SQLiteDatabase.openOrCreateDatabase(file, null)
    database.enableWriteAheadLogging()
    database.execSQL("PRAGMA synchronous = FULL")
    database.execSQL(
      """
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        customer TEXT NOT NULL,
        total REAL NOT NULL,
        status TEXT NOT NULL,
        payload BLOB NOT NULL,
        digest TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
      """.trimIndent()
    )
    database.execSQL("CREATE TABLE IF NOT EXISTS session (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    database.execSQL("INSERT OR IGNORE INTO session (key, value) VALUES ('cart', '{\"items\":3,\"currency\":\"EUR\"}')")
    db = database
  }

  fun persistOrders(orders: List<Map<String, Any?>>, progress: (Int) -> Unit): Map<String, Any> {
    val started = SystemClock.elapsedRealtime()
    synchronized(connectionLock) {
      Trace.beginSection("OrderStore.persistOrders")
      try {
        insertBatched(orders, progress)
      } finally {
        Trace.endSection()
      }
    }
    progress(orders.size)
    return mapOf(
      "rows" to orders.size,
      "durationMs" to (SystemClock.elapsedRealtime() - started).toDouble(),
      "thread" to Thread.currentThread().name,
    )
  }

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
    orders.forEachIndexed { index, order ->
      val json = JSONObject(order.toSortedMap()).toString().toByteArray()
      statement.clearBindings()
      statement.bindString(1, order["id"] as? String ?: "order-$index")
      statement.bindString(2, order["customer"] as? String ?: "")
      statement.bindDouble(3, (order["total"] as? Number)?.toDouble() ?: 0.0)
      statement.bindString(4, order["status"] as? String ?: "")
      statement.bindBlob(5, encrypt(json))
      statement.bindString(6, sha256(json))
      statement.bindString(7, order["createdAt"] as? String ?: "")
      statement.executeInsert()
      if (index % 100 == 0) {
        progress(index)
      }
    }
    statement.close()
  }

  fun readSession(): Map<String, Any> {
    val started = SystemClock.elapsedRealtime()
    Trace.beginSection("OrderStore.readSession")
    try {
      return querySession(started)
    } finally {
      Trace.endSection()
    }
  }

  private fun querySession(started: Long): Map<String, Any> {
    val database = requireNotNull(db)
    val count = database.rawQuery("SELECT COUNT(*) FROM orders", null).use { cursor ->
      cursor.moveToFirst()
      cursor.getLong(0)
    }
    val cart = database.rawQuery("SELECT value FROM session WHERE key = 'cart'", null).use { cursor ->
      if (cursor.moveToFirst()) cursor.getString(0) else ""
    }
    return mapOf(
      "orders" to count,
      "cart" to cart,
      "waitedMs" to (SystemClock.elapsedRealtime() - started).toDouble(),
      "onMainThread" to (Looper.myLooper() == Looper.getMainLooper()),
    )
  }

  fun reset() = synchronized(connectionLock) {
    requireNotNull(db).execSQL("DELETE FROM orders")
  }

  fun info(): Map<String, Any> = synchronized(connectionLock) {
    val database = requireNotNull(db)
    mapOf(
      "path" to path,
      "journalMode" to pragma(database, "journal_mode"),
      "synchronous" to pragma(database, "synchronous"),
    )
  }

  private fun pragma(database: SQLiteDatabase, name: String): String =
    database.rawQuery("PRAGMA $name", null).use { cursor ->
      if (cursor.moveToFirst()) cursor.getString(0) else ""
    }

  private fun encrypt(plain: ByteArray): ByteArray {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    val iv = sha256Bytes(plain).copyOf(12)
    cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv))
    return iv + cipher.doFinal(plain)
  }

  private fun sha256(data: ByteArray) = sha256Bytes(data).joinToString("") { "%02x".format(it) }

  private fun sha256Bytes(data: ByteArray) = MessageDigest.getInstance("SHA-256").digest(data)
}

object ProductCacheWriter {
  fun persist(context: Context, snapshot: String): Map<String, Any> {
    Trace.beginSection("ProductCacheWriter.persist")
    try {
      val started = SystemClock.elapsedRealtime()
      var text = snapshot
      var digestBytes = ByteArray(0)
      val md = MessageDigest.getInstance("SHA-256")
      repeat(8) {
        text = JSONObject(text).toString(2)
        md.reset()
        md.update(text.toByteArray())
        md.update(digestBytes)
        digestBytes = md.digest()
      }
      val normalized = text.toByteArray()
      val digest = digestBytes.joinToString("") { "%02x".format(it) }
      val file = File(context.cacheDir, "product-cache.json")
      FileOutputStream(file).use { stream ->
        stream.write(normalized)
        stream.fd.sync()
      }
      return mapOf(
        "bytes" to normalized.size,
        "digest" to digest,
        "durationMs" to (SystemClock.elapsedRealtime() - started).toDouble(),
      )
    } finally {
      Trace.endSection()
    }
  }
}
