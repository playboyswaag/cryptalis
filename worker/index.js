import { scanNativeAsset } from "./native-adapters.mjs";
import { monitorFlag, monitorNumber, monitorTaxPercent, sumCompleteDexLiquidity, maxCompleteShare, nativeLiquidityValue } from "./monitor-values.mjs";
import { normalizeWatchlistEntry, addWatchlistEntry, removeWatchlistEntry } from "./watchlist.mjs";
import { handleArxWebhook, handleArxSetup } from "./arx.mjs";
const LANGS = ["en","ru","es","de","fr","pt","tr","zh","ar","hi"];
const TEXT = {
  en:{title:"CRYPTALIS SECURITY ALERT",token:"Token",chain:"Network ID",contract:"Contract",liquidity:"DEX liquidity",unknown:"unknown",footer:"Automated risk indicators are not proof of fraud or a guarantee of safety.",levels:{CRITICAL:"CRITICAL",HIGH:"HIGH",MEDIUM:"MEDIUM",INFO:"INFO"}},
  ru:{title:"CRYPTALIS — ПРЕДУПРЕЖДЕНИЕ БЕЗОПАСНОСТИ",token:"Токен",chain:"ID сети",contract:"Контракт",liquidity:"Ликвидность DEX",unknown:"неизвестно",footer:"Автоматические признаки риска не доказывают мошенничество и не гарантируют безопасность.",levels:{CRITICAL:"КРИТИЧЕСКИЙ",HIGH:"ВЫСОКИЙ",MEDIUM:"СРЕДНИЙ",INFO:"ИНФО"}},
  es:{title:"CRYPTALIS — ALERTA DE SEGURIDAD",token:"Token",chain:"ID de red",contract:"Contrato",liquidity:"Liquidez DEX",unknown:"desconocida",footer:"Los indicadores automáticos no prueban fraude ni garantizan seguridad.",levels:{CRITICAL:"CRÍTICO",HIGH:"ALTO",MEDIUM:"MEDIO",INFO:"INFO"}},
  de:{title:"CRYPTALIS — SICHERHEITSWARNUNG",token:"Token",chain:"Netzwerk-ID",contract:"Vertrag",liquidity:"DEX-Liquidität",unknown:"unbekannt",footer:"Automatische Risikoindikatoren beweisen keinen Betrug und garantieren keine Sicherheit.",levels:{CRITICAL:"KRITISCH",HIGH:"HOCH",MEDIUM:"MITTEL",INFO:"INFO"}},
  fr:{title:"CRYPTALIS — ALERTE DE SÉCURITÉ",token:"Jeton",chain:"ID du réseau",contract:"Contrat",liquidity:"Liquidité DEX",unknown:"inconnue",footer:"Les indicateurs automatiques ne prouvent pas une fraude et ne garantissent pas la sécurité.",levels:{CRITICAL:"CRITIQUE",HIGH:"ÉLEVÉ",MEDIUM:"MOYEN",INFO:"INFO"}},
  pt:{title:"CRYPTALIS — ALERTA DE SEGURANÇA",token:"Token",chain:"ID da rede",contract:"Contrato",liquidity:"Liquidez DEX",unknown:"desconhecida",footer:"Indicadores automáticos não provam fraude nem garantem segurança.",levels:{CRITICAL:"CRÍTICO",HIGH:"ALTO",MEDIUM:"MÉDIO",INFO:"INFO"}},
  tr:{title:"CRYPTALIS — GÜVENLİK UYARISI",token:"Token",chain:"Ağ kimliği",contract:"Sözleşme",liquidity:"DEX likiditesi",unknown:"bilinmiyor",footer:"Otomatik risk göstergeleri dolandırıcılığı kanıtlamaz ve güvenliği garanti etmez.",levels:{CRITICAL:"KRİTİK",HIGH:"YÜKSEK",MEDIUM:"ORTA",INFO:"BİLGİ"}},
  zh:{title:"CRYPTALIS — 安全警报",token:"代币",chain:"网络 ID",contract:"合约",liquidity:"DEX 流动性",unknown:"未知",footer:"自动风险指标并不能证明欺诈，也不保证安全。",levels:{CRITICAL:"严重",HIGH:"高",MEDIUM:"中",INFO:"信息"}},
  ar:{title:"CRYPTALIS — تنبيه أمني",token:"الرمز",chain:"معرّف الشبكة",contract:"العقد",liquidity:"سيولة DEX",unknown:"غير معروف",footer:"مؤشرات المخاطر الآلية لا تثبت الاحتيال ولا تضمن السلامة.",levels:{CRITICAL:"حرج",HIGH:"مرتفع",MEDIUM:"متوسط",INFO:"معلومات"}},
  hi:{title:"CRYPTALIS — सुरक्षा चेतावनी",token:"टोकन",chain:"नेटवर्क ID",contract:"कॉन्ट्रैक्ट",liquidity:"DEX लिक्विडिटी",unknown:"अज्ञात",footer:"स्वचालित जोखिम संकेत धोखाधड़ी का प्रमाण नहीं हैं और सुरक्षा की गारंटी नहीं देते।",levels:{CRITICAL:"गंभीर",HIGH:"उच्च",MEDIUM:"मध्यम",INFO:"जानकारी"}}
};
const SIGNALS = {
  "Honeypot detected":{ru:"Honeypot обнаружен — возможна ловушка",es:"Honeypot detectado — posible trampa",de:"Honeypot erkannt — mögliche Falle",fr:"Honeypot détecté — piège possible",pt:"Honeypot detectado — possível armadilha",tr:"Honeypot tespit edildi — olası tuzak",zh:"检测到 Honeypot — 可能是陷阱",ar:"تم اكتشاف Honeypot — فخ محتمل",hi:"Honeypot मिला — संभावित जाल"},
  "Minting capability detected":{ru:"Обнаружена возможность выпуска токенов",es:"Se detectó capacidad de emisión de tokens",de:"Token-Ausgabefunktion erkannt",fr:"Capacité de création de jetons détectée",pt:"Capacidade de emissão de tokens detectada",tr:"Token basma özelliği tespit edildi",zh:"检测到代币增发能力",ar:"تم اكتشاف إمكانية إصدار الرموز",hi:"टोकन जारी करने की क्षमता मिली"},
  "Airdrop scam indicator":{ru:"Признак мошеннического airdrop",es:"Indicador de estafa de airdrop",de:"Hinweis auf Airdrop-Betrug",fr:"Indicateur d'arnaque airdrop",pt:"Indicador de golpe de airdrop",tr:"Airdrop dolandırıcılığı göstergesi",zh:"空投诈骗指标",ar:"مؤشر احتيال إسقاط جوي",hi:"एयरड्रॉप घोटाले का संकेत"},
  "Possible fake token":{ru:"Возможен поддельный токен",es:"Posible token falso",de:"Möglicherweise gefälschter Token",fr:"Jeton potentiellement faux",pt:"Possível token falso",tr:"Sahte token olabilir",zh:"可能是假代币",ar:"رمز مزيف محتمل",hi:"संभावित नकली टोकन"},
  "Creator linked to honeypot tokens":{ru:"Создатель связан с honeypot-токенами",es:"Creador vinculado a tokens honeypot",de:"Ersteller mit Honeypot-Token verbunden",fr:"Créateur lié à des jetons honeypot",pt:"Criador associado a tokens honeypot",tr:"Oluşturucu honeypot tokenlarla bağlantılı",zh:"创建者与 Honeypot 代币有关联",ar:"المنشئ مرتبط برموز Honeypot",hi:"निर्माता Honeypot टोकन से जुड़ा है"},
  "Gas abuse indicator":{ru:"Обнаружен признак злоупотребления gas",es:"Indicador de abuso de gas",de:"Hinweis auf Gas-Missbrauch",fr:"Indicateur d'abus de gas",pt:"Indicador de abuso de gas",tr:"Gas kötüye kullanım göstergesi",zh:"Gas 滥用指标",ar:"مؤشر إساءة استخدام الغاز",hi:"Gas दुरुपयोग संकेत"},
  "Personal slippage can be modified":{ru:"Персональный slippage можно менять",es:"El slippage personal puede modificarse",de:"Persönlicher Slippage ist änderbar",fr:"Le slippage personnel peut être modifié",pt:"O slippage pessoal pode ser alterado",tr:"Kişisel slippage değiştirilebilir",zh:"个人滑点可被修改",ar:"يمكن تعديل الانزلاق السعري الشخصي",hi:"व्यक्तिगत स्लिपेज बदला जा सकता है"},
  "Selling all tokens may be restricted":{ru:"Продажа всех токенов может быть ограничена",es:"La venta de todos los tokens puede estar restringida",de:"Der Verkauf aller Token kann eingeschränkt sein",fr:"La vente de tous les jetons peut être limitée",pt:"A venda de todos os tokens pode ser restrita",tr:"Tüm tokenların satışı kısıtlanabilir",zh:"可能限制卖出全部代币",ar:"قد يكون بيع جميع الرموز مقيدًا",hi:"सभी टोकन बेचने पर रोक हो सकती है"},
  "Buying may be restricted":{ru:"Покупка может быть ограничена",es:"La compra puede estar restringida",de:"Kauf kann eingeschränkt sein",fr:"L'achat peut être limité",pt:"A compra pode ser restrita",tr:"Alım kısıtlanabilir",zh:"购买可能受限",ar:"قد يكون الشراء مقيدًا",hi:"खरीद सीमित हो सकती है"},
  "Blacklist function detected":{ru:"Обнаружена функция чёрного списка",es:"Se detectó una función de lista negra",de:"Blacklist-Funktion erkannt",fr:"Fonction de liste noire détectée",pt:"Função de lista negra detectada",tr:"Kara liste işlevi tespit edildi",zh:"检测到黑名单功能",ar:"تم اكتشاف وظيفة القائمة السوداء",hi:"ब्लैकलिस्ट फ़ंक्शन मिला"},
  "Creator/owner address linked to honeypot activity":{ru:"Адрес создателя/владельца связан с honeypot",es:"La dirección del creador/propietario está vinculada a honeypot",de:"Ersteller-/Besitzeradresse mit Honeypot-Aktivität verbunden",fr:"Adresse du créateur/propriétaire liée à un honeypot",pt:"Endereço do criador/proprietário ligado a honeypot",tr:"Oluşturucu/sahip adresi honeypot ile bağlantılı",zh:"创建者/所有者地址与 Honeypot 活动有关",ar:"عنوان المنشئ/المالك مرتبط بنشاط Honeypot",hi:"निर्माता/मालिक का पता Honeypot गतिविधि से जुड़ा है"}
};
const esc = v => String(v ?? "").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const NATIVE_SIGNALS = {
  "TRONSCAN token level":{ru:"Уровень безопасности токена по TRONSCAN",es:"Nivel de seguridad del token en TRONSCAN",de:"TRONSCAN-Token-Sicherheitsstufe",fr:"Niveau de sécurité du jeton TRONSCAN",pt:"Nível de segurança do token no TRONSCAN",tr:"TRONSCAN token güvenlik seviyesi",zh:"TRONSCAN 代币安全等级",ar:"مستوى أمان الرمز في TRONSCAN",hi:"TRONSCAN टोकन सुरक्षा स्तर"},
  "Supply can be increased":{ru:"Возможен дополнительный выпуск токенов",es:"La oferta de tokens puede aumentarse",de:"Das Token-Angebot kann erhöht werden",fr:"L’offre de jetons peut être augmentée",pt:"A oferta de tokens pode ser aumentada",tr:"Token arzı artırılabilir",zh:"代币供应量可以增加",ar:"يمكن زيادة المعروض من الرموز",hi:"टोकन आपूर्ति बढ़ाई जा सकती है"},
  "Blacklist capability":{ru:"Есть возможность блокировки адресов",es:"Existe capacidad de lista negra",de:"Blacklist-Funktion vorhanden",fr:"Fonction de liste noire présente",pt:"Há capacidade de lista negra",tr:"Kara liste özelliği mevcut",zh:"存在黑名单功能",ar:"توجد إمكانية للقائمة السوداء",hi:"ब्लैकलिस्ट क्षमता मौजूद है"},
  "Source code open":{ru:"Исходный код контракта открыт",es:"El código fuente del contrato está abierto",de:"Quellcode des Vertrags ist offen",fr:"Le code source du contrat est ouvert",pt:"O código-fonte do contrato está aberto",tr:"Sözleşme kaynak kodu açık",zh:"合约源代码已公开",ar:"مصدر العقد مفتوح",hi:"कॉन्ट्रैक्ट का सोर्स कोड खुला है"},
  "Name or symbol contains URL":{ru:"В названии или символе токена есть URL",es:"El nombre o símbolo del token contiene una URL",de:"Name oder Symbol des Tokens enthält eine URL",fr:"Le nom ou le symbole du jeton contient une URL",pt:"O nome ou símbolo do token contém uma URL",tr:"Token adı veya sembolünde URL var",zh:"代币名称或符号包含网址",ar:"اسم الرمز أو رمزه يحتوي على رابط",hi:"टोकन नाम या प्रतीक में URL है"},
  "Minting enabled":{ru:"Разрешён выпуск новых токенов",es:"La emisión de nuevos tokens está habilitada",de:"Das Prägen neuer Token ist aktiviert",fr:"La création de nouveaux jetons est activée",pt:"A emissão de novos tokens está habilitada",tr:"Yeni token basımı etkin",zh:"已启用增发代币",ar:"إصدار رموز جديدة مفعّل",hi:"नए टोकन जारी करना सक्षम है"},
  "Mint authority present":{ru:"Есть полномочие выпуска токенов",es:"Existe autoridad para emitir tokens",de:"Mint-Berechtigung vorhanden",fr:"Autorité de création présente",pt:"Há autoridade de emissão",tr:"Token basma yetkisi mevcut",zh:"存在铸币权限",ar:"توجد صلاحية إصدار الرموز",hi:"टोकन जारी करने का अधिकार मौजूद है"},
  "Freeze authority present":{ru:"Есть полномочие замораживать аккаунты токенов",es:"Existe autoridad para congelar cuentas de tokens",de:"Freeze-Berechtigung für Token-Konten vorhanden",fr:"Autorité de gel des comptes de jetons présente",pt:"Há autoridade para congelar contas de tokens",tr:"Token hesaplarını dondurma yetkisi mevcut",zh:"存在冻结代币账户的权限",ar:"توجد صلاحية لتجميد حسابات الرموز",hi:"टोकन खातों को फ्रीज़ करने का अधिकार मौजूद है"},
  "Largest token account share":{en:"Largest token account share (not beneficial-owner concentration)",ru:"Доля крупнейшего аккаунта токена (не бенефициарного владельца)",es:"Participación de la mayor cuenta de tokens (no del propietario efectivo)",de:"Anteil des größten Token-Kontos (nicht des wirtschaftlichen Eigentümers)",fr:"Part du plus grand compte de jetons (pas du bénéficiaire effectif)",pt:"Participação da maior conta de tokens (não do beneficiário efetivo)",tr:"En büyük token hesabının payı (gerçek sahibin değil)",zh:"最大代币账户占比（并非实际受益所有人）",ar:"حصة أكبر حساب للرمز (وليست حصة المالك المستفيد)",hi:"सबसे बड़े टोकन खाते का हिस्सा (लाभकारी मालिक का नहीं)"},
  "Issuer global freeze enabled":{ru:"Эмитент включил глобальную заморозку токенов",es:"El emisor activó la congelación global de tokens",de:"Der Emittent hat den globalen Token-Freeze aktiviert",fr:"L’émetteur a activé le gel global des jetons",pt:"O emissor ativou o congelamento global de tokens",tr:"İhraççı küresel token dondurmayı etkinleştirdi",zh:"发行方已启用代币全局冻结",ar:"فعّل المُصدر التجميد العام للرموز",hi:"जारीकर्ता ने टोकन ग्लोबल फ्रीज़ सक्षम किया"},
  "Issuer clawback enabled":{ru:"Эмитент может отзывать выпущенные токены",es:"El emisor puede recuperar tokens emitidos",de:"Der Emittent kann ausgegebene Token zurückholen",fr:"L’émetteur peut récupérer les jetons émis",pt:"O emissor pode recuperar tokens emitidos",tr:"İhraççı çıkarılan tokenları geri alabilir",zh:"发行方可以收回已发行代币",ar:"يمكن للمُصدر استرداد الرموز المُصدرة",hi:"जारीकर्ता जारी किए गए टोकन वापस ले सकता है"},
  "Authorized trust lines required":{ru:"Для хранения токена требуется разрешение эмитента",es:"Se requiere autorización del emisor para mantener el token",de:"Zum Halten des Tokens ist eine Emittentenfreigabe erforderlich",fr:"L’autorisation de l’émetteur est requise pour détenir le jeton",pt:"É necessária autorização do emissor para manter o token",tr:"Token tutmak için ihraççı onayı gerekir",zh:"持有该代币需要发行方授权",ar:"يلزم تفويض المُصدر للاحتفاظ بالرمز",hi:"टोकन रखने के लिए जारीकर्ता की अनुमति आवश्यक है"},
  "Issuer permanently gave up freeze ability":{ru:"Эмитент навсегда отказался от возможности заморозки",es:"El emisor renunció permanentemente a la capacidad de congelar",de:"Der Emittent hat dauerhaft auf die Freeze-Funktion verzichtet",fr:"L’émetteur a définitivement renoncé au gel",pt:"O emissor renunciou permanentemente à capacidade de congelar",tr:"İhraççı dondurma yetkisinden kalıcı olarak vazgeçti",zh:"发行方已永久放弃冻结权限",ar:"تخلى المُصدر نهائيًا عن صلاحية التجميد",hi:"जारीकर्ता ने फ्रीज़ अधिकार स्थायी रूप से छोड़ दिया"},
  "Default rippling enabled":{ru:"Включён стандартный rippling",es:"El rippling predeterminado está habilitado",de:"Standardmäßiges Rippling ist aktiviert",fr:"Le rippling par défaut est activé",pt:"O rippling padrão está habilitado",tr:"Varsayılan rippling etkin",zh:"已启用默认 Ripple 路由",ar:"تم تفعيل التوجيه الافتراضي",hi:"डिफ़ॉल्ट रिपलिंग सक्षम है"},
  "Trust-line scan complete":{ru:"Проверка всех trust line завершена",es:"Análisis completo de líneas de confianza",de:"Trustline-Prüfung abgeschlossen",fr:"Analyse complète des lignes de confiance",pt:"Verificação completa das linhas de confiança",tr:"Trust line taraması tamamlandı",zh:"信任线扫描已完成",ar:"اكتمل فحص خطوط الثقة",hi:"ट्रस्ट लाइन स्कैन पूरा हुआ"},
  "Matching trust lines":{ru:"Количество соответствующих trust line",es:"Líneas de confianza coincidentes",de:"Passende Trustlines",fr:"Lignes de confiance correspondantes",pt:"Linhas de confiança correspondentes",tr:"Eşleşen trust line sayısı",zh:"匹配的信任线数量",ar:"عدد خطوط الثقة المطابقة",hi:"मिलती-जुलती ट्रस्ट लाइन्स"},
  "Frozen matching trust lines":{ru:"Замороженные trust line",es:"Líneas de confianza congeladas",de:"Eingefrorene Trustlines",fr:"Lignes de confiance gelées",pt:"Linhas de confiança congeladas",tr:"Dondurulmuş trust line sayısı",zh:"被冻结的信任线数量",ar:"عدد خطوط الثقة المجمدة",hi:"फ्रीज़ की गई ट्रस्ट लाइन्स"},
  "Largest trust-line balance share":{ru:"Доля крупнейшего баланса trust line",es:"Participación del mayor saldo de trust line",de:"Anteil des größten Trustline-Guthabens",fr:"Part du plus grand solde de trust line",pt:"Participação do maior saldo de trust line",tr:"En büyük trust line bakiyesi payı",zh:"最大信任线余额占比",ar:"حصة أكبر رصيد في خط الثقة",hi:"सबसे बड़े ट्रस्ट लाइन बैलेंस का हिस्सा"},
  "Metadata source":{ru:"Источник метаданных токена",es:"Fuente de metadatos del token",de:"Metadatenquelle des Tokens",fr:"Source des métadonnées du jeton",pt:"Fonte dos metadados do token",tr:"Token meta veri kaynağı",zh:"代币元数据来源",ar:"مصدر البيانات الوصفية للرمز",hi:"टोकन मेटाडेटा स्रोत"},
  "Hidden owner detected":{ru:"Обнаружен скрытый владелец",es:"Se detectó un propietario oculto",de:"Versteckter Eigentümer erkannt",fr:"Propriétaire caché détecté",pt:"Proprietário oculto detectado",tr:"Gizli sahip tespit edildi",zh:"检测到隐藏所有者",ar:"تم اكتشاف مالك مخفي",hi:"छिपा हुआ मालिक मिला"},
  "Trading tax can be modified":{ru:"Налог на торговлю можно изменять",es:"El impuesto de negociación puede modificarse",de:"Die Handelssteuer kann geändert werden",fr:"La taxe de transaction peut être modifiée",pt:"A taxa de negociação pode ser alterada",tr:"İşlem vergisi değiştirilebilir",zh:"交易税可以被修改",ar:"يمكن تعديل ضريبة التداول",hi:"ट्रेडिंग टैक्स बदला जा सकता है"},
  "Token transfers can be paused":{ru:"Переводы токенов можно приостановить",es:"Las transferencias de tokens pueden pausarse",de:"Token-Transfers können pausiert werden",fr:"Les transferts de jetons peuvent être suspendus",pt:"As transferências de tokens podem ser pausadas",tr:"Token transferleri duraklatılabilir",zh:"代币转账可以暂停",ar:"يمكن إيقاف تحويلات الرموز مؤقتًا",hi:"टोकन ट्रांसफर रोके जा सकते हैं"},
  "Ownership can be reclaimed":{ru:"Владелец может вернуть себе права владения",es:"La propiedad puede recuperarse",de:"Eigentum kann zurückerlangt werden",fr:"La propriété peut être reprise",pt:"A propriedade pode ser recuperada",tr:"Sahiplik geri alınabilir",zh:"所有权可以被收回",ar:"يمكن استعادة الملكية",hi:"स्वामित्व वापस लिया जा सकता है"},
  "Owner can change token balances":{ru:"Владелец может изменять балансы токенов",es:"El propietario puede cambiar los saldos de tokens",de:"Der Eigentümer kann Token-Guthaben ändern",fr:"Le propriétaire peut modifier les soldes de jetons",pt:"O proprietário pode alterar saldos de tokens",tr:"Sahip token bakiyelerini değiştirebilir",zh:"所有者可以更改代币余额",ar:"يمكن للمالك تغيير أرصدة الرموز",hi:"मालिक टोकन बैलेंस बदल सकता है"},
  "Self-destruct capability detected":{ru:"Обнаружена функция самоуничтожения контракта",es:"Se detectó capacidad de autodestrucción del contrato",de:"Selbstzerstörungsfunktion des Vertrags erkannt",fr:"Capacité d’autodestruction du contrat détectée",pt:"Capacidade de autodestruição do contrato detectada",tr:"Sözleşmede kendini yok etme özelliği tespit edildi",zh:"检测到合约自毁能力",ar:"تم اكتشاف إمكانية التدمير الذاتي للعقد",hi:"कॉन्ट्रैक्ट में सेल्फ-डिस्ट्रक्ट क्षमता मिली"},
  "Anti-whale limits can be modified":{ru:"Ограничения Anti-Whale можно изменять",es:"Los límites anti-ballena pueden modificarse",de:"Anti-Whale-Limits können geändert werden",fr:"Les limites anti-whale peuvent être modifiées",pt:"Os limites anti-whale podem ser alterados",tr:"Anti-whale sınırları değiştirilebilir",zh:"反巨鲸限制可以修改",ar:"يمكن تعديل حدود مكافحة الحيتان",hi:"एंटी-व्हेल सीमाएँ बदली जा सकती हैं"},
  "Source code is not verified":{ru:"Исходный код контракта не подтверждён",es:"El código fuente del contrato no está verificado",de:"Der Quellcode des Vertrags ist nicht verifiziert",fr:"Le code source du contrat n’est pas vérifié",pt:"O código-fonte do contrato não está verificado",tr:"Sözleşme kaynak kodu doğrulanmamış",zh:"合约源代码未经验证",ar:"مصدر العقد غير موثق",hi:"कॉन्ट्रैक्ट का सोर्स कोड सत्यापित नहीं है"},
  "Holder concentration risk detected":{ru:"Обнаружена высокая концентрация токенов у одного держателя",es:"Se detectó una alta concentración de tokens en un titular",de:"Hohe Token-Konzentration bei einem Inhaber erkannt",fr:"Forte concentration de jetons chez un détenteur détectée",pt:"Alta concentração de tokens em um único titular detectada",tr:"Tek bir tutucuda yüksek token yoğunluğu tespit edildi",zh:"检测到单一持有者持有大量代币",ar:"تم اكتشاف تركّز مرتفع للرموز لدى حامل واحد",hi:"एक धारक के पास टोकन का उच्च संकेंद्रण मिला"}
};
function signalText(name, lang) {
  if (NATIVE_SIGNALS[name]) return NATIVE_SIGNALS[name][lang] || name;
  if (SIGNALS[name]) return SIGNALS[name][lang] || name;
  let m;
  if ((m=name.match(/^(Creator[/]owner|Creator|Owner) address linked to honeypot activity$/))) {
    return ({ru:"Адрес создателя/владельца связан с активностью Honeypot",es:"La dirección del creador/propietario está vinculada a actividad honeypot",de:"Ersteller-/Besitzeradresse ist mit Honeypot-Aktivität verbunden",fr:"L'adresse du créateur/propriétaire est liée à une activité honeypot",pt:"O endereço do criador/proprietário está ligado a atividade honeypot",tr:"Oluşturucu/sahip adresi honeypot etkinliğiyle bağlantılı",zh:"创建者/所有者地址与 Honeypot 活动有关",ar:"عنوان المنشئ/المالك مرتبط بنشاط Honeypot",hi:"निर्माता/मालिक का पता Honeypot गतिविधि से जुड़ा है"}[lang] || name);
  }
  if ((m=name.match(/^(Creator[/]owner|Creator|Owner) address has malicious-activity indicators/))) {
    const role = lang==="ru" ? ({Creator:"Адрес создателя",Owner:"Адрес владельца","Creator/owner":"Адрес создателя/владельца"}[m[1]]) : ({es:"Dirección",de:"Adresse",fr:"Adresse",pt:"Endereço",tr:"Adres",zh:"地址",ar:"عنوان",hi:"पता"}[lang] || "Address");
    const suffix = ({ru:"имеет признаки вредоносной активности",es:"presenta indicadores de actividad maliciosa",de:"zeigt Hinweise auf bösartige Aktivitäten",fr:"présente des indicateurs d'activité malveillante",pt:"apresenta indicadores de atividade maliciosa",tr:"kötü amaçlı etkinlik göstergeleri içeriyor",zh:"存在恶意活动迹象",ar:"تظهر عليه مؤشرات نشاط ضار",hi:"में दुर्भावनापूर्ण गतिविधि के संकेत हैं"}[lang] || "has malicious-activity indicators");
    return role+" "+suffix;
  }
  if ((m=name.match(/^(Creator[/]owner|Creator|Owner) address is marked as sanctioned/))) {
    const role = ({ru:"Адрес создателя/владельца",es:"Dirección del creador/propietario",de:"Ersteller-/Besitzeradresse",fr:"Adresse du créateur/propriétaire",pt:"Endereço do criador/proprietário",tr:"Oluşturucu/sahip adresi",zh:"创建者/所有者地址",ar:"عنوان المنشئ/المالك",hi:"निर्माता/मालिक का पता"}[lang] || "Creator/owner address");
    return role+" "+({ru:"отмечен как санкционный",es:"marcada como sancionada",de:"als sanktioniert markiert",fr:"signalée comme sanctionnée",pt:"marcado como sancionado",tr:"yaptırım listesinde işaretli",zh:"被标记为受制裁",ar:"مُدرج ضمن العقوبات",hi:"प्रतिबंधित के रूप में चिह्नित"}[lang]||"is marked as sanctioned");
  }
  if ((m=name.match(/^(Creator[/]owner|Creator|Owner) address created ([0-9.]+) contract[(]s[)] flagged as malicious/))) {
    return ({ru:"Адрес создателя/владельца создал "+m[2]+" контракт(ов), отмеченных как вредоносные",es:"La dirección del creador/propietario creó "+m[2]+" contrato(s) marcados como maliciosos",de:"Ersteller-/Besitzeradresse erstellte "+m[2]+" als bösartig markierte Verträge",fr:"L'adresse du créateur/propriétaire a créé "+m[2]+" contrat(s) signalé(s) comme malveillant(s)",pt:"O endereço do criador/proprietário criou "+m[2]+" contrato(s) sinalizado(s) como malicioso(s)",tr:"Oluşturucu/sahip adresi kötü amaçlı işaretlenmiş "+m[2]+" sözleşme oluşturdu",zh:"创建者/所有者地址创建了 "+m[2]+" 个被标记为恶意的合约",ar:"أنشأ عنوان المنشئ/المالك "+m[2]+" عقدًا تم تصنيفها على أنها ضارة",hi:"निर्माता/मालिक के पते ने "+m[2]+" दुर्भावनापूर्ण चिह्नित कॉन्ट्रैक्ट बनाए"}[lang] || name);
  }
  if ((m=name.match(/^(Very high|High) (buy|sell) tax: ([0-9.]+%)/))) {
    const side=({buy:{ru:"покупки",es:"compra",de:"Kauf",fr:"achat",pt:"compra",tr:"alış",zh:"买入",ar:"الشراء",hi:"खरीद"},sell:{ru:"продажи",es:"venta",de:"Verkauf",fr:"vente",pt:"venda",tr:"satış",zh:"卖出",ar:"البيع",hi:"बिक्री"}}[m[2]]);
    return ({ru:(m[1]==="Very high"?"Очень высокий налог на ":"Высокий налог на ")+side.ru+": "+m[3],es:(m[1]==="Very high"?"Impuesto muy alto de ":"Impuesto alto de ")+side.es+": "+m[3],de:(m[1]==="Very high"?"Sehr hohe Steuer beim ":"Hohe Steuer beim ")+side.de+": "+m[3],fr:(m[1]==="Very high"?"Taxe très élevée à la ":"Taxe élevée à la ")+side.fr+": "+m[3],pt:(m[1]==="Very high"?"Imposto muito alto na ":"Imposto alto na ")+side.pt+": "+m[3],tr:(m[1]==="Very high"?"Çok yüksek ":"Yüksek ")+side.tr+" vergisi: "+m[3],zh:(m[1]==="Very high"?"极高":"高")+side.zh+"税："+m[3],ar:(m[1]==="Very high"?"ضريبة مرتفعة جدًا على ":"ضريبة مرتفعة على ")+side.ar+": "+m[3],hi:(m[1]==="Very high"?"बहुत अधिक ":"अधिक ")+side.hi+" टैक्स: "+m[3]}[lang] || name);
  }
  if (name.startsWith("DEX liquidity dropped ")) {
    const value=name.match(/[0-9.]+%/)?.[0] || "";
    return ({ru:"Ликвидность DEX снизилась на "+value+" с предыдущей проверки",es:"La liquidez DEX cayó un "+value+" desde la última comprobación",de:"DEX-Liquidität seit der letzten Prüfung um "+value+" gesunken",fr:"La liquidité DEX a baissé de "+value+" depuis le dernier contrôle",pt:"A liquidez DEX caiu "+value+" desde a última verificação",tr:"DEX likiditesi son kontrolden bu yana "+value+" düştü",zh:"DEX 流动性较上次检查下降 "+value,ar:"انخفضت سيولة DEX بنسبة "+value+" منذ الفحص السابق",hi:"पिछली जाँच से DEX लिक्विडिटी "+value+" घटी"}[lang] || name);
  }
  return name;
}
async function verifyInitData(initData, token) {
  if (!initData || !token) return null;
  const params = new URLSearchParams(initData);
  const seenKeys = new Set();
  for (const key of params.keys()) {
    if (seenKeys.has(key)) return null;
    seenKeys.add(key);
  }
  if (!params.has("hash") || !params.has("auth_date") || !params.has("user")) return null;
  const hash = params.get("hash");
  const authDate = Number(params.get("auth_date"));
  const now = Date.now()/1000;
  if (!/^[a-f0-9]{64}$/i.test(hash || "") || !Number.isSafeInteger(authDate) || now-authDate>86400 || authDate-now>300) return null;
  params.delete("hash");
  const check = [...params.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+"="+v).join("\n");
  const enc = new TextEncoder();
  const key0 = await crypto.subtle.importKey("raw",enc.encode(token),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const secret = await crypto.subtle.sign("HMAC",key0,enc.encode("WebAppData"));
  const key = await crypto.subtle.importKey("raw",secret,{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  const expected = Uint8Array.from(hash.match(/../g), byte => parseInt(byte,16));
  if (!await crypto.subtle.verify("HMAC",key,expected,enc.encode(check))) return null;
  try {
    const user = JSON.parse(params.get("user") || "null");
    return Number.isSafeInteger(user?.id) && user.id > 0 ? user : null;
  } catch { return null; }
}
function cors(request) {
  const origin=request.headers.get("Origin") || "";
  const allowed=["https://playboyswaag.github.io","https://web.telegram.org","https://telegram.org"];
  return {"Access-Control-Allow-Origin":allowed.includes(origin)?origin:"https://playboyswaag.github.io","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization","Vary":"Origin"};
}
function response(data,status,headers){return new Response(JSON.stringify(data),{status,headers:{...headers,"content-type":"application/json; charset=utf-8"}});}
async function send(botToken, chatId, text) {
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{
   const r=await fetch("https://api.telegram.org/bot"+botToken+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chatId,text,parse_mode:"HTML",disable_web_page_preview:true}),signal:controller.signal});
   const j=await r.json().catch(()=>({}));
   if(!r.ok||j.ok!==true)throw new Error(j.description||"Telegram send failed");
  }catch(error){
   if(error.name==="AbortError")throw new Error("Telegram request timed out");
   throw error;
  }finally{clearTimeout(timer);}
}
async function listAllKeys(kv, prefix) {
  const keys = [];
  const seenCursors = new Set();
  let cursor;
  while (true) {
    const page = await kv.list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) });
    if (!Array.isArray(page?.keys)) throw new Error("KV list returned an invalid page");
    keys.push(...page.keys);
    if (page.list_complete) return keys;
    if (!page.cursor || seenCursors.has(page.cursor)) {
      throw new Error("KV list pagination did not advance");
    }
    seenCursors.add(page.cursor);
    cursor = page.cursor;
  }
}
const PERSONAL_WATCHLIST_BATCH_SIZE = 50;
const PERSONAL_WATCHLIST_CONCURRENCY = 4;
let lastPersonalTonRequest = 0;
let personalTonQueue = Promise.resolve();
async function pacePersonalTonRequest(){
 const task=personalTonQueue.then(async()=>{
  const wait=1100-(Date.now()-lastPersonalTonRequest);
  if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait));
  lastPersonalTonRequest=Date.now();
 });
 personalTonQueue=task.catch(()=>{});
 await task;
}

