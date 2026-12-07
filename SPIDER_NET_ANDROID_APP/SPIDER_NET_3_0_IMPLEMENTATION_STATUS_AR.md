# SPIDER NET 3.0 — Implementation status and release gates
Updated: 7 December 2026
Branch: feature/spider-net-3.0-build-2026-12-07
Draft PR: https://github.com/thekingshwshw-sketch/SPIDER_NET_ANDROID/pull/20

## Delivered in the current test slice
- Arabic RTL responsive application shell and 16 navigation sections.
- Local IndexedDB storage with schema versioning.
- JSON export/preview/restore with SHA-256 verification, immutable preview-byte revalidation and pre-restore snapshot.
- Integer minor-unit YER/USD money representation.
- Dated and sourced rational exchange-rate history; no automatic conversion or historical revaluation.
- Financial period creation with overlap/gap protection and prior approved snapshot requirement.
- Balanced journal entries, idempotency and reversal support.
- Sales invoice screen and posting service tied to an original receivable, inventory movement and double-entry journal.
- Collection records whose unallocated portions remain pending; only explicit confirmed allocations reduce receivables and post the corresponding ledger entry.
- Partner records without assumed shares; partner movements require policy approval and explicit debit/credit account mapping; profit distribution requires an additional approval.
- Expense creation and partial/full payable settlement without re-expensing.
- Actual quantity inventory counts and locations; inventory valuation remains gated.
- Internal treasury transfers between two active ASSET accounts, within one currency and an open period, with equal debit/credit and audit trail.

## Validation
- Local Node.js suite: 36/36 passed after treasury-transfer addition.
- Local JS syntax checks: passed.
- GitHub Actions run #296: success at commit 2cd96800c3ea42004c25b96411c60568dd55df34; includes FX history, 33 core tests, legacy UI regression, debug APK and isolated v3 test APK build.
- GitHub Actions run #297: success at commit 63b887f7ae5395a51c3acee711612fd6ce8023c6; legacy UI regression, 36 core tests, JS syntax, compatibility APK, isolated 3.0 APK and artifact upload all passed.
- Latest isolated test APK artifact: 16021321119. APK SHA-256 after extraction: cf0de5b872cb4cd0e2855372d5df60d9331b8681720469f10a413d5320c576c4. The app.js and use-cases.js extracted from this APK match the checked-in source byte-for-byte.

## Explicitly incomplete; not production-ready
1. The period screen currently creates/list periods; a complete operator-facing review/closing workflow with cash, wallet, receivable, payable and inventory evidence is not yet implemented.
2. Reports are currently a journal movement summary; audited income statement, balance sheet and cash-flow reporting with account mapping and evidence are incomplete.
3. Sales returns/credit notes, full POS/customer ledgers and detailed statement workflows are incomplete.
4. Dedicated receipt/invoice A4 and 58/80mm thermal print layouts have not been validated; physical Android PrintManager and printer checks remain pending.
5. User, role and multi-user access management is not implemented; app is local-only with no cloud/device sync.
6. No live 2.1.4 user backup/JSON was provided or migrated.
7. Original Android signing keystore was not provided. The test build uses an isolated .v3test application ID suffix and must not be treated as an update to the installed application.
8. Actual Android phone persistence, upgrade safety, backup/restore and print dialog validation remain release gates.

## Accounting restrictions
- No opening cash, stock, partner share, debt allocation or FX rate is invented.
- Unallocated historical receipts are not assigned to invoices automatically.
- Inventory valuation, sales revenue recognition, consignment recognition, cash/stock variance treatment, reserve/distribution policy, FX policy and period reopening remain disabled until explicit policy approvals are recorded.
- No historical records are edited/deleted and no production migration is included.

## Required next engineering phases
- Complete period review/close snapshots with account-by-account balances and evidence records.
- Finish formal reports and drill-through source links.
- Implement returns and complete POS/customer statement flows.
- Complete print templates and Android native print cleanup for 3.0.
- Run device acceptance on a separate test install with a verified user backup copy.
- Only then prepare a signed release path after signing-key/identity decision.


## هوية SPIDER NET 3.0 — اعتماد 8 ديسمبر 2026
- الثيم المعتمد: Nocturne.
- وضع العرض الافتراضي: Light.
- أسلوب الفواتير: Premium.
- كثافة البيانات: Dense.
- أضيف ملف التصميم المرجعي: `design/nocturne-light-dense.css`.
- أضيفت أداة بناء `tools/apply_nocturne_design.py` لتطبيق ملف CSS على مدخل v3 بعد فك `v3-source-bundle.tar.xz.b64`، لأن التطبيق التجريبي يحمّل `assets/v3/index.html` وليس واجهة التوافق `assets/index.html`.
- أضيفت خطوة في GitHub Actions لتطبيق الهوية قبل فحوصات البناء وتجميع APK.
- حُدّثت خريطة التصميم ودليل الهوية. بقي ملف 2.1.4 القديم على مظهره ومساره حفاظًا على التوافق.
- حدود التغيير: طبقة عرض CSS، وسم HTML الخاص بالثيم، meta theme-color، ورابط stylesheet فقط. لا تغيير في domain services أو المحاسبة أو قاعدة البيانات أو النسخ والاستعادة.
- تحقق محلي محدود: تحليل صياغة Python للأداة واختبارها على HTML تجريبي معزول نجحا. لم يُنفذ حتى الآن بناء APK بعد هذا التعديل، ولم تظهر نتيجة CI مرتبطة بأحدث commit؛ لذلك لا تُعد الهوية مجتازة بعد اختبار التشغيل الفعلي.
- أضيف اختبار واجهة بصري مستقل لمدخل 3.0 `tools/nocturne_v3_smoke_test.mjs` للتحقق من تحميل ورقة التصميم، رموز اللون، خلفية Light، كثافة الجدول، لون الزر الأساسي، وخلفية معاينة الفاتورة. أضيف الاختبار إلى GitHub Actions بعد اختبار واجهة التوافق القديمة.
