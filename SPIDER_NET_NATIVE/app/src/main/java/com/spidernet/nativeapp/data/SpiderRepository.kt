package com.spidernet.nativeapp.data

import androidx.room.withTransaction
import com.spidernet.nativeapp.domain.AccountingRules
import com.spidernet.nativeapp.domain.LineAmount
import java.time.LocalDate
import java.time.YearMonth
import java.util.UUID
import kotlinx.coroutines.flow.Flow

class SpiderRepository(private val db: SpiderDatabase) {
    private val dao = db.dao()
    val categories: Flow<List<CardCategory>> = dao.categories()
    val points: Flow<List<PointOfSale>> = dao.points()
    val expenses: Flow<List<Expense>> = dao.expenses()
    val partners: Flow<List<Partner>> = dao.partners()
    val entries: Flow<List<JournalEntry>> = dao.entries()
    val periods: Flow<List<FiscalPeriod>> = dao.periods()
    val accounts: Flow<List<Account>> = dao.accounts()
    val categoryCount = dao.categoryCount()
    val pointCount = dao.pointCount()
    val entryCount = dao.entryCount()
    val expenseCount = dao.expenseCount()

    suspend fun initialize() {
        dao.seedAccounts(listOf(
            Account("1000","الصندوق النقدي","ASSET","DEBIT"),
            Account("1010","التحويلات والمحافظ","ASSET","DEBIT"),
            Account("1100","ذمم نقاط البيع","ASSET","DEBIT"),
            Account("1110","ذمم مبيعات المحافظ","ASSET","DEBIT"),
            Account("1180","تحصيلات معلقة","ASSET","DEBIT"),
            Account("1200","مخزون الكروت الرئيسي","ASSET","DEBIT"),
            Account("1220","مخزون لدى نقاط البيع","ASSET","DEBIT"),
            Account("2000","التزامات وفواتير مستحقة","LIABILITY","CREDIT"),
            Account("2100","مبالغ مستحقة للشركاء","LIABILITY","CREDIT"),
            Account("3000","حقوق ملكية افتتاحية","EQUITY","CREDIT"),
            Account("3100","رأس مال الشركاء","EQUITY","CREDIT"),
            Account("3200","مسحوبات الشركاء","EQUITY","DEBIT"),
            Account("4000","إيرادات بيع الكروت","REVENUE","CREDIT"),
            Account("4100","إيرادات المحافظ","REVENUE","CREDIT"),
            Account("5000","تكلفة الكروت المباعة","EXPENSE","DEBIT"),
            Account("6000","مصروفات تشغيلية","EXPENSE","DEBIT"),
            Account("6100","مصروفات غير مصنفة","EXPENSE","DEBIT"),
            Account("6200","مصروفات دفعها الشريك","EXPENSE","DEBIT")
        ))
        dao.addPeriod(FiscalPeriod(YearMonth.now().toString(), "OPEN", System.currentTimeMillis()))
    }

    suspend fun addCategory(name: String, face: String, cost: String, qty: String, currency: String) {
        val clean = name.trim()
        require(clean.isNotEmpty()) { "أدخل اسم الفئة" }
        val faceMinor = AccountingRules.parseMinor(face, currency)
        val costMinor = AccountingRules.parseMinor(cost, currency)
        val count = qty.toLongOrNull() ?: throw IllegalArgumentException("الكمية غير صحيحة")
        require(count >= 0) { "الكمية لا تكون سالبة" }
        db.withTransaction {
            val id = dao.addCategory(CardCategory(name=clean,faceMinor=faceMinor,costMinor=costMinor,openingQty=count,currency=currency))
            log("CREATE_CATEGORY", "إضافة فئة " + clean + " رقم " + id)
        }
    }

    suspend fun addPoint(name: String, owner: String, phone: String, area: String) {
        val clean = name.trim()
        require(clean.isNotEmpty()) { "أدخل اسم نقطة البيع" }
        db.withTransaction {
            val id = dao.addPoint(PointOfSale(name=clean,owner=owner.trim(),phone=phone.trim(),area=area.trim()))
            log("CREATE_POS", "إضافة نقطة بيع " + clean + " رقم " + id)
        }
    }

    suspend fun addPartner(name: String, percent: Int) {
        val clean = name.trim()
        require(clean.isNotEmpty()) { "أدخل اسم الشريك" }
        require(percent in 1..100) { "نسبة الشريك بين 1 و100" }
        db.withTransaction {
            val all = dao.partnersNow()
            require(all.none { it.name.equals(clean, true) }) { "اسم الشريك موجود مسبقاً" }
            require(all.sumOf { it.sharePercent } + percent <= 100) { "مجموع الحصص يتجاوز 100%" }
            val id = dao.addPartner(Partner(name=clean,sharePercent=percent))
            log("CREATE_PARTNER", "إضافة شريك " + clean + " بنسبة " + percent + "% رقم " + id)
        }
    }

