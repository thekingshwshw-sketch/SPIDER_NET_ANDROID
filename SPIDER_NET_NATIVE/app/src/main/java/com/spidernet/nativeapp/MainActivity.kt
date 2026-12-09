package com.spidernet.nativeapp

import android.app.Application
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.room.Room
import com.spidernet.nativeapp.data.*
import com.spidernet.nativeapp.domain.AccountingRules
import java.math.RoundingMode
import java.text.DecimalFormat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class SpiderNetApplication : Application() {
    lateinit var repo: SpiderRepository
    override fun onCreate() {
        super.onCreate()
        repo = SpiderRepository(SpiderDatabase.get(this))
        CoroutineScope(SupervisorJob() + Dispatchers.IO).launch { repo.initialize() }
    }
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val repo = (application as SpiderNetApplication).repo
        setContent {
            SpiderTheme {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                    SpiderApp(repo)
                }
            }
        }
    }
}

private enum class Page(val title: String) {
    HOME("الرئيسية"), POS("نقاط البيع"), STOCK("المخزون"), EXPENSES("المصروفات"),
    PARTNERS("الشركاء"), ACCOUNTING("المحاسبة"), REPORTS("التقارير"), SETTINGS("الإعدادات")
}
private enum class Edit { CATEGORY, POS, EXPENSE, PARTNER, JOURNAL }

@Composable
private fun SpiderTheme(content: @Composable () -> Unit) {
    val colors = lightColorScheme(
        primary=androidx.compose.ui.graphics.Color(0xFF4656C8),
        onPrimary=androidx.compose.ui.graphics.Color.White,
        primaryContainer=androidx.compose.ui.graphics.Color(0xFFE7E9FF),
        onPrimaryContainer=androidx.compose.ui.graphics.Color(0xFF202A76),
        secondary=androidx.compose.ui.graphics.Color(0xFF147D73),
        secondaryContainer=androidx.compose.ui.graphics.Color(0xFFDDF4EF),
        background=androidx.compose.ui.graphics.Color(0xFFF4F5F9),
        surface=androidx.compose.ui.graphics.Color.White,
        onSurface=androidx.compose.ui.graphics.Color(0xFF172033),
        onSurfaceVariant=androidx.compose.ui.graphics.Color(0xFF566176)
    )
    MaterialTheme(colorScheme=colors, content=content)
}

