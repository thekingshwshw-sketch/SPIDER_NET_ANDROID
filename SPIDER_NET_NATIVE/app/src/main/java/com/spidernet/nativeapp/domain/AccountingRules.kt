package com.spidernet.nativeapp.domain

import java.math.BigDecimal
import java.math.RoundingMode

data class LineAmount(val side: String, val minor: Long, val currency: String)

object AccountingRules {
    fun balanced(lines: List<LineAmount>): Boolean {
        if (lines.size < 2) return false
        if (lines.any { it.minor <= 0L || it.side !in setOf("DEBIT", "CREDIT") || it.currency !in setOf("YER", "USD") }) return false
        if (lines.map { it.currency }.toSet().size != 1) return false
        val debit = lines.filter { it.side == "DEBIT" }.fold(BigDecimal.ZERO) { a, x -> a.add(BigDecimal.valueOf(x.minor)) }
        val credit = lines.filter { it.side == "CREDIT" }.fold(BigDecimal.ZERO) { a, x -> a.add(BigDecimal.valueOf(x.minor)) }
        return debit.compareTo(credit) == 0 && debit > BigDecimal.ZERO
    }
    fun parseMinor(raw: String, currency: String): Long {
        require(currency == "YER" || currency == "USD") { "العملة غير مدعومة" }
        val scale = if (currency == "USD") 2 else 0
        val amount = try { BigDecimal(raw.trim().replace(',', '.')).setScale(scale, RoundingMode.UNNECESSARY) }
        catch (_: NumberFormatException) { throw IllegalArgumentException("صيغة المبلغ غير صحيحة") }
        catch (_: ArithmeticException) { throw IllegalArgumentException(if (scale == 0) "YER يقبل أرقاماً صحيحة فقط" else "USD يقبل منزلتين عشريتين فقط") }
        require(amount > BigDecimal.ZERO) { "المبلغ يجب أن يكون أكبر من صفر" }
        return amount.movePointRight(scale).longValueExact()
    }
    fun major(minor: Long, currency: String) = BigDecimal.valueOf(minor, if (currency == "USD") 2 else 0)
}
