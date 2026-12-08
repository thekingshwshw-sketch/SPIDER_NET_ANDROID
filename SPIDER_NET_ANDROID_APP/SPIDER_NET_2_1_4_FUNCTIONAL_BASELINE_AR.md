# SPIDER NET 2.1.4 — خريطة الوظائف والتخزين والحساب والطباعة
هذا المستند مستخرج من HTML/JavaScript المضمن في APK 2.1.4، وليس من بيانات الهاتف الحية. أسماء الوظائف أدناه توثق ما يظهر في المصدر؛ لا تعني أن كل وظيفة خضعت لاختبار تفاعلي على جهاز.

## 1. مفاتيح التخزين وسلوك التعافي
- المفتاح الأساسي: spidernet_accounting_v1.
- مفتاح الثيم: spidernet_theme.
- نسخ التعافي: spidernet_accounting_v1_recovery وspidernet_accounting_v1_recovery_latest.
- schema root: version=1.
- المجموعات الافتراضية: settings, cards, pos, wallets, deliveries, consignmentSettlements, payments, walletLoads, walletSales, expenses, bills, partners, partnerMoves, stockAdjustments, cashMovements, audit, closures, journalEntries.
- يحتوي settings على تاريخ بداية النظام وتاريخ/قيمة افتتاح الصندوق وعلامات التأكيد وPIN محلي وآخر نسخة احتياطية وآخر إقفال.
- عند فشل تحليل JSON أو فساد البنية، يحاول المصدر الاحتفاظ بالنص الخام في مفاتيح التعافي، ويمنع بعض عمليات الكتابة عند وجود تعافي غير محسوم.
- النسخة لا تقدم backend أو مزامنة. LocalStorage محلي داخل WebView.
- وجود نسخة JSON خارج الجهاز لم يثبت؛ ولا يمكن استخراجها من APK.

## 2. خريطة الواجهات والوظائف
| الواجهة | وظائف المصدر الأساسية | عمليات المستخدم |
|---|---|---|
| home | home, dashboardMetric, alerts | عرض ملخص، تنبيهات، انتقالات سريعة |
| pos | posView, posTransactions | قائمة نقاط البيع والبحث/التصفية |
| pos-detail | posDetailView, wirePosDetail, simplePosStatementData, simpleOutstandingItems | كشف حركات، ديون، تحصيل محدد، طباعة وتصدير |
| cards | cardsView | فئات الكروت والتكلفة والأسعار ورصيد المخزون |
| wallets | walletsView, walletStock | أرصدة المحافظ، التحميل والبيع |
| expenses | expensesView | مصروفات، التزامات، سداد، حركات صندوق |
| partners | partnersView | حصص وحركات دفع/سحب/سداد الشريك |
| accounting | accountingView, accountingRecords, accountingTable | قيود مشتقة ويدوية، دفتر أستاذ وميزان مراجعة |
| reports | reportsView | تقارير من البيانات المسجلة |
| settings | settingsView, saveSettings, setTheme, changePin | إعدادات تاريخ/رصيد بداية وثيم وPIN ونسخ |
| audit | auditView, addAudit, undoDeletedTransaction | سجل تغييرات وتراجع عن بعض الحذف |

### مجموعة العمليات/الخدمات
- إنشاء وإدارة بيانات الأساس: addCard, addPos, addWallet, editPartner.
- مبيعات وتسليمات: addDelivery, editDelivery, addConsignmentSettlement.
- تحصيلات: addPayment, paySpecificDebt, editPayment.
- المحافظ: addLoad, addWalletSale.
- النقدية والمصروفات: addCashMovement, addExpense, addBill, editBill, payBill.
- الشركاء: addPartnerMove.
- المخزون: adjustStock.
- المحاسبة: addJournalEntry, reverseJournalEntry.
- المستندات: statement, printOperation, printBill, printExpense, printAccounting, printDeliveryBatchInvoice, printPosStatement, exportPosImage.
- البيانات: load, save, persist, backup, restore, applyBackupText, preserveRecovery, restoreCommittedState, exportAudit.
- التوجيه: renderNav, render, runAction, bindActions, showModal, closeModal, formModal.

## 3. منطق الحساب الفعلي في النسخة القديمة
هذه صيغ الدوال الموجودة في المصدر، وليست قواعد محاسبية معتمدة لتصميم 3.0.

### 3.1 ذمم نقطة البيع
الرصيد البسيط لكل نقطة:
إجمالي التسليمات الآجلة + قيمة مبيعات/تسويات الأمانة − إجمالي تحصيلات النقطة − مردودات التسليم الآجل.

المصدر لا يخصص التحصيل إلى فاتورة معينة. لذلك لا يمكن معرفة رصيد كل فاتورة أو فترة أصل الدين من النموذج القديم؛ مجرد خصم التحصيل من إجمالي دين النقطة.

### 3.2 الصندوق
الرصيد النقدي المقدر:
رصيد الصندوق الافتتاحي + إجمالي المقبوضات النقدية منذ تاريخ خط الأساس − إجمالي المدفوعات النقدية منذ تاريخ خط الأساس.

المقبوضات تتضمن التسليمات النقدية، تحصيلات نقاط البيع نقدًا، مبيعات المحفظة التي وُسمت «مُحصّلة نقدًا»، وحركات القبض النقدي الإضافية. المدفوعات تتضمن الفواتير المسددة نقدًا، المصروفات النقدية، مسحوبات الشركاء، سداد مستحقات الشركاء نقدًا، وحركات الصرف النقدي الإضافية.