    suspend fun addExpense(title: String, amount: String, currency: String, paid: Boolean, note: String) {
        val clean = title.trim()
        require(clean.isNotEmpty()) { "أدخل وصف المصروف" }
        val minor = AccountingRules.parseMinor(amount, currency)
        val date = LocalDate.now()
        val key = YearMonth.from(date).toString()
        val entryId = UUID.randomUUID().toString()
        db.withTransaction {
            val existing = dao.period(key)
            if (existing?.status == "CLOSED") throw IllegalStateException("الفترة " + key + " مغلقة")
            dao.addPeriod(existing ?: FiscalPeriod(key,"OPEN",System.currentTimeMillis()))
            val debit = "6000"
            val credit = if (paid) "1000" else "2000"
            require(dao.account(debit) != null && dao.account(credit) != null) { "دليل الحسابات غير جاهز" }
            dao.addExpense(Expense(UUID.randomUUID().toString(),clean,minor,currency,paid,date.toString(),key,note.trim()))
            check(AccountingRules.balanced(listOf(LineAmount("DEBIT",minor,currency),LineAmount("CREDIT",minor,currency))))
            dao.addEntry(JournalEntry(entryId,"EXP-" + System.currentTimeMillis(),clean,date.toString(),key,currency,"EXPENSE","POSTED"))
            dao.addLines(listOf(
                JournalLine(entryId=entryId,accountCode=debit,side="DEBIT",amountMinor=minor,currency=currency),
                JournalLine(entryId=entryId,accountCode=credit,side="CREDIT",amountMinor=minor,currency=currency)
            ))
            log("CREATE_EXPENSE", "مصروف " + clean + " بقيمة " + amount + " " + currency)
        }
    }

    suspend fun addManualJournal(description: String, amount: String, currency: String, debit: String, credit: String) {
        val clean = description.trim()
        require(clean.isNotEmpty()) { "أدخل بيان القيد" }
        require(debit != credit) { "اختر حسابين مختلفين" }
        val minor = AccountingRules.parseMinor(amount,currency)
        val date = LocalDate.now()
        val key = YearMonth.from(date).toString()
        val id = UUID.randomUUID().toString()
        require(AccountingRules.balanced(listOf(LineAmount("DEBIT",minor,currency),LineAmount("CREDIT",minor,currency))))
        db.withTransaction {
            if (dao.period(key)?.status == "CLOSED") throw IllegalStateException("الفترة " + key + " مغلقة")
            require(dao.account(debit) != null) { "الحساب المدين غير صالح" }
            require(dao.account(credit) != null) { "الحساب الدائن غير صالح" }
            dao.addPeriod(FiscalPeriod(key,"OPEN",System.currentTimeMillis()))
            dao.addEntry(JournalEntry(id,"JV-" + System.currentTimeMillis(),clean,date.toString(),key,currency,"MANUAL","POSTED"))
            dao.addLines(listOf(
                JournalLine(entryId=id,accountCode=debit,side="DEBIT",amountMinor=minor,currency=currency),
                JournalLine(entryId=id,accountCode=credit,side="CREDIT",amountMinor=minor,currency=currency)
            ))
            log("POST_JOURNAL", "قيد يدوي " + clean)
        }
    }

    suspend fun closeCurrentPeriod() {
        val key = YearMonth.now().toString()
        db.withTransaction {
            val p = dao.period(key) ?: FiscalPeriod(key,"OPEN",System.currentTimeMillis())
            check(p.status != "CLOSED") { "الفترة مغلقة بالفعل" }
            dao.addPeriod(p)
            val rows = dao.entriesForPeriod(key)
            rows.forEach { row ->
                val lines = dao.linesForEntry(row.id).map { LineAmount(it.side,it.amountMinor,it.currency) }
                check(AccountingRules.balanced(lines)) { "القيد " + row.reference + " غير متوازن" }
            }
            dao.updatePeriod(p.copy(status="CLOSED",closedAt=System.currentTimeMillis(),entryCount=rows.size,note="إقفال يدوي"))
            log("CLOSE_PERIOD", "إقفال الفترة " + key + " بعد فحص " + rows.size + " قيد")
        }
    }

    private suspend fun log(type: String, detail: String) {
        dao.audit(AuditEvent(UUID.randomUUID().toString(),type,detail))
    }
}
