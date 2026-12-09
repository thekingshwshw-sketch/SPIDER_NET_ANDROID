package com.spidernet.nativeapp.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AccountingRulesTest {
    @Test fun balancedJournalPasses() {
        assertTrue(AccountingRules.balanced(listOf(LineAmount("DEBIT",125000,"YER"),LineAmount("CREDIT",125000,"YER"))))
    }
    @Test fun unbalancedJournalFails() {
        assertFalse(AccountingRules.balanced(listOf(LineAmount("DEBIT",125000,"YER"),LineAmount("CREDIT",124999,"YER"))))
    }
    @Test fun mixedCurrenciesFail() {
        assertFalse(AccountingRules.balanced(listOf(LineAmount("DEBIT",100,"YER"),LineAmount("CREDIT",100,"USD"))))
    }
    @Test fun zeroAmountsFail() {
        assertFalse(AccountingRules.balanced(listOf(LineAmount("DEBIT",0,"YER"),LineAmount("CREDIT",0,"YER"))))
    }
    @Test fun rialAndDollarScalesStaySeparate() {
        assertEquals(1562L,AccountingRules.parseMinor("1562","YER"))
        assertEquals(5200L,AccountingRules.parseMinor("52.00","USD"))
    }
    @Test(expected=IllegalArgumentException::class)
    fun fractionalRialIsRejected() {
        AccountingRules.parseMinor("12.5","YER")
    }
}