هذا لا يساوي رصيد البنك/المحافظ، ولا يثبت جردًا فعليًا للنقد.

### 3.3 الذمم والالتزامات والشركاء
- إجمالي الذمم يعرض مجموع max(0, posDebt(point)) على نقاط البيع.
- الالتزامات غير المسددة البسيطة هي مجموع الفواتير التي paid=false.
- حساب الشريك القائم من الحركات الظاهرة = paid_for_network − partner_repayment لكل شريك.
- لا تظهر هذه الصيغ وحدها كل تسويات حقوق الملكية أو الأرباح أو رأس المال.

### 3.4 المخزون
- المخزون الرئيسي يُشتق من opening − deliveries − walletLoads + stockAdjustments + consignmentReturns.
- مخزون المحفظة يُشتق من opening للمحفظة + walletLoads − walletSales.
- قيمة المخزون الرئيسية/المحافظ = الكمية الحالية غير السالبة × cost الحالي في تعريف الصنف.
- إذا تغير cost للصنف، لا يحفظ هذا المنطق تكلفة تاريخية مستقلة لكل دفعة حركة؛ لذلك قد تتغير قيمة حركات سابقة عند تغير تكلفة الصنف.
- يلزم تدقيق مخزون مادي وتكلفة قبل اعتماد أي قيمة افتتاحية أو ربح.

### 3.5 الربح التقديري التراكمي
في الدالة profitEstimate:
إيراد نقاط البيع + إيراد مبيعات المحافظ − تكلفة الكروت المباعة − المصروفات التشغيلية.

المصدر يحسب إيراد نقاط البيع من التسليمات غير الأمانة مع تسويات الأمانة، وإيراد المحافظ من قيم walletSales، وتكلفة المبيعات من الكميات مضروبة في تكلفة الصنف الحالية، والمصروفات التشغيلية من مجموع expenses وbills.

هذا تقدير تراكمي من مجموعات التشغيل، وليس نتيجة شهرية معتمدة. قبض دين سابق لا يرتبط بفاتورة محددة، وتكلفة تاريخية مستقلة غير محفوظة؛ لذلك لا يُستخدم الرقم لتوزيع الأرباح أو إقفال فترة.

### 3.6 القيد المحاسبي
accountingRecords يولد قيودًا تشغيلية مشتقة من arrays المصدر، ثم يضيف القيود اليدوية/العكسية. التوليد يرفض القيد الذي لا يتوازن، ويقرب مبالغ باستخدام JavaScript Number إلى منزلتين. تغيير مصدر معاملة قد يغيّر القيد المشتق عند إعادة توليده؛ هذا يختلف عن دفتر أستاذ مرحّل immutable.

## 4. الطباعة والتصدير
المسارات الظاهرة في الشفرة:
- printBill: طباعة فاتورة/التزام.
- printExpense: طباعة سند مصروف.
- printOperation: طباعة سند تسليم/بيع أو تحصيل أو أمانة أو بيع/تحميل محفظة أو حركة شريك أو صندوق أو مخزون أو قيد.
- printAccounting: طباعة مساحة المحاسبة/التقارير المرتبطة.
- printPosStatement: طباعة كشف نقطة البيع.
- printDeliveryBatchInvoice: فاتورة دفعة/تسليم.
- exportPosImage: تصدير صورة كشف.
- requestPrint: يحاول استخدام AndroidBackup.printPage عبر جسر Android، وإلا يستخدم window.print في المسارات الملائمة.
- CSS يحتوي قواعد @media print وصفوفًا خاصة بالطباعة مثل printing-pos وprinting-accounting وprinting-bill.

### ما لم يثبت
- لا يوجد إثبات اختبار Android PrintManager على هاتف حقيقي.
- لا يوجد إثبات اختبار طابعة حرارية أو PDF.
- لا يوجد إثبات مضبوط لمقاسات 58mm أو 80mm أو A4.
- لا نعلن اكتمال الطباعة حتى اختبار المعاينة، القص، فواصل الصفحات، اتجاه RTL، الخطوط، الأرقام، وحفظ PDF/الطابعة على جهاز فعلي.

## 5. آثار يجب مراعاتها في إعادة البناء
1. لا يمكن تحويل debt per POS إلى invoice allocations مؤكدة دون مستند/تأكيد.
2. لا يمكن التعامل مع cash balance كأنه bank/wallet liquidity.
3. لا يمكن مساواة profitEstimate بربح فترة أو cash available.
4. لا يجوز افتراض أن كل bill هو مصروف مدفوع في تاريخ الإثبات أو أن paid date هو origin date.
5. لا يجوز استنتاج تكلفة تاريخية من cost الحالي.
6. يجب حفظ قيود المصدر وتكلفته وحسابه وتاريخه عند الترحيل في 3.0، مع عكس/تصحيح بدل تعديل تاريخي.
7. يجب أن تكون backup/import عملية تحقق أولًا، ثم معاينة، ثم موافقة منفصلة، ثم استبدال ذري قابل للرجوع.

## 6. طريقة الاستخدام في 3.0
هذا الملف مرجع توافق legacy فقط. لا تنقل المعادلات غير الموثوقة إلى Domain Services مباشرة. اكتب Golden Tests لكل حالة مالية، وعرّف المخرجات المقبولة مع السياسة المحاسبية المعتمدة قبل تفعيلها.
