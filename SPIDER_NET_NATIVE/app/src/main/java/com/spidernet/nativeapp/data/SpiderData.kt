package com.spidernet.nativeapp.data

import android.content.Context
import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "card_categories", indices = [Index(value = ["name"], unique = true)])
data class CardCategory(@PrimaryKey(autoGenerate = true) val id: Long = 0, val name: String, val faceMinor: Long, val costMinor: Long, val openingQty: Long, val currency: String)

@Entity(tableName = "points_of_sale")
data class PointOfSale(@PrimaryKey(autoGenerate = true) val id: Long = 0, val name: String, val owner: String, val phone: String, val area: String)

@Entity(tableName = "expenses", indices = [Index(value = ["periodKey"])])
data class Expense(@PrimaryKey val id: String, val title: String, val amountMinor: Long, val currency: String, val paid: Boolean, val date: String, val periodKey: String, val note: String)

@Entity(tableName = "partners", indices = [Index(value = ["name"], unique = true)])
data class Partner(@PrimaryKey(autoGenerate = true) val id: Long = 0, val name: String, val sharePercent: Int)

@Entity(tableName = "accounts")
data class Account(@PrimaryKey val code: String, val name: String, val type: String, val normalSide: String, val active: Boolean = true)

@Entity(tableName = "journal_entries", indices = [Index("periodKey")])
data class JournalEntry(@PrimaryKey val id: String, val reference: String, val description: String, val date: String, val periodKey: String, val currency: String, val source: String, val status: String)

@Entity(tableName = "journal_lines",
    foreignKeys = [
        ForeignKey(entity = JournalEntry::class, parentColumns = ["id"], childColumns = ["entryId"], onDelete = ForeignKey.CASCADE),
        ForeignKey(entity = Account::class, parentColumns = ["code"], childColumns = ["accountCode"], onDelete = ForeignKey.RESTRICT)
    ],
    indices = [Index(value = ["entryId"]), Index(value = ["accountCode"])])
data class JournalLine(@PrimaryKey(autoGenerate = true) val id: Long = 0, val entryId: String, val accountCode: String, val side: String, val amountMinor: Long, val currency: String)

@Entity(tableName = "fiscal_periods")
data class FiscalPeriod(@PrimaryKey val key: String, val status: String, val openedAt: Long, val closedAt: Long? = null, val entryCount: Int? = null, val note: String = "")

@Entity(tableName = "audit_events")
data class AuditEvent(@PrimaryKey val id: String, val type: String, val detail: String, val createdAt: Long = System.currentTimeMillis())

@Dao
interface SpiderDao {
    @Query("SELECT * FROM card_categories ORDER BY name") fun categories(): Flow<List<CardCategory>>
    @Insert suspend fun addCategory(row: CardCategory): Long
    @Query("SELECT * FROM points_of_sale ORDER BY name") fun points(): Flow<List<PointOfSale>>
    @Insert suspend fun addPoint(row: PointOfSale): Long
    @Query("SELECT * FROM expenses ORDER BY date DESC") fun expenses(): Flow<List<Expense>>
    @Insert suspend fun addExpense(row: Expense)
    @Query("SELECT * FROM partners ORDER BY name") fun partners(): Flow<List<Partner>>
    @Query("SELECT * FROM partners") suspend fun partnersNow(): List<Partner>
    @Insert suspend fun addPartner(row: Partner): Long
    @Query("SELECT * FROM journal_entries ORDER BY date DESC") fun entries(): Flow<List<JournalEntry>>
    @Query("SELECT * FROM journal_entries WHERE periodKey = :key") suspend fun entriesForPeriod(key: String): List<JournalEntry>
    @Query("SELECT * FROM journal_lines WHERE entryId = :id") suspend fun linesForEntry(id: String): List<JournalLine>
    @Insert suspend fun addEntry(row: JournalEntry)
    @Insert suspend fun addLines(rows: List<JournalLine>)
    @Query("SELECT * FROM accounts WHERE code = :code AND active = 1 LIMIT 1") suspend fun account(code: String): Account?
    @Query("SELECT * FROM accounts ORDER BY code") fun accounts(): Flow<List<Account>>
    @Insert(onConflict = OnConflictStrategy.IGNORE) suspend fun seedAccounts(rows: List<Account>)
    @Query("SELECT * FROM fiscal_periods WHERE key = :key LIMIT 1") suspend fun period(key: String): FiscalPeriod?
    @Query("SELECT * FROM fiscal_periods ORDER BY key DESC") fun periods(): Flow<List<FiscalPeriod>>
    @Insert(onConflict = OnConflictStrategy.IGNORE) suspend fun addPeriod(row: FiscalPeriod)
    @Update suspend fun updatePeriod(row: FiscalPeriod)
    @Insert suspend fun audit(row: AuditEvent)
    @Query("SELECT COUNT(*) FROM card_categories") fun categoryCount(): Flow<Int>
    @Query("SELECT COUNT(*) FROM points_of_sale") fun pointCount(): Flow<Int>
    @Query("SELECT COUNT(*) FROM journal_entries") fun entryCount(): Flow<Int>
    @Query("SELECT COUNT(*) FROM expenses") fun expenseCount(): Flow<Int>
}

@Database(entities = [CardCategory::class, PointOfSale::class, Expense::class, Partner::class, Account::class, JournalEntry::class, JournalLine::class, FiscalPeriod::class, AuditEvent::class], version = 1, exportSchema = true)
abstract class SpiderDatabase : RoomDatabase() {
    abstract fun dao(): SpiderDao
    companion object {
        @Volatile private var instance: SpiderDatabase? = null
        fun get(context: Context): SpiderDatabase = instance ?: synchronized(this) {
            instance ?: Room.databaseBuilder(context.applicationContext, SpiderDatabase::class.java, "spider_net_native.db").build().also { instance = it }
        }
    }
}