// Align Watchlist labels with the main scanner's additive risk weights.
function monitorRiskLevel(points){return points>50?"HIGH":points>20?"MEDIUM":"INFO";}
function monitorTaxRisk(value){
 const percent=monitorTaxPercent(value);if(percent===null)return 0;
 if(percent>=99)return 50;
 if(percent>=90)return 30;
 if(percent>=50)return 20;
 if(percent>=25)return 12;
 if(percent>=10)return 6;
 return 0;
}
async function sha256Hex(value){
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,"0")).join("");
}
async function scanPersonalEvm(chainId,address){
 const url="https://api.gopluslabs.io/api/v1/token_security/"+encodeURIComponent(chainId)+"?contract_addresses="+encodeURIComponent(address.toLowerCase());
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 let payload;
 try{
  const r=await fetch(url,{headers:{Accept:"application/json"},signal:controller.signal});
  if(!r.ok)throw new Error("GoPlus HTTP "+r.status);
  payload=await r.json();
 }finally{clearTimeout(timer);}
 if(String(payload?.code)!=="1"||!payload.result||typeof payload.result!=="object")throw new Error("GoPlus returned no usable token record");
 const key=Object.keys(payload.result).find(k=>k.toLowerCase()===address.toLowerCase());
 if(!key)throw new Error("GoPlus did not return the exact requested contract");
 const d=payload.result[key],signals=[];
 const creatorAddress=String(d.creator_address||"").trim().toLowerCase();
 const ownerAddress=String(d.owner_address||"").trim().toLowerCase();
 const trackedAddresses=[...new Set([creatorAddress,ownerAddress].filter(a=>/^0x[a-f0-9]{40}$/.test(a)))];
 const historyResults=await Promise.all(trackedAddresses.map(async address=>{
  try{
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
   try{
    const r=await fetch("https://api.gopluslabs.io/api/v1/address_security/"+encodeURIComponent(address)+"?chain_id="+encodeURIComponent(chainId),{headers:{Accept:"application/json"},signal:controller.signal});
    if(!r.ok)return [address,null];
    const payload=await r.json();
    return [address,String(payload?.code)==="1"&&payload.result&&typeof payload.result==="object"?payload.result:null];
   }finally{clearTimeout(timer);}
  }catch{return [address,null];}
 }));
 for(const [address,security] of historyResults){
  if(!security)continue;
  const role=address===creatorAddress&&address===ownerAddress?"Creator/owner":address===creatorAddress?"Creator":"Owner";
  if(monitorFlag(security.honeypot_related_address))signals.push({name:role+" address linked to honeypot activity",level:monitorRiskLevel(35)});
  const maliciousFlags=["phishing_activities","stealing_attack","blackmail_activities","cybercrime","malicious_mining_activities","money_laundering","financial_crime","darkweb_transactions","blacklist_doubt"];
  if(maliciousFlags.some(key=>monitorFlag(security[key])))signals.push({name:role+" address has malicious-activity indicators",level:monitorRiskLevel(25)});
  if(monitorFlag(security.sanctioned))signals.push({name:role+" address is marked as sanctioned",level:monitorRiskLevel(25)});
  const maliciousCount=monitorNumber(security.number_of_malicious_contracts_created);
  if(maliciousCount!==null&&maliciousCount>0){const points=Math.min(30,10+Math.max(0,maliciousCount-1)*5);signals.push({name:role+" address created "+maliciousCount+" contract(s) flagged as malicious",level:monitorRiskLevel(points)});}
 }
 if(monitorFlag(d.is_honeypot))signals.push({name:"Honeypot detected",level:"CRITICAL"});
 if(monitorFlag(d.cannot_buy))signals.push({name:"Buying may be restricted",level:"CRITICAL"});
 if(monitorFlag(d.cannot_sell_all))signals.push({name:"Selling all tokens may be restricted",level:monitorRiskLevel(12)});
 if(monitorFlag(d.is_airdrop_scam))signals.push({name:"Airdrop scam indicator",level:"HIGH"});
 if(monitorFlag(d.fake_token?.value??d.fake_token))signals.push({name:"Possible fake token",level:"HIGH"});
 if(monitorFlag(d.honeypot_with_same_creator))signals.push({name:"Creator linked to honeypot tokens",level:"HIGH"});
 if(monitorFlag(d.is_blacklisted))signals.push({name:"Blacklist function detected",level:monitorRiskLevel(0)});
 if(monitorFlag(d.hidden_owner))signals.push({name:"Hidden owner detected",level:"HIGH"});
 if(monitorFlag(d.slippage_modifiable))signals.push({name:"Trading tax can be modified",level:monitorRiskLevel(15)});
 if(monitorFlag(d.transfer_pausable))signals.push({name:"Token transfers can be paused",level:monitorRiskLevel(15)});
 if(monitorFlag(d.can_take_back_ownership))signals.push({name:"Ownership can be reclaimed",level:monitorRiskLevel(15)});
 if(monitorFlag(d.owner_change_balance))signals.push({name:"Owner can change token balances",level:monitorRiskLevel(20)});
 if(monitorFlag(d.selfdestruct))signals.push({name:"Self-destruct capability detected",level:monitorRiskLevel(20)});
 if(monitorFlag(d.personal_slippage_modifiable))signals.push({name:"Personal slippage can be modified",level:monitorRiskLevel(20)});
 if(monitorFlag(d.gas_abuse))signals.push({name:"Gas abuse indicator",level:monitorRiskLevel(35)});
 if(monitorFlag(d.anti_whale_modifiable))signals.push({name:"Anti-whale limits can be modified",level:monitorRiskLevel(10)});
 if(d.is_open_source===false||d.is_open_source===0||d.is_open_source==="0")signals.push({name:"Source code is not verified",level:monitorRiskLevel(25)});
 const isInDex=monitorFlag(d.is_in_dex);
 const tax=monitorTaxPercent;
 const buyTax=tax(d.buy_tax),sellTax=tax(d.sell_tax);
 if(isInDex&&buyTax!==null&&buyTax>=20)signals.push({name:(buyTax>=50?"Very high":"High")+" buy tax: "+buyTax.toFixed(2)+"%",level:monitorRiskLevel(monitorTaxRisk(d.buy_tax))});
 
 if(isInDex&&sellTax!==null&&sellTax>=20)signals.push({name:(sellTax>=50?"Very high":"High")+" sell tax: "+sellTax.toFixed(2)+"%",level:monitorRiskLevel(monitorTaxRisk(d.sell_tax))});
 
 const holders=Array.isArray(d.holders)?d.holders:[];
 const excludedHolderTag=/\b(uniswap|pancake|sushi|liquidity|lp|pool|pair|burn|dead|lock|vesting)\b/i;
 const eligibleHolders=holders.filter(holder=>monitorFlag(holder?.is_locked)!==true&&!excludedHolderTag.test(String(holder?.tag||"")));
 const maxHolder=maxCompleteShare(eligibleHolders.map(h=>h?.percent));
 if(maxHolder!==null&&maxHolder>=0.6)signals.push({name:"Holder concentration risk detected",level:monitorRiskLevel(maxHolder>=0.8?25:18)});
 
 const dex=Array.isArray(d.dex)?d.dex:[];
 const liquidity=isInDex===true?sumCompleteDexLiquidity(dex):null;
 return {signals,liquidity,liquidityBaselineReset:isInDex===false};
}
async function sendPersonalWatchlistAlert(env,subscriber,item,signals,liquidity){
 const lang=LANGS.includes(subscriber.language)?subscriber.language:"en",t=TEXT[lang];
 const lines=signals.map(s=>"• <b>"+(t.levels[s.level]||esc(s.level))+"</b> — "+esc(signalText(s.name,lang))).join("\n");
 const chainName=item.kind==="native"?({tron:"TRON",bitcoin:"Bitcoin",solana:"Solana",ton:"TON",xrpl:"XRP Ledger",sui:"Sui",aptos:"Aptos","cosmos-hub":"Cosmos Hub",near:"NEAR",polkadot:"Polkadot",cardano:"Cardano"}[item.chain]||item.chain):({1:"Ethereum",56:"BNB Chain",137:"Polygon",42161:"Arbitrum",8453:"Base",10:"Optimism",43114:"Avalanche",324:"zkSync Era",59144:"Linea"}[item.chainId]||item.chainId);
 const msg=["🛡️ <b>"+t.title+"</b>",t.token+": <b>"+esc(item.label||"Watchlist asset")+"</b>",t.chain+": <code>"+esc(chainName)+"</code>",t.contract+": <code>"+esc(item.address)+"</code>","",lines,"",t.liquidity+": "+(liquidity==null?t.unknown:"$"+Number(liquidity).toLocaleString(lang,{maximumFractionDigits:2})),"",t.footer].join("\n");
 await send(env.TELEGRAM_BOT_TOKEN,subscriber.chatId,msg);
}
async function checkPersonalWatchlistAsset(env,userId,subscriber,item){
 const isNative=item.kind==="native";
 let scan;
 if(isNative){
  if(item.chain==="ton"&&!env.TONCENTER_API_KEY)await pacePersonalTonRequest();
  scan=await scanNativeAsset(item.chain,item.address,env);
 }else{
  scan=await scanPersonalEvm(item.chainId,item.address);
 }
 const stateKey="watchlist-state:"+userId+":"+await sha256Hex(item.id);
 let previous={};try{previous=JSON.parse(await env.SUBSCRIBERS.get(stateKey)||"{}");}catch{}
 const signals=isNative
  ?(scan.signals||[]).filter(s=>["critical","high","medium"].includes(s.severity)).map(s=>({name:s.label||s.key,level:s.severity.toUpperCase()}))
  :scan.signals;
 const nativeDexListed=isNative?(scan.signals||[]).find(s=>s.key==="dexListed"):null;
 const liquidityBaselineReset=isNative
  ?nativeDexListed?.value===false
  :scan.liquidityBaselineReset===true;
 const liquidity=liquidityBaselineReset?null:isNative
  ?nativeLiquidityValue(scan.signals)
  :scan.liquidity;
 if(!liquidityBaselineReset&&liquidity!==null&&typeof previous.liquidity==="number"&&previous.liquidity>0){
  const drop=Math.max(0,(1-liquidity/previous.liquidity)*100);
  if(drop>=30)signals.push({name:"DEX liquidity dropped "+drop.toFixed(2)+"% since previous check",level:"HIGH"});
 }
 // INFO findings may be included as context alongside actionable findings,
 // but must not trigger a standalone Telegram alert or alter its deduplication key.
 const actionableSignals=signals.filter(s=>["CRITICAL","HIGH","MEDIUM"].includes(String(s.level).toUpperCase()));
 const fingerprint=actionableSignals.map(s=>s.name+":"+String(s.level).toUpperCase()).sort().join("|");
 if(fingerprint&&fingerprint!==String(previous.fingerprint||"")){
  if(!env.TELEGRAM_BOT_TOKEN)throw new Error("Missing TELEGRAM_BOT_TOKEN");
  await sendPersonalWatchlistAlert(env,subscriber,item,signals,liquidity);
 }
 await env.SUBSCRIBERS.put(stateKey,JSON.stringify({fingerprint,liquidity:liquidityBaselineReset?null:liquidity??previous.liquidity??null,checkedAt:new Date().toISOString()}),{expirationTtl:60*60*24*90});
}
async function runPersonalWatchlists(env){
 if(!env.SUBSCRIBERS||!env.TELEGRAM_BOT_TOKEN)return;
 const keys=await listAllKeys(env.SUBSCRIBERS,"watchlist:user:");
 const jobs=[];
 for(const key of keys){
  const userId=key.name.slice("watchlist:user:".length);
  let items=[];try{items=JSON.parse(await env.SUBSCRIBERS.get(key.name)||"[]");}catch{}
  if(!Array.isArray(items)||!items.length)continue;
  const raw=await env.SUBSCRIBERS.get("subscriber:"+userId);if(!raw)continue;
  let subscriber;try{subscriber=JSON.parse(raw);}catch{continue;}
  for(const item of items)jobs.push({userId,subscriber,item});
 }
 if(!jobs.length)return;
 const rawCursor=await env.SUBSCRIBERS.get("watchlist:scan-cursor");
 const parsedCursor=rawCursor===null?0:Number(rawCursor);
 const offset=Number.isSafeInteger(parsedCursor)&&parsedCursor>=0?parsedCursor%jobs.length:0;
 const batch=Array.from({length:Math.min(PERSONAL_WATCHLIST_BATCH_SIZE,jobs.length)},(_,i)=>jobs[(offset+i)%jobs.length]);
 await env.SUBSCRIBERS.put("watchlist:scan-cursor",String((offset+batch.length)%jobs.length),{expirationTtl:60*60*24*30});
 let failed=0;
 for(let i=0;i<batch.length;i+=PERSONAL_WATCHLIST_CONCURRENCY){
  await Promise.all(batch.slice(i,i+PERSONAL_WATCHLIST_CONCURRENCY).map(async job=>{
   try{await checkPersonalWatchlistAsset(env,job.userId,job.subscriber,job.item);}
   catch(error){failed++;console.warn("Personal watchlist scan failed for "+job.item.id+": "+error.message);}
  }));
 }
 console.log("Personal watchlists checked: "+batch.length+" asset(s) across "+new Set(batch.map(job=>job.userId)).size+" user(s); failed: "+failed+".");
 if(failed)throw new Error("Personal watchlist asset checks failed: "+failed+"/"+batch.length);
}