@Composable
private fun SpiderApp(repo: SpiderRepository) {
    var page by rememberSaveable { mutableStateOf(Page.HOME.name) }
    var editor by remember { mutableStateOf<Edit?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { repo.initialize() }
    val categories by repo.categories.collectAsState(emptyList())
    val points by repo.points.collectAsState(emptyList())
    val expenses by repo.expenses.collectAsState(emptyList())
    val partners by repo.partners.collectAsState(emptyList())
    val entries by repo.entries.collectAsState(emptyList())
    val periods by repo.periods.collectAsState(emptyList())
    val accounts by repo.accounts.collectAsState(emptyList())
    val cats by repo.categoryCount.collectAsState(0)
    val pos by repo.pointCount.collectAsState(0)
    val journals by repo.entryCount.collectAsState(0)
    val expenseCount by repo.expenseCount.collectAsState(0)
    val selected = Page.valueOf(page)

    Scaffold(bottomBar = {
        NavigationBar {
            listOf(Page.HOME,Page.POS,Page.STOCK,Page.PARTNERS,Page.ACCOUNTING).forEach {
                NavigationBarItem(selected==it,{ page=it.name },icon={ Text(it.title.take(1),fontWeight=FontWeight.Bold) },label={ Text(it.title,fontSize=10.sp,maxLines=1) })
            }
        }
    }) { pad ->
        Column(Modifier.fillMaxSize().padding(pad)) {
            Surface(shadowElevation=1.dp) {
                Row(Modifier.fillMaxWidth().padding(16.dp),horizontalArrangement=Arrangement.SpaceBetween,verticalAlignment=Alignment.CenterVertically) {
                    Column {
                        Text("SPIDER NET",fontWeight=FontWeight.Black,fontSize=18.sp,color=MaterialTheme.colorScheme.primary)
                        Text(selected.title,fontSize=12.sp,color=MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Surface(color=MaterialTheme.colorScheme.primaryContainer,shape=RoundedCornerShape(12.dp)) {
                        Text("SN",Modifier.padding(12.dp),fontWeight=FontWeight.Bold)
                    }
                }
            }
            when(selected) {
                Page.HOME -> Dashboard(cats,pos,journals,expenseCount,expenses.take(5)) { page=it.name }
                Page.POS -> BasicList("نقاط البيع","الاسم والمالك والهاتف والمنطقة","إضافة نقطة",points.map { Triple(it.name,it.owner,it.area+" • "+it.phone) }) { editor=Edit.POS }
                Page.STOCK -> BasicList("فئات المخزون","القيمة والتكلفة والكمية الافتتاحية","إضافة فئة",categories.map { Triple(it.name,money(it.faceMinor,it.currency)+" • تكلفة "+money(it.costMinor,it.currency),"الكمية: "+it.openingQty) }) { editor=Edit.CATEGORY }
                Page.EXPENSES -> BasicList("المصروفات","تسجيل المصروف وقيده محاسبياً","إضافة مصروف",expenses.map { Triple(it.title,money(it.amountMinor,it.currency),it.date+" • "+if(it.paid) "مدفوع" else "مستحق") }) { editor=Edit.EXPENSE }
                Page.PARTNERS -> PartnerList(partners) { editor=Edit.PARTNER }
                Page.ACCOUNTING -> AccountingList(entries,periods.firstOrNull(),accounts.size,{editor=Edit.JOURNAL}) {
                    scope.launch { try { repo.closeCurrentPeriod(); message="تم إقفال الفترة بعد فحص القيود." } catch(e:Exception) { message=e.message ?: "تعذر الإقفال" } }
                }
                Page.REPORTS -> Reports(entries,expenses)
                Page.SETTINGS -> Settings()
            }
        }
    }
    editor?.let { active ->
        EditorDialog(active,{editor=null}) { values ->
            scope.launch {
                try {
                    when(active) {
                        Edit.CATEGORY -> repo.addCategory(values[0],values[1],values[2],values[3],values[4])
                        Edit.POS -> repo.addPoint(values[0],values[1],values[2],values[3])
                        Edit.EXPENSE -> repo.addExpense(values[0],values[1],values[2],values[3]=="true",values[4])
                        Edit.PARTNER -> repo.addPartner(values[0],values[1].toInt())
                        Edit.JOURNAL -> repo.addManualJournal(values[0],values[1],values[2],values[3],values[4])
                    }
                    message="تم حفظ العملية في قاعدة البيانات."
                    editor=null
                } catch(e:Exception) { message=e.message ?: "تعذر الحفظ" }
            }
        }
    }
    message?.let { msg ->
        AlertDialog(onDismissRequest={message=null},title={Text("SPIDER NET")},text={Text(msg)},confirmButton={TextButton(onClick={message=null}) {Text("حسناً")}})
    }
}

@Composable
private fun Dashboard(cats:Int,pos:Int,journals:Int,expensesCount:Int,recent:List<Expense>,go:(Page)->Unit) {
    LazyColumn(contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(12.dp)) {
        item { Card(colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.primary)) {
            Column(Modifier.fillMaxWidth().padding(20.dp)) {
                Text("إدارة SPIDER NET",color=MaterialTheme.colorScheme.onPrimary.copy(alpha=.8f))
                Spacer(Modifier.height(8.dp))
                Text("العمليات والأرقام في مكان واحد",fontSize=21.sp,fontWeight=FontWeight.Bold,color=MaterialTheme.colorScheme.onPrimary)
                Text("تطبيق Android أصلي مستقل — تخزين محلي",fontSize=12.sp,color=MaterialTheme.colorScheme.onPrimary.copy(alpha=.8f))
            }
        } }
        item { Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) { Metric("فئات المخزون",cats.toString(),Modifier.weight(1f)); Metric("نقاط البيع",pos.toString(),Modifier.weight(1f)) } }
        item { Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) { Metric("القيود",journals.toString(),Modifier.weight(1f)); Metric("المصروفات",expensesCount.toString(),Modifier.weight(1f)) } }
        item { Text("الوصول السريع",fontWeight=FontWeight.Bold,fontSize=17.sp) }
        item { Row(horizontalArrangement=Arrangement.spacedBy(6.dp)) { Quick("نقاط البيع",Modifier.weight(1f)){go(Page.POS)}; Quick("المخزون",Modifier.weight(1f)){go(Page.STOCK)} } }
        item { Row(horizontalArrangement=Arrangement.spacedBy(6.dp)) { Quick("المصروفات",Modifier.weight(1f)){go(Page.EXPENSES)}; Quick("الشركاء",Modifier.weight(1f)){go(Page.PARTNERS)} } }
        item { Row(horizontalArrangement=Arrangement.spacedBy(6.dp)) { Quick("التقارير",Modifier.weight(1f)){go(Page.REPORTS)}; Quick("الإعدادات",Modifier.weight(1f)){go(Page.SETTINGS)} } }
        item { Text("آخر المصروفات",fontWeight=FontWeight.Bold) }
        if(recent.isEmpty()) item { Empty("لا توجد مصروفات مسجلة.") }
        else items(recent,key={it.id}) { RowCard(it.title,money(it.amountMinor,it.currency),it.date) }
    }
}

@Composable private fun Metric(label:String,value:String,modifier:Modifier=Modifier) {
    Card(modifier,colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)) {
        Column(Modifier.fillMaxWidth().padding(14.dp)) {
            Text(label,fontSize=12.sp,color=MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(8.dp))
            Text(value,fontSize=24.sp,fontWeight=FontWeight.Bold,color=MaterialTheme.colorScheme.primary)
        }
    }
}
@Composable private fun Quick(label:String,modifier:Modifier=Modifier,onClick:()->Unit) { OutlinedButton(onClick,modifier=modifier) { Text(label) } }
@Composable private fun BasicList(title:String,subtitle:String,action:String,rows:List<Triple<String,String,String>>,onAdd:()->Unit) {
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        ScreenAction(title,subtitle,action,onAdd)
        if(rows.isEmpty()) Empty("لا توجد بيانات مسجلة.")
        else LazyColumn(verticalArrangement=Arrangement.spacedBy(8.dp)) { items(rows) { RowCard(it.first,it.second,it.third) } }
    }
}
@Composable private fun PartnerList(rows:List<Partner>,onAdd:()->Unit) {
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        ScreenAction("الشركاء","الحصة لا تعني تسوية المصروفات أو توزيع الأرباح","إضافة شريك",onAdd)
        Text("المعروف: شريكان بنسبة 50% لكل منهما. لم تُنشأ أسماء أو أرصدة تلقائياً.",fontSize=12.sp)
        if(rows.isEmpty()) Empty("أدخل أسماء الشركاء.")
        else LazyColumn { items(rows,key={it.id}) { RowCard(it.name,it.sharePercent.toString()+"%","حصة ملكية") } }
    }
}
@Composable private fun AccountingList(rows:List<JournalEntry>,period:FiscalPeriod?,accountCount:Int,onAdd:()->Unit,onClose:()->Unit) {
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        ScreenAction("دفتر اليومية","قيود محفوظة في Room/SQLite","قيد جديد",onAdd)
        Card(colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.secondaryContainer)) {
            Column(Modifier.padding(14.dp)) {
                Text("الفترة: "+(period?.key ?: "جارٍ التهيئة"),fontWeight=FontWeight.Bold)
                Text("الحالة: "+if(period?.status=="CLOSED") "مغلقة" else "مفتوحة")
                Text("دليل الحسابات: "+accountCount+" حساباً دون أرصدة افتتاحية")
                if(period?.status!="CLOSED") OutlinedButton(onClick=onClose) { Text("إقفال الفترة الحالية") }
            }
        }
        Spacer(Modifier.height(10.dp))
        if(rows.isEmpty()) Empty("دفتر اليومية فارغ.")
        else LazyColumn(verticalArrangement=Arrangement.spacedBy(8.dp)) { items(rows,key={it.id}) { RowCard(it.description,it.reference+" • "+it.currency,it.date+" • "+it.status) } }
    }
}
@Composable private fun Reports(entries:List<JournalEntry>,expenses:List<Expense>) {
    LazyColumn(contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(10.dp)) {
        item { Text("مؤشرات السجلات المحفوظة",fontWeight=FontWeight.Bold,fontSize=18.sp) }
        item { Metric("قيود اليومية",entries.size.toString(),Modifier.fillMaxWidth()) }
        item { Metric("مصروفات YER",expenses.count{it.currency=="YER"}.toString(),Modifier.fillMaxWidth()) }
        item { Metric("مصروفات USD",expenses.count{it.currency=="USD"}.toString(),Modifier.fillMaxWidth()) }
        item { Text("لا يتم عرض صافي ربح أو ميزانية نهائية قبل اكتمال ربط العمليات بدفتر الأستاذ.",fontSize=12.sp) }
    }
}
@Composable private fun Settings() {
    Column(Modifier.fillMaxSize().padding(16.dp),verticalArrangement=Arrangement.spacedBy(10.dp)) {
        Text("SPIDER NET — Native Alpha",fontWeight=FontWeight.Bold,fontSize=18.sp)
        Text("معرّف مستقل: com.spidernet.nativeapp. لا يستبدل التطبيق القديم.")
        Text("استيراد JSON والنسخ الاحتياطي والاستعادة لم تُنقل بعد.")
        Text("لا توجد مزامنة سحابية أو إرسال بيانات إلى خادم خارجي.")
    }
}
@Composable private fun ScreenAction(title:String,subtitle:String,action:String,onClick:()->Unit) {
    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween,verticalAlignment=Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) { Text(title,fontSize=20.sp,fontWeight=FontWeight.Bold); Text(subtitle,fontSize=11.sp,color=MaterialTheme.colorScheme.onSurfaceVariant) }
        Spacer(Modifier.width(8.dp))
        Button(onClick) { Text(action,maxLines=1) }
    }
    Spacer(Modifier.height(14.dp))
}
@Composable private fun Empty(text:String) {
    Card(colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)) { Text(text,Modifier.fillMaxWidth().padding(18.dp),color=MaterialTheme.colorScheme.onSurfaceVariant) }
}
@Composable private fun RowCard(title:String,value:String,detail:String) {
    Card(colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)) {
        Row(Modifier.fillMaxWidth().padding(14.dp),verticalAlignment=Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) { Text(title,fontWeight=FontWeight.SemiBold,maxLines=1,overflow=TextOverflow.Ellipsis); Text(detail,fontSize=11.sp,color=MaterialTheme.colorScheme.onSurfaceVariant) }
            Spacer(Modifier.width(10.dp))
            Text(value,color=MaterialTheme.colorScheme.primary,fontWeight=FontWeight.Bold,maxLines=1)
        }
    }
}
@Composable private fun EditorDialog(editor:Edit,onDismiss:()->Unit,onSave:(List<String>)->Unit) {
    var a by remember{mutableStateOf("")}; var b by remember{mutableStateOf("")}
    var c by remember{mutableStateOf("")}; var d by remember{mutableStateOf("")}
    var e by remember{mutableStateOf("")}; var currency by remember{mutableStateOf("YER")}
    var paid by remember{mutableStateOf(true)}
    var debit by remember{mutableStateOf("6000")}; var credit by remember{mutableStateOf("1000")}
    val title=when(editor){Edit.CATEGORY->"إضافة فئة";Edit.POS->"إضافة نقطة بيع";Edit.EXPENSE->"تسجيل مصروف";Edit.PARTNER->"إضافة شريك";Edit.JOURNAL->"قيد يومية مزدوج"}
    AlertDialog(onDismissRequest=onDismiss,title={Text(title)},text={
        LazyColumn(verticalArrangement=Arrangement.spacedBy(8.dp)) {
            when(editor) {
                Edit.CATEGORY -> { item{Field(a,{a=it},"اسم الفئة")};item{Field(b,{b=it},"القيمة الاسمية")};item{Field(c,{c=it},"التكلفة")};item{Field(d,{d=it},"الكمية")};item{Field(currency,{currency=it.uppercase()},"YER أو USD")} }
                Edit.POS -> { item{Field(a,{a=it},"اسم نقطة البيع")};item{Field(b,{b=it},"المالك")};item{Field(c,{c=it},"الهاتف")};item{Field(d,{d=it},"المنطقة")} }
                Edit.EXPENSE -> { item{Field(a,{a=it},"وصف المصروف")};item{Field(b,{b=it},"المبلغ")};item{Field(currency,{currency=it.uppercase()},"YER أو USD")};item{Row(verticalAlignment=Alignment.CenterVertically){Checkbox(paid,{paid=it});Text("تم الدفع فعلياً")}};item{Field(e,{e=it},"ملاحظات")} }
                Edit.PARTNER -> { item{Field(a,{a=it},"اسم الشريك")};item{Field(b,{b=it},"نسبة الملكية %")} }
                Edit.JOURNAL -> { item{Field(a,{a=it},"بيان القيد")};item{Field(b,{b=it},"المبلغ")};item{Field(currency,{currency=it.uppercase()},"YER أو USD")};item{Field(debit,{debit=it},"كود الحساب المدين")};item{Field(credit,{credit=it},"كود الحساب الدائن")} }
            }
        }
    },confirmButton={Button(onClick={
        onSave(when(editor){
            Edit.CATEGORY->listOf(a,b,c,d,currency)
            Edit.POS->listOf(a,b,c,d)
            Edit.EXPENSE->listOf(a,b,currency,paid.toString(),e)
            Edit.PARTNER->listOf(a,b)
            Edit.JOURNAL->listOf(a,b,currency,debit,credit)
        })
    }){Text("حفظ")}},dismissButton={TextButton(onClick=onDismiss){Text("إلغاء")}})
}
@Composable private fun Field(value:String,change:(String)->Unit,label:String) {
    OutlinedTextField(value,change,label={Text(label)},modifier=Modifier.fillMaxWidth(),singleLine=true)
}
private fun money(minor:Long,currency:String):String {
    val value=AccountingRules.major(minor,currency)
    val format=if(currency=="USD") "#,##0.00" else "#,##0"
    return DecimalFormat(format).apply{roundingMode=RoundingMode.UNNECESSARY}.format(value)+" "+currency
}