export default {
 async scheduled(controller,env,ctx) {
  ctx.waitUntil(runPersonalWatchlists(env).catch(error=>{
   console.error("Personal watchlist cron failed:",error.message);
   throw error;
  }));
 },
 async fetch(request,env) {
  const headers=cors(request);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  const url=new URL(request.url);
  if(url.pathname==="/arx/webhook") return handleArxWebhook(request,env);
  if(url.pathname==="/arx/setup") return handleArxSetup(request,env);
  if(request.method==="GET"&&url.pathname==="/capabilities"){
   const isHttpsEndpoint=value=>{
    try{const parsed=new URL(String(value||""));return parsed.protocol==="https:"&&Boolean(parsed.hostname);}
    catch{return false;}
   };
   return response({ok:true,networks:{
    tron:{configured:typeof env.TRONSCAN_API_KEY==="string"&&env.TRONSCAN_API_KEY.trim().length>0},
    bitcoin:{configured:true},
    solana:{configured:isHttpsEndpoint(env.SOLANA_RPC_URL)},
    ton:{configured:true}
   }},200,{...headers,"Cache-Control":"no-store"});
  }
  if(request.method!=="POST")return response({error:"Method not allowed"},405,headers);
  if(url.pathname==="/register") {
   let body;try{body=await request.json();}catch{return response({error:"Invalid JSON"},400,headers);}
   const user=await verifyInitData(body.initData,env.TELEGRAM_BOT_TOKEN);
   if(!user?.id)return response({error:"Invalid or expired Telegram session"},401,headers);
   const language=LANGS.includes(body.language)?body.language:"en";
   const record={chatId:String(user.id),language,updatedAt:new Date().toISOString()};
   await env.SUBSCRIBERS.put("subscriber:"+user.id,JSON.stringify(record));
   return response({ok:true,language},200,headers);
  }
  if(url.pathname.startsWith("/watchlist/")) {
   let body;try{body=await request.json();}catch{return response({error:"Invalid JSON"},400,headers);}
   const user=await verifyInitData(body.initData,env.TELEGRAM_BOT_TOKEN);
   if(!user?.id)return response({error:"Valid Telegram Mini App session required"},401,headers);
   const subscriberKey="subscriber:"+user.id;
   if(!await env.SUBSCRIBERS.get(subscriberKey)){
    const language=LANGS.includes(body.language)?body.language:"en";
    await env.SUBSCRIBERS.put(subscriberKey,JSON.stringify({chatId:String(user.id),language,updatedAt:new Date().toISOString()}));
   }
   if(url.pathname==="/watchlist/add"||url.pathname==="/watchlist/remove"){
    const bucket=Math.floor(Date.now()/300000),rateKey="watchlist-rate:"+user.id+":"+bucket;
    const used=Number(await env.SUBSCRIBERS.get(rateKey)||"0");
    if(used>=20)return response({error:"Watchlist change limit reached. Try again later."},429,headers);
    await env.SUBSCRIBERS.put(rateKey,String(used+1),{expirationTtl:360});
   }
   const key="watchlist:user:"+user.id;
   let items=[];try{items=JSON.parse(await env.SUBSCRIBERS.get(key)||"[]");if(!Array.isArray(items))items=[];}catch{items=[];}
   if(url.pathname==="/watchlist/list")return response({ok:true,items,maxItems:5},200,headers);
   if(url.pathname==="/watchlist/add"){
    try{
     const entry=normalizeWatchlistEntry(body);
     const updated=addWatchlistEntry(items,entry);
     if(updated.added)await env.SUBSCRIBERS.put(key,JSON.stringify(updated.items));
     return response({ok:true,added:updated.added,items:updated.items,maxItems:5},200,headers);
    }catch(error){return response({error:error.message||"Invalid watchlist entry"},400,headers);}
   }
   if(url.pathname==="/watchlist/remove"){
    const id=String(body.id||"");
    if(!id)return response({error:"Watchlist item ID is required"},400,headers);
    const updated=removeWatchlistEntry(items,id);
    await env.SUBSCRIBERS.put(key,JSON.stringify(updated));
    return response({ok:true,items:updated,maxItems:5},200,headers);
   }
   return response({error:"Not found"},404,headers);
  }
  if(url.pathname.startsWith("/scan/")) {
   let body;try{body=await request.json();}catch{return response({error:"Invalid JSON"},400,headers);}
   const user=await verifyInitData(body.initData,env.TELEGRAM_BOT_TOKEN);
   if(!user?.id)return response({error:"Valid Telegram Mini App session required"},401,headers);
   const bucket=Math.floor(Date.now()/300000);
   const rateKey="native-scan-rate:"+user.id+":"+bucket;
   const used=Number(await env.SUBSCRIBERS.get(rateKey)||"0");
   if(used>=12)return response({error:"Scan limit reached. Try again in a few minutes."},429,headers);
   await env.SUBSCRIBERS.put(rateKey,String(used+1),{expirationTtl:360});
   const chain=url.pathname.slice("/scan/".length);
   try {
    const asset=String(body.address||"").trim();
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(chain+":"+asset));
    const hash=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,"0")).join("");
    const cacheKey="native-scan-cache:"+hash;
    const cached=await env.SUBSCRIBERS.get(cacheKey);
    if(cached)return response({...JSON.parse(cached),cached:true},200,headers);
    if(chain==="ton"&&!env.TONCENTER_API_KEY)await pacePersonalTonRequest();
    const scan=await scanNativeAsset(chain,asset,env);
    await env.SUBSCRIBERS.put(cacheKey,JSON.stringify(scan),{expirationTtl:20});
    return response(scan,200,headers);
   } catch(error) {
    const status=Number.isInteger(error.status)?error.status:502;
    console.error("Native scan failed for "+chain+": "+error.message);
    return response({error:error.message||"Native scan failed",chain},status,headers);
   }
  }
  if(url.pathname==="/test") {
   const auth=request.headers.get("Authorization")||"";
   if(!env.MONITOR_SECRET||auth!=="Bearer "+env.MONITOR_SECRET)return response({error:"Unauthorized"},401,headers);
   if(!env.TELEGRAM_BOT_TOKEN)return response({error:"Missing bot token"},500,headers);
   const listed=await listAllKeys(env.SUBSCRIBERS,"subscriber:");
   let sent=0,failed=0;
   const messages={en:"Telegram notifications are connected. This is a delivery test, not a token-risk alert.",ru:"Telegram-уведомления подключены. Это проверка доставки, а не предупреждение о риске токена.",es:"Las notificaciones de Telegram están conectadas. Esta es una prueba de entrega, no una alerta de riesgo.",de:"Telegram-Benachrichtigungen sind verbunden. Dies ist ein Zustellungstest, keine Token-Risikowarnung.",fr:"Les notifications Telegram sont connectées. Ceci est un test de livraison, pas une alerte de risque.",pt:"As notificações do Telegram estão conectadas. Este é um teste de entrega, não um alerta de risco.",tr:"Telegram bildirimleri bağlandı. Bu bir teslimat testidir, token risk uyarısı değildir.",zh:"Telegram 通知已连接。这是投递测试，不是代币风险警报。",ar:"تم ربط إشعارات Telegram. هذا اختبار تسليم وليس تنبيهًا بشأن مخاطر الرمز.",hi:"Telegram सूचनाएँ जुड़ गई हैं। यह डिलीवरी टेस्ट है, टोकन जोखिम चेतावनी नहीं।"};
   for(const key of listed){const raw=await env.SUBSCRIBERS.get(key.name);if(!raw)continue;let sub;try{sub=JSON.parse(raw);}catch{failed++;continue;}const lang=LANGS.includes(sub.language)?sub.language:"en";try{await send(env.TELEGRAM_BOT_TOKEN,sub.chatId,"🛡️ <b>"+TEXT[lang].title+"</b>\n\n"+messages[lang]);sent++;}catch(e){failed++;console.warn("Telegram test failed for "+key.name+": "+e.message);}}
   return response({ok:true,sent,failed},200,headers);
  }
  if(url.pathname==="/notify") {
   const auth=request.headers.get("Authorization")||"";
   if(!env.MONITOR_SECRET||auth!=="Bearer "+env.MONITOR_SECRET)return response({error:"Unauthorized"},401,headers);
   let body;try{body=await request.json();}catch{return response({error:"Invalid JSON"},400,headers);}
   if(!Array.isArray(body.signals)||!body.signals.length)return response({error:"No signals"},400,headers);
   if(!env.TELEGRAM_BOT_TOKEN)return response({error:"Missing bot token"},500,headers);
   const listed=await listAllKeys(env.SUBSCRIBERS,"subscriber:");
   // Delivery identity excludes volatile display data such as liquidity.
   // This keeps retries stable after partial delivery if the market snapshot changes.
   const normalizedSignals=body.signals
    .map(s=>({name:String(s.name||""),level:String(s.level||"")}))
    .sort((a,b)=>(a.name+"|"+a.level).localeCompare(b.name+"|"+b.level));
   const alertId=await sha256Hex(JSON.stringify({
    label:String(body.label||"Unknown"),chainId:String(body.chainId||""),address:String(body.address||"").toLowerCase(),
    signals:normalizedSignals
   }));
   let sent=0,failed=0,skipped=0;
   for(const key of listed){
    const raw=await env.SUBSCRIBERS.get(key.name);if(!raw)continue;
    let sub;try{sub=JSON.parse(raw);}catch{failed++;continue;}
    if(typeof sub.chatId!=="string"&&typeof sub.chatId!=="number"){failed++;continue;}
    // Record only successful deliveries. A failed recipient can be retried without
    // resending the same alert to recipients who already received it.
    const deliveryKey="notify-delivery:"+alertId+":"+await sha256Hex(String(sub.chatId));
    if(await env.SUBSCRIBERS.get(deliveryKey)){skipped++;continue;}
    const lang=LANGS.includes(sub.language)?sub.language:"en",t=TEXT[lang];
    const lines=body.signals.map(s=>"• <b>"+(t.levels[s.level]||esc(s.level))+"</b> — "+esc(signalText(String(s.name||""),lang))).join("\n");
    const msg=["🛡️ <b>"+t.title+"</b>",t.token+": <b>"+esc(body.label||"Unknown")+"</b>",t.chain+": <code>"+esc(body.chainId||"")+"</code>",t.contract+": <code>"+esc(body.address||"")+"</code>","",lines,"",t.liquidity+": "+(body.liquidity==null?t.unknown:"$"+Number(body.liquidity).toLocaleString(lang,{maximumFractionDigits:2})),"",t.footer].join("\n");
    try{
     await send(env.TELEGRAM_BOT_TOKEN,sub.chatId,msg);
     await env.SUBSCRIBERS.put(deliveryKey,"1",{expirationTtl:2592000});
     sent++;
    }catch(e){failed++;console.warn("Telegram delivery failed for subscriber "+key.name+": "+e.message);}
   }
   return response({ok:true,sent,failed,skipped},200,headers);
  }
  return response({error:"Not found"},404,headers);
 }
};
