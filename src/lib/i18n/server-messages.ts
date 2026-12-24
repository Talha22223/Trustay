import type { Language } from '@/types/domain';

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'English',
  ar: 'Arabic (Modern Standard Arabic, warm Gulf hospitality tone)',
  hi: 'Hindi (Devanagari script)',
  ru: 'Russian',
  fr: 'French',
  zh: 'Chinese (Simplified Mandarin)',
  de: 'German',
  ur: 'Urdu (Urdu script)',
  es: 'Spanish',
  it: 'Italian',
  pt: 'Portuguese',
  tr: 'Turkish',
  fa: 'Persian / Farsi',
  tl: 'Tagalog (Filipino)',
  bn: 'Bengali',
  nl: 'Dutch',
  ko: 'Korean',
  ja: 'Japanese',
  pl: 'Polish',
  uk: 'Ukrainian',
};

export interface OcrGuidanceLocale {
  intro: string;
  low_confidence: string;
  document_expired: string;
  glare: string;
  blur: string;
  cropped: string;
  unreadable: string;
  missing_required_fields: string;
  guest_count_mismatch: string;
  guest_count_exceeded: string;
}

export const OCR_GUIDANCE_BY_LANGUAGE: Record<Language, OcrGuidanceLocale> = {
  en: {
    intro: 'We could not accept this ID scan yet. Please re-upload after checking:',
    low_confidence:
      'Scan clarity is below our 85% verification threshold — take a bright, flat, high-resolution photo of the full biodata page.',
    document_expired:
      'This document is expired or expires before your check-out date. Dubai DET requires a valid Passport or Emirates ID.',
    glare:
      'Strong glare or reflection detected — tilt the document slightly away from direct overhead lights and disable camera flash.',
    blur:
      'Image appears blurry — hold your phone steady and tap to focus on the passport/ID text and MRZ lines.',
    cropped:
      'Edges of the document are cut off — make sure all four corners and the bottom MRZ code are fully visible.',
    unreadable:
      'Document details could not be read clearly — upload an unobstructed photo or clear PDF scan.',
    missing_required_fields:
      'Key fields (name, document number, nationality, birth date, or expiry date) were missing — capture the full front/biodata page.',
    guest_count_mismatch:
      'The number of IDs does not match your booking guest count — please upload one clear ID per registered guest.',
    guest_count_exceeded:
      'All guest slots for this reservation are already registered. Contact TruStay Ops if you need to update your guest count.',
  },
  ar: {
    intro: 'لم نتمكن من قبول صورة الوثيقة بعد. يرجى إعادة الرفع بعد مراعاة ما يلي:',
    low_confidence:
      'دقة المسح أقل من الحد المطلوب (85٪) — يرجى التقاط صورة واضحة وعالية الدقة للصفحة كاملة في إضاءة جيدة.',
    document_expired:
      'الوثيقة منتهية الصلاحية أو تنتهي قبل موعد المغادرة. تشترط دائرة الاقتصاد والسياحة بدبي (DET) وثيقة سارية المفعول.',
    glare:
      'يوجد وهج أو انعكاس ضوئي على الوثيقة — يرجى إطفاء الفلاش وإمالة الوثيقة بعيداً عن الإضاءة المباشرة.',
    blur:
      'الصورة غير واضحة (ضبابية) — ثبّت الهاتف واضغط على الشاشة للتركيز على النصوص والبيانات قبل التصوير.',
    cropped:
      'أطراف الوثيقة مقصوصة — يرجى إظهار جميع الزوايا الأربع والسطر المقروء آلياً بالكامل.',
    unreadable:
      'تعذّر قراءة بيانات الوثيقة بوضوح — يرجى رفع صورة غير محجوبة أو ملف PDF واضح.',
    missing_required_fields:
      'بعض البيانات الأساسية غير واضحة (الاسم أو رقم الوثيقة أو الجنسية أو تاريخ الميلاد/الانتهاء) — يرجى تصوير صفحة البيانات كاملة.',
    guest_count_mismatch:
      'عدد الوثائق لا يتطابق مع عدد الضيوف في الحجز — يرجى رفع وثيقة واضحة واحدة لكل ضيف.',
    guest_count_exceeded:
      'تم تسجيل جميع الضيوف لهذا الحجز مسبقاً. تواصل مع فريق TruStay لتعديل عدد الضيوف.',
  },
  hi: {
    intro:
      'हम अभी इस पहचान दस्तावेज़ को स्वीकृत नहीं कर सके। कृपया निम्न बातों का ध्यान रखकर पुनः अपलोड करें:',
    low_confidence:
      'स्कैन स्पष्टता 85% मानक से कम है — अच्छी रोशनी में पूरे दस्तावेज़ की साफ़ और सीधी फ़ोटो लें।',
    document_expired:
      'यह दस्तावेज़ समाप्त हो चुका है या चेक-आउट तिथि से पहले समाप्त हो रहा है। दुबई DET के लिए वैध पासपोर्ट या Emirates ID अनिवार्य है।',
    glare:
      'दस्तावेज़ पर चमक (ग्लैयर) है — कैमरा फ़्लैश बंद करें और सीधी रोशनी से थोड़ा हटाकर फ़ोटो लें।',
    blur:
      'फ़ोटो धुंधली है — फ़ोन स्थिर रखें और टेक्स्ट व MRZ लाइनों पर फ़ोकस करके फ़ोटो लें।',
    cropped:
      'दस्तावेज़ के किनारे कटे हुए हैं — सुनिश्चित करें कि चारों कोने और नीचे की MRZ पंक्तियाँ पूरी दिखाई दें।',
    unreadable:
      'दस्तावेज़ का विवरण पढ़ा नहीं जा सका — कृपया स्पष्ट फ़ोटो या PDF स्कैन अपलोड करें।',
    missing_required_fields:
      'ज़रूरी विवरण (नाम, दस्तावेज़ संख्या, राष्ट्रीयता, जन्म या समाप्ति तिथि) अधूरे हैं — पूरा विवरण पृष्ठ अपलोड करें।',
    guest_count_mismatch:
      'दस्तावेज़ों की संख्या आपकी बुकिंग के अतिथियों की संख्या से मेल नहीं खाती — प्रत्येक अतिथि के लिए एक स्पष्ट ID अपलोड करें।',
    guest_count_exceeded:
      'इस बुकिंग के सभी अतिथि पहले ही पंजीकृत हो चुके हैं। अतिथि संख्या बदलने हेतु TruStay टीम से संपर्क करें।',
  },
  ru: {
    intro:
      'Мы пока не смогли принять этот скан документа. Пожалуйста, загрузите его повторно, проверив следующее:',
    low_confidence:
      'Чёткость скана ниже порога 85% — сделайте яркое, ровное фото высокого разрешения всей страницы с данными.',
    document_expired:
      'Срок действия документа истёк или истекает до даты выезда. Dubai DET требует действительный паспорт или Emirates ID.',
    glare:
      'Обнаружены блики — отключите вспышку и слегка наклоните документ от прямого света.',
    blur:
      'Изображение размыто — держите телефон неподвижно и сфокусируйтесь на тексте и строках MRZ.',
    cropped:
      'Края документа обрезаны — убедитесь, что видны все четыре угла и нижняя строка MRZ.',
    unreadable:
      'Данные документа не читаются — загрузите чёткое фото без помех или качественный PDF-скан.',
    missing_required_fields:
      'Отсутствуют обязательные поля (имя, номер, гражданство, дата рождения или срок действия) — сфотографируйте страницу целиком.',
    guest_count_mismatch:
      'Количество документов не совпадает с числом гостей — загрузите по одному чёткому документу на каждого гостя.',
    guest_count_exceeded:
      'Все гости по этому бронированию уже зарегистрированы. Свяжитесь с TruStay для изменения количества гостей.',
  },
  fr: {
    intro:
      "Nous n'avons pas encore pu valider cette pièce d'identité. Veuillez la téléverser à nouveau en vérifiant :",
    low_confidence:
      'La netteté est inférieure au seuil de 85 % — prenez une photo lumineuse, à plat et nette de toute la page.',
    document_expired:
      "Ce document est expiré ou expire avant votre date de départ. Le DET de Dubaï exige un Passeport ou Emirates ID valide.",
    glare:
      'Reflet détecté — désactivez le flash et évitez la lumière directe sur le document.',
    blur:
      "L'image est floue — stabilisez votre téléphone et faites la mise au point sur le texte et la zone MRZ.",
    cropped:
      'Des bords sont coupés — assurez-vous que les quatre coins et la zone MRZ sont entièrement visibles.',
    unreadable:
      'Le document est illisible — téléversez une photo dégagée ou un scan PDF net.',
    missing_required_fields:
      "Certaines informations obligatoires sont manquantes (nom, numéro, nationalité, naissance ou expiration) — photographiez toute la page d'identité.",
    guest_count_mismatch:
      'Le nombre de pièces ne correspond pas au nombre de voyageurs — téléversez une pièce nette par voyageur.',
    guest_count_exceeded:
      'Tous les voyageurs de cette réservation sont déjà enregistrés. Contactez TruStay pour ajuster le nombre de voyageurs.',
  },
  zh: {
    intro: '我们暂时无法通过此证件照片，请检查以下事项后重新上传：',
    low_confidence: '清晰度低于 85% 核验标准 — 请在光线充足处平拍完整信息页的高清照片。',
    document_expired:
      '此证件已过期或在退房日期前失效。迪拜 DET 规定须提供有效护照或 Emirates ID。',
    glare: '检测到强烈反光 — 请关闭闪光灯并略微避开直射光源。',
    blur: '图像模糊 — 请稳住手机并点击对焦于证件文字及底部 MRZ 机读码。',
    cropped: '证件边缘被裁切 — 请确保四个边角及底部 MRZ 区域完整可见。',
    unreadable: '无法清晰读取证件信息 — 请上传无遮挡照片或清晰 PDF 扫描件。',
    missing_required_fields:
      '缺少关键字段（姓名、证件号、国籍、出生日期或有效期）— 请拍摄完整个人信息页。',
    guest_count_mismatch: '证件数量与预订人数不符 — 请为每位入住宾客上传一份清晰证件。',
    guest_count_exceeded: '此预订的所有宾客均已登记完成。如需修改人数请联系 TruStay 团队。',
  },
  de: {
    intro:
      'Wir konnten diesen Ausweisscan noch nicht akzeptieren. Bitte laden Sie ihn nach Prüfung erneut hoch:',
    low_confidence:
      'Die Bildschärfe liegt unter 85 % — bitte ein helles, gerades Foto der gesamten Datenseite aufnehmen.',
    document_expired:
      'Das Dokument ist abgelaufen oder läuft vor dem Check-out ab. Dubai DET verlangt einen gültigen Ausweis.',
    glare: 'Starke Spiegelung erkannt — Blitz deaktivieren und direktes Licht vermeiden.',
    blur: 'Das Bild ist unscharf — Smartphone ruhig halten und auf Text und MRZ-Zeilen fokussieren.',
    cropped: 'Ränder sind abgeschnitten — alle vier Ecken und die MRZ-Zeile müssen sichtbar sein.',
    unreadable: 'Dokumentdaten sind unleserlich — bitte ein klares Foto oder PDF hochladen.',
    missing_required_fields:
      'Wichtige Felder fehlen (Name, Nummer, Staatsangehörigkeit, Geburts- oder Ablaufdatum) — ganze Seite fotografieren.',
    guest_count_mismatch:
      'Die Anzahl der Ausweise stimmt nicht mit der Gästezahl überein — bitte einen Ausweis pro Gast hochladen.',
    guest_count_exceeded:
      'Alle Gäste dieser Buchung sind bereits registriert. Kontaktieren Sie TruStay bei Änderungen.',
  },
  ur: {
    intro:
      'ہم ابھی یہ شناختی دستاویز قبول نہیں کر سکے۔ براہِ کرم درج ذیل نکات چیک کر کے دوبارہ اپ لوڈ کریں:',
    low_confidence:
      'اسکین کی وضاحت 85% معیار سے کم ہے — اچھی روشنی میں پورے صفحے کی صاف اور سیدھی تصویر لیں۔',
    document_expired:
      'یہ دستاویز میعاد ختم ہو چکی ہے یا چیک آؤٹ سے پہلے ختم ہو رہی ہے۔ دبئی DET کے لیے درست پاسپورٹ یا ایمریٹس آئی ڈی لازمی ہے۔',
    glare: 'تصویر پر چمک یا عکس ہے — فلیش بند کریں اور براہِ راست روشنی سے ہٹا کر تصویر لیں۔',
    blur: 'تصویر دھندلی ہے — فون مستحکم رکھیں اور متن و MRZ لائنوں پر فوکس کریں۔',
    cropped: 'دستاویز کے کنارے کٹے ہوئے ہیں — چاروں کونے اور نیچے کی MRZ لائن مکمل نظر آنی چاہیے۔',
    unreadable: 'دستاویز کی تفصیلات پڑھی نہیں جا سکیں — براہِ کرم واضح تصویر یا صاف PDF اپ لوڈ کریں۔',
    missing_required_fields:
      'ضروری معلومات (نام، نمبر، قومیت، پیدائش یا میعاد) غائب ہیں — پورا صفحہ تصویر میں شامل کریں۔',
    guest_count_mismatch:
      'دستاویزات کی تعداد بکنگ کے مہمانوں سے مطابقت نہیں رکھتی — ہر مہمان کے لیے ایک واضح ID اپ لوڈ کریں۔',
    guest_count_exceeded:
      'اس بکنگ کے تمام مہمان پہلے ہی رجسٹر ہو چکے ہیں۔ تعداد بدلنے کے لیے TruStay سے رابطہ کریں۔',
  },
  es: {
    intro:
      'Aún no pudimos validar este escaneo de identidad. Por favor vuelve a subirlo revisando:',
    low_confidence:
      'La claridad está por debajo del 85 % — toma una foto nítida, plana y bien iluminada de toda la página.',
    document_expired:
      'El documento está caducado o vence antes del check-out. Dubai DET exige un Pasaporte o Emirates ID vigente.',
    glare: 'Se detectó brillo o reflejo — apaga el flash y evita la luz directa sobre el documento.',
    blur: 'La imagen está borrosa — mantén firme el teléfono y enfoca el texto y las líneas MRZ.',
    cropped:
      'Los bordes están recortados — asegúrate de mostrar las cuatro esquinas y la zona MRZ completa.',
    unreadable:
      'No se pudieron leer los datos — sube una foto despejada o un escaneo PDF nítido.',
    missing_required_fields:
      'Faltan campos obligatorios (nombre, número, nacionalidad, nacimiento o caducidad) — captura toda la página.',
    guest_count_mismatch:
      'La cantidad de IDs no coincide con los huéspedes — sube un documento claro por cada huésped.',
    guest_count_exceeded:
      'Todos los huéspedes de esta reserva ya están registrados. Contacta con TruStay para cambios.',
  },
  it: {
    intro:
      'Non siamo ancora riusciti ad accettare questa scansione. Caricala nuovamente verificando:',
    low_confidence:
      'La nitidezza è sotto la soglia dell’85% — scatta una foto luminosa e nitida dell’intera pagina.',
    document_expired:
      'Il documento è scaduto o scade prima del check-out. Dubai DET richiede un Passaporto o Emirates ID valido.',
    glare: 'Riflesso rilevato — disattiva il flash ed evita la luce diretta sul documento.',
    blur: 'Immagine sfocata — tieni fermo il telefono e metti a fuoco il testo e le righe MRZ.',
    cropped: 'Bordi tagliati — assicurati che tutti i quattro angoli e la zona MRZ siano visibili.',
    unreadable: 'Dati illeggibili — carica una foto nitida o una scansione PDF chiara.',
    missing_required_fields:
      'Mancano campi obbligatori (nome, numero, nazionalità, nascita o scadenza) — inquadra l’intera pagina.',
    guest_count_mismatch:
      'Il numero di documenti non corrisponde agli ospiti — carica un documento chiaro per ospite.',
    guest_count_exceeded:
      'Tutti gli ospiti della prenotazione sono già registrati. Contatta TruStay per modifiche.',
  },
  pt: {
    intro:
      'Ainda não conseguimos validar esta digitalização de ID. Reenvie após verificar:',
    low_confidence:
      'A nitidez está abaixo de 85% — tire uma foto bem iluminada, reta e nítida de toda a página.',
    document_expired:
      'O documento está vencido ou vence antes do check-out. O DET de Dubai exige um documento válido.',
    glare: 'Reflexo detectado — desative o flash e incline levemente o documento para longe da luz.',
    blur: 'Imagem desfocada — mantenha o celular firme e foque no texto e nas linhas MRZ.',
    cropped: 'Bordas cortadas — garanta que os quatro cantos e a zona MRZ estejam totalmente visíveis.',
    unreadable: 'Não foi possível ler os dados — envie uma foto clara ou PDF nítido.',
    missing_required_fields:
      'Faltam dados obrigatórios (nome, número, nacionalidade, nascimento ou validade) — fotografe a página inteira.',
    guest_count_mismatch:
      'A quantidade de documentos não corresponde aos hóspedes — envie um ID nítido por hóspede.',
    guest_count_exceeded:
      'Todos os hóspedes desta reserva já estão registrados. Fale com a TruStay para ajustes.',
  },
  tr: {
    intro:
      'Bu kimlik taramasını henüz onaylayamadık. Lütfen aşağıdakileri kontrol edip tekrar yükleyin:',
    low_confidence:
      'Netlik %85 eşiğinin altında — tüm bilgi sayfasının aydınlık, düz ve yüksek çözünürlüklü bir fotoğrafını çekin.',
    document_expired:
      'Belgenin süresi dolmuş veya çıkış tarihinden önce doluyor. Dubai DET geçerli kimlik gerektirir.',
    glare: 'Parlama algılandı — flaşı kapatın ve belgeyi doğrudan ışıktan hafifçe uzak tutun.',
    blur: 'Görüntü bulanık — telefonu sabit tutun ve metin ile MRZ satırlarına odaklanın.',
    cropped: 'Kenarlar kesilmiş — dört köşenin ve alt MRZ kodunun tamamen göründüğünden emin olun.',
    unreadable: 'Belge bilgileri okunamadı — engelsiz net bir fotoğraf veya PDF yükleyin.',
    missing_required_fields:
      'Gerekli alanlar eksik (ad, numara, uyruk, doğum veya son geçerlilik tarihi) — tüm sayfayı çekin.',
    guest_count_mismatch:
      'Kimlik sayısı rezervasyondaki misafir sayısıyla eşleşmiyor — her misafir için bir kimlik yükleyin.',
    guest_count_exceeded:
      'Bu rezervasyonun tüm misafirleri zaten kayıtlı. Değişiklik için TruStay ile iletişime geçin.',
  },
  fa: {
    intro:
      'هنوز نتوانستیم این تصویر مدرک را تأیید کنیم. لطفاً موارد زیر را بررسی و مجدداً بارگذاری کنید:',
    low_confidence:
      'وضوح تصویر کمتر از آستانه ۸۵٪ است — در نور مناسب عکس واضح و کامل از صفحه مشخصات بگیرید.',
    document_expired:
      'این مدرک منقضی شده یا پیش از تاریخ خروج منقضی می‌شود. DET دبی مدرک معتبر الزام می‌کند.',
    glare: 'بازتاب نور روی مدرک دیده می‌شود — فلاش دوربین را خاموش کنید و از نور مستقیم فاصله بگیرید.',
    blur: 'تصویر تار است — گوشی را ثابت نگه دارید و روی متن و خطوط MRZ فوکوس کنید.',
    cropped: 'لبه‌های مدرک بریده شده است — هر چهار گوشه و بخش MRZ باید کامل دیده شود.',
    unreadable: 'اطلاعات مدرک خوانا نیست — لطفاً عکس واضح یا فایل PDF باکیفیت بارگذاری کنید.',
    missing_required_fields:
      'برخی اطلاعات ضروری (نام، شماره، ملیت، تاریخ تولد یا انقضا) ناقص است — تمام صفحه را ثبت کنید.',
    guest_count_mismatch:
      'تعداد مدارک با تعداد مهمانان رزرو همخوانی ندارد — برای هر مهمان یک مدرک واضح ارسال کنید.',
    guest_count_exceeded:
      'همه مهمانان این رزرو قبلاً ثبت شده‌اند. برای تغییر تعداد با تیم TruStay تماس بگیرید.',
  },
  tl: {
    intro:
      'Hindi pa namin matanggap ang ID scan na ito. Mangyaring mag-upload muli pagkatapos suriin:',
    low_confidence:
      'Mas mababa sa 85% ang linaw ng scan — kumuha ng maliwanag, pantay, at malinaw na larawan ng buong pahina.',
    document_expired:
      'Expired na o mag-e-expire bago ang check-out ang dokumento. Kinakailangan ng Dubai DET ang balidong ID.',
    glare: 'May nakitang silaw — patayin ang flash at iwasan ang direktang ilaw.',
    blur: 'Malabo ang larawan — hawakan nang maayos ang telepono at mag-focus sa teksto at MRZ.',
    cropped: 'Putol ang mga gilid — tiyaking kita ang lahat ng apat na sulok at ang MRZ code.',
    unreadable: 'Hindi mabasa nang malinaw ang detalye — mag-upload ng malinaw na larawan o PDF.',
    missing_required_fields:
      'May kulang na detalye (pangalan, numero, nasyonalidad, kapanganakan, o expiry) — kunan ang buong pahina.',
    guest_count_mismatch:
      'Hindi tugma ang bilang ng ID sa bilang ng bisita — mag-upload ng isang malinaw na ID bawat bisita.',
    guest_count_exceeded:
      'Nakarehistro na ang lahat ng bisita sa booking na ito. Makipag-ugnayan sa TruStay para sa pagbabago.',
  },
  bn: {
    intro:
      'আমরা এখনো এই ID স্ক্যানটি গ্রহণ করতে পারিনি। অনুগ্রহ করে নিচের বিষয়গুলো যাচাই করে পুনরায় আপলোড করুন:',
    low_confidence:
      'স্ক্যানের স্পষ্টতা ৮৫% মানদণ্ডের নিচে — ভালো আলোতে পুরো পৃষ্ঠার স্পষ্ট ছবি তুলুন।',
    document_expired:
      'নথিটির মেয়াদ শেষ বা চেক-আউটের আগেই শেষ হচ্ছে। দুবাই DET-এর জন্য বৈধ পাসপোর্ট বা Emirates ID আবশ্যক।',
    glare: 'ছবিতে আলোর ঝলকানি রয়েছে — ফ্ল্যাশ বন্ধ করুন এবং সরাসরি আলো এড়িয়ে ছবি তুলুন।',
    blur: 'ছবিটি ঝাপসা — ফোন স্থির রেখে লেখা ও MRZ লাইনে ফোকাস করুন।',
    cropped: 'নথির কিনারা কাটা পড়েছে — চারটি কোণা এবং নিচের MRZ কোড সম্পূর্ণ দেখা যাওয়া জরুরি।',
    unreadable: 'নথির তথ্য পরিষ্কারভাবে পড়া যায়নি — একটি স্পষ্ট ছবি বা PDF স্ক্যান আপলোড করুন।',
    missing_required_fields:
      'প্রয়োজনীয় তথ্য (নাম, নম্বর, জাতীয়তা, জন্ম বা মেয়াদ তারিখ) অসম্পূর্ণ — পুরো পৃষ্ঠা তুলুন।',
    guest_count_mismatch:
      'নথির সংখ্যা বুকিংয়ের অতিথির সংখ্যার সাথে মিলছে না — প্রতি অতিথির জন্য একটি স্পষ্ট ID আপলোড করুন।',
    guest_count_exceeded:
      'এই বুকিংয়ের সব অতিথি ইতোমধ্যে নিবন্ধিত। পরিবর্তনের জন্য TruStay-এর সাথে যোগাযোগ করুন।',
  },
  nl: {
    intro:
      'We konden deze ID-scan nog niet accepteren. Upload opnieuw na controle van:',
    low_confidence:
      'De scherpte is lager dan 85% — maak een heldere, rechte foto in hoge resolutie van de hele pagina.',
    document_expired:
      'Dit document is verlopen of verloopt vóór check-out. Dubai DET vereist een geldig paspoort of Emirates ID.',
    glare: 'Schittering gedetecteerd — schakel de flitser uit en vermijd direct licht.',
    blur: 'De foto is onscherp — houd uw telefoon stil en stel scherp op tekst en MRZ-regels.',
    cropped: 'Randen zijn afgesneden — zorg dat alle vier de hoeken en de MRZ-code zichtbaar zijn.',
    unreadable: 'Gegevens niet leesbaar — upload een duidelijke foto of scherpe PDF-scan.',
    missing_required_fields:
      'Verplichte velden ontbreken (naam, nummer, nationaliteit, geboorte- of vervaldatum) — fotografeer de hele pagina.',
    guest_count_mismatch:
      'Het aantal ID’s komt niet overeen met het aantal gasten — upload één duidelijk ID per gast.',
    guest_count_exceeded:
      'Alle gasten voor deze boeking zijn al geregistreerd. Neem contact op met TruStay voor wijzigingen.',
  },
  ko: {
    intro: '이 신분증 스캔을 아직 승인할 수 없습니다. 다음 사항을 확인한 후 다시 업로드해 주세요:',
    low_confidence:
      '선명도가 85% 기준 미만입니다 — 밝은 곳에서 신분증 전체 면을 선명하게 촬영해 주세요.',
    document_expired:
      '문서가 만료되었거나 체크아웃 이전에 만료됩니다. 두바이 DET는 유효한 여권 또는 Emirates ID를 요구합니다.',
    glare: '빛 반사가 감지되었습니다 — 플래시를 끄고 직사광선을 피해 촬영해 주세요.',
    blur: '사진이 흐립니다 — 휴대폰을 고정하고 글자와 MRZ 영역에 초점을 맞춰 주세요.',
    cropped: '가장자리가 잘렸습니다 — 네 모서리와 하단 MRZ 코드가 모두 보이도록 촬영해 주세요.',
    unreadable: '정보를 읽을 수 없습니다 — 가려지지 않은 선명한 사진이나 PDF를 업로드해 주세요.',
    missing_required_fields:
      '필수 항목(이름, 문서번호, 국적, 생년월일, 만료일)이 누락되었습니다 — 전체 면을 촬영해 주세요.',
    guest_count_mismatch:
      '신분증 수가 예약 인원과 일치하지 않습니다 — 투숙객당 1개의 선명한 신분증을 업로드해 주세요.',
    guest_count_exceeded:
      '이 예약의 모든 투숙객이 이미 등록되었습니다. 인원 변경은 TruStay에 문의해 주세요.',
  },
  ja: {
    intro: 'この身分証スキャンはまだ承認できませんでした。以下をご確認のうえ再アップロードしてください：',
    low_confidence:
      '鮮明度が85%基準を下回っています — 明るい場所で顔写真ページ全体をはっきり撮影してください。',
    document_expired:
      '有効期限切れ、またはチェックアウト前に期限が切れます。ドバイDETでは有効なパスポートまたはEmirates IDが必要です。',
    glare: '光の反射が検出されました — フラッシュをオフにし、直射光を避けて撮影してください。',
    blur: '画像がぼやけています — 端末を固定し、文字とMRZ行にピントを合わせてください。',
    cropped: '端が切れています — 四隅と下部のMRZコード全体が写るように撮影してください。',
    unreadable: '情報を読み取れませんでした — 遮蔽物のない鮮明な写真またはPDFをアップロードしてください。',
    missing_required_fields:
      '必須項目（氏名、番号、国籍、生年月日、有効期限）が読み取れませんでした — ページ全体を撮影してください。',
    guest_count_mismatch:
      '身分証の枚数が宿泊人数と一致しません — ご宿泊者1名につき1枚の鮮明な身分証をアップロードしてください。',
    guest_count_exceeded:
      'この予約の全ゲストはすでに登録済みです。人数変更はTruStayまでご連絡ください。',
  },
  pl: {
    intro:
      'Nie mogliśmy jeszcze zaakceptować tego skanu dokumentu. Prześlij go ponownie, sprawdzając:',
    low_confidence:
      'Czytelność jest poniżej progu 85% — zrób jasne, proste zdjęcie całej strony z danymi.',
    document_expired:
      'Dokument stracił ważność lub wygasa przed wymeldowaniem. Dubai DET wymaga ważnego dokumentu.',
    glare: 'Wykryto odblask — wyłącz lampę błyskową i unikaj bezpośredniego światła.',
    blur: 'Zdjęcie jest rozmyte — trzymaj telefon nieruchomo i ustaw ostrość na tekst oraz linię MRZ.',
    cropped: 'Krawędzie są ucięte — wszystkie cztery rogi i kod MRZ muszą być w pełni widoczne.',
    unreadable: 'Dane są nieczytelne — prześlij wyraźne zdjęcie lub czysty skan PDF.',
    missing_required_fields:
      'Brakuje wymaganych danych (imię, numer, obywatelstwo, data urodzenia/ważności) — sfotografuj całą stronę.',
    guest_count_mismatch:
      'Liczba dokumentów nie zgadza się z liczbą gości — prześlij po jednym dokumencie na gościa.',
    guest_count_exceeded:
      'Wszyscy goście tej rezerwacji są już zarejestrowani. Skontaktuj się z TruStay w sprawie zmian.',
  },
  uk: {
    intro:
      'Ми ще не змогли прийняти цей скан документа. Будь ласка, завантажте повторно, перевіривши:',
    low_confidence:
      'Чіткість нижча за поріг 85% — зробіть яскраве, рівне фото всієї сторінки з даними.',
    document_expired:
      'Термін дії документа минув або спливає до дати виїзду. Dubai DET вимагає дійсний паспорт або Emirates ID.',
    glare: 'Виявлено відблиски — вимкніть спалах і злегка нахиліть документ від прямого світла.',
    blur: 'Зображення розмите — тримайте телефон нерухомо та сфокусуйтесь на тексті й рядках MRZ.',
    cropped: 'Краї обрізані — переконайтеся, що видно всі чотири кути та нижній рядок MRZ.',
    unreadable: 'Дані не зчитуються — завантажте чітке фото або якісний PDF-скан.',
    missing_required_fields:
      'Відсутні обов’язкові поля (ім’я, номер, громадянство, дата народження або термін дії) — сфотографуйте сторінку повністю.',
    guest_count_mismatch:
      'Кількість документів не відповідає кількості гостей — завантажте по одному чіткому документу на гостя.',
    guest_count_exceeded:
      'Усіх гостей цього бронювання вже зареєстровано. Зверніться до TruStay для змін.',
  },
};

export interface HandoffNoticeLocale {
  medical: string;
  emergency: string;
  human: string;
}

export const HANDOFF_NOTICES_BY_LANGUAGE: Record<Language, HandoffNoticeLocale> = {
  en: {
    medical:
      '⚠️ TruStay Operations has been alerted with CRITICAL priority and a staff member is taking over this thread immediately. For urgent medical emergencies in Dubai, please call Ambulance 998 or Police 999 right away.',
    emergency:
      '🚨 Urgent alert dispatched to TruStay Operations! This conversation has been escalated for immediate human staff takeover — our Dubai team will assist you right away.',
    human:
      '👤 I have notified TruStay Operations and marked this conversation for staff takeover so a human specialist can assist you directly.',
  },
  ar: {
    medical:
      '⚠️ تم تنبيه فريق عمليات TruStay بشكل عاجل وتم تحويل المحادثة لموظف مختص فوراً. للطوارئ الطبية العاجلة في دبي يرجى الاتصال بالإسعاف 998 أو الشرطة 999.',
    emergency:
      '🚨 تم إرسال تنبيه عاجل إلى فريق عمليات TruStay وتم تحويل المحادثة لمتابعة فورية من أحد موظفينا. سيتواصل معك الفريق خلال دقائق.',
    human:
      '👤 تم إشعار فريق TruStay وتحويل محادثتك إلى أحد موظفي خدمة الضيوف للمساعدة المباشرة.',
  },
  hi: {
    medical:
      '⚠️ TruStay ऑपरेशंस टीम को तत्काल अलर्ट भेज दिया गया है और स्टाफ टेकओवर सक्रिय है। दुबई में चिकित्सा आपातकाल हेतु 998 (एम्बुलेंस) या 999 (पुलिस) पर कॉल करें।',
    emergency:
      '🚨 TruStay ऑपरेशंस टीम को तत्काल आपातकालीन अलर्ट भेज दिया गया है। हमारे स्टाफ सदस्य तुरंत आपसे जुड़ रहे हैं।',
    human:
      '👤 मैंने TruStay ऑपरेशंस टीम को सूचित कर दिया है और आपकी चैट लाइव स्टाफ सहायता के लिए ट्रांसफर कर दी गई है।',
  },
  ru: {
    medical:
      '⚠️ Команда TruStay Operations получила критическое оповещение и немедленно подключается. При экстренной медицинской ситуации в Дубае звоните 998 (скорая) или 999 (полиция).',
    emergency:
      '🚨 Срочное оповещение отправлено в TruStay Operations! Наш специалист в Дубае немедленно подключается к чату.',
    human:
      '👤 Я уведомил команду TruStay Operations и передал этот чат нашему специалисту для прямой помощи.',
  },
  fr: {
    medical:
      "⚠️ L'équipe d'urgence TruStay a été alertée immédiatement et reprend la conversation. Pour toute urgence médicale à Dubaï, appelez l'ambulance au 998 ou la police au 999.",
    emergency:
      "🚨 Alerte prioritaire envoyée à l'équipe TruStay Operations. Un membre de notre équipe reprend votre dossier immédiatement.",
    human:
      "👤 J'ai alerté l'équipe TruStay et transféré votre conversation à un agent humain qui va vous répondre rapidement.",
  },
  zh: {
    medical:
      '⚠️ 已向 TruStay 运营团队发送最高级别紧急警报，工作人员将立即接管。迪拜紧急医疗请立刻拨打救护车 998 或报警 999。',
    emergency: '🚨 已向 TruStay 运营团队发送紧急警报！迪拜团队工作人员将立即为您处理。',
    human: '👤 已通知 TruStay 运营团队并将对话转接人工专员，我们将尽快直接为您服务。',
  },
  de: {
    medical:
      '⚠️ TruStay Operations wurde mit höchster Priorität alarmiert und übernimmt sofort. Bei medizinischen Notfällen in Dubai wählen Sie bitte 998 (Rettungsdienst) oder 999 (Polizei).',
    emergency:
      '🚨 Dringender Alarm an TruStay Operations gesendet! Ein Mitarbeiter unseres Dubai-Teams hilft Ihnen sofort weiter.',
    human:
      '👤 Ich habe TruStay Operations informiert und diesen Chat für die persönliche Betreuung durch einen Mitarbeiter markiert.',
  },
  ur: {
    medical:
      '⚠️ TruStay آپریشنز ٹیم کو فوری ہنگامی الرٹ بھیج دیا گیا ہے اور عملہ فوری طور پر شامل ہو رہا ہے۔ دبئی میں طبی ایمرجنسی کے لیے 998 (ایمبولینس) یا 999 (پولیس) پر کال کریں۔',
    emergency:
      '🚨 TruStay آپریشنز ٹیم کو فوری ہنگامی اطلاع بھیج دی گئی ہے! ہماری دبئی ٹیم فوراً آپ کی مدد کرے گی۔',
    human:
      '👤 میں نے TruStay آپریشنز کو مطلع کر دیا ہے اور آپ کی چیٹ براہِ راست نمائندے کے حوالے کر دی گئی ہے۔',
  },
  es: {
    medical:
      '⚠️ Se ha alertado a TruStay Operations con prioridad CRÍTICA y un agente toma el control de inmediato. En emergencias médicas en Dubái, llama al 998 (Ambulancia) o 999 (Policía).',
    emergency:
      '🚨 ¡Alerta urgente enviada a TruStay Operations! Nuestro equipo en Dubái te atenderá de inmediato.',
    human:
      '👤 He avisado a TruStay Operations y marcado este chat para que un especialista humano te atienda directamente.',
  },
  it: {
    medical:
      '⚠️ TruStay Operations è stato allertato con priorità CRITICA e un operatore sta intervenendo subito. Per emergenze mediche a Dubai chiama il 998 (Ambulanza) o il 999 (Polizia).',
    emergency:
      '🚨 Allerta urgente inviata a TruStay Operations! Il nostro team a Dubai ti assisterà immediatamente.',
    human:
      '👤 Ho avvisato TruStay Operations e assegnato questa chat a un operatore umano per assisterti direttamente.',
  },
  pt: {
    medical:
      '⚠️ A TruStay Operations foi alertada com prioridade CRÍTICA e um agente assumirá imediatamente. Para emergências médicas em Dubai, ligue 998 (Ambulância) ou 999 (Polícia).',
    emergency:
      '🚨 Alerta urgente enviado à TruStay Operations! Nossa equipe em Dubai vai ajudar imediatamente.',
    human:
      '👤 Notifiquei a TruStay Operations e transferi esta conversa para um especialista humano.',
  },
  tr: {
    medical:
      '⚠️ TruStay Operasyon ekibine KRİTİK acil uyarı gönderildi ve temsilcimiz hemen devralıyor. Dubai’de acil tıbbi durumlar için 998 (Ambulans) veya 999 (Polis) numarasını arayın.',
    emergency:
      '🚨 TruStay Operasyon ekibine acil uyarı gönderildi! Dubai ekibimiz hemen size yardımcı olacaktır.',
    human:
      '👤 TruStay Operasyon ekibini bilgilendirdim ve bu sohbeti canlı destek uzmanımıza aktardım.',
  },
  fa: {
    medical:
      '⚠️ هشدار فوری با اولویت بحرانی به تیم عملیات TruStay ارسال شد و همکار ما فوراً پاسخگو خواهد بود. در مواقع اضطراری پزشکی در دبی با ۹۹۸ (آمبولانس) یا ۹۹۹ (پلیس) تماس بگیرید.',
    emergency:
      '🚨 هشدار فوری به تیم عملیات TruStay ارسال شد! تیم ما در دبی بلافاصله پیگیری خواهد کرد.',
    human:
      '👤 به تیم عملیات TruStay اطلاع داده شد و این گفتگو به کارشناس انسانی منتقل گردید.',
  },
  tl: {
    medical:
      '⚠️ Naabisuhan na ang TruStay Operations nang may CRITICAL priority at agad na tutulong ang staff. Para sa medikal na emergency sa Dubai, tumawag sa 998 (Ambulance) o 999 (Police).',
    emergency:
      '🚨 Naipadala na ang agarang alerto sa TruStay Operations! Agad kang tutulungan ng aming Dubai team.',
    human:
      '👤 Naabisuhan ko na ang TruStay Operations at inilipat ang chat na ito sa aming live staff specialist.',
  },
  bn: {
    medical:
      '⚠️ TruStay অপারেশনস টিমকে জরুরি সতর্কতা পাঠানো হয়েছে এবং একজন কর্মী সাথে সাথে যুক্ত হচ্ছেন। দুবাইয়ে চিকিৎসা জরুরি অবস্থায় ৯৯৮ (অ্যাম্বুলেন্স) বা ৯৯৯ (পুলিশ)-এ কল করুন।',
    emergency:
      '🚨 TruStay অপারেশনস টিমকে জরুরি সতর্কতা পাঠানো হয়েছে! আমাদের দুবাই টিম এখনই আপনাকে সহায়তা করবে।',
    human:
      '👤 আমি TruStay অপারেশনস টিমকে জানিয়েছি এবং সরাসরি সহায়তার জন্য আপনার চ্যাট একজন প্রতিনিধির কাছে হস্তান্তর করেছি।',
  },
  nl: {
    medical:
      '⚠️ TruStay Operations is met KRITIEKE prioriteit gewaarschuwd en een medewerker neemt direct over. Bel bij medische noodgevallen in Dubai 998 (Ambulance) of 999 (Politie).',
    emergency:
      '🚨 Dringende melding verzonden naar TruStay Operations! Ons team in Dubai helpt u direct.',
    human:
      '👤 Ik heb TruStay Operations gewaarschuwd en dit gesprek overgedragen aan een medewerker.',
  },
  ko: {
    medical:
      '⚠️ TruStay 운영팀에 긴급 알림이 전송되었으며 직원이 즉시 상담을 이어받습니다. 두바이 응급 의료 상황 시 998(구급차) 또는 999(경찰)로 즉시 전화하세요.',
    emergency:
      '🚨 TruStay 운영팀에 긴급 알림이 발송되었습니다! 두바이 담당 팀이 즉시 지원해 드립니다.',
    human:
      '👤 TruStay 운영팀에 알렸으며 담당 직원이 직접 도와드릴 수 있도록 대화를 연결했습니다.',
  },
  ja: {
    medical:
      '⚠️ TruStay運営チームに最優先で緊急通知を送信し、スタッフが直ちに引き継ぎます。ドバイでの医療緊急時は直ちに998（救急）または999（警察）へお電話ください。',
    emergency:
      '🚨 TruStay運営チームへ緊急アラートを送信しました！ドバイの担当スタッフが直ちに対応いたします。',
    human:
      '👤 TruStay運営チームへ通知し、担当スタッフによる直接サポートへ切り替えました。',
  },
  pl: {
    medical:
      '⚠️ Zespół TruStay Operations otrzymał krytyczny alert i natychmiast przejmuje czat. W nagłych wypadkach medycznych w Dubaju zadzwoń pod 998 (Pogotowie) lub 999 (Policja).',
    emergency:
      '🚨 Pilny alert wysłany do TruStay Operations! Nasz zespół w Dubaju natychmiast Ci pomoże.',
    human:
      '👤 Powiadomiłem zespół TruStay Operations i przekazałem tę rozmowę naszemu specjaliście.',
  },
  uk: {
    medical:
      '⚠️ Команда TruStay Operations отримала критичне сповіщення і негайно підключається. У разі медичної екстреної ситуації в Дубаї телефонуйте 998 (швидка) або 999 (поліція).',
    emergency:
      '🚨 Термінове сповіщення надіслано до TruStay Operations! Наша команда в Дубаї негайно допоможе вам.',
    human:
      '👤 Я повідомив команду TruStay Operations і передав цей чат нашому спеціалісту для прямої допомоги.',
  },
};

export function formatIdGateReply(
  language: Language,
  completed: number,
  required: number
): string {
  const count = `${completed}/${required}`;
  const map: Record<Language, string> = {
    en: `Please complete Step 1: ID (Registration) first (${count} guest ID(s) received) by opening the ID (Registration) card and uploading a valid Passport or Emirates ID. As soon as your ID is received, all apartment details — including your unit address, check-in instructions, Keyless smart-lock access, Wi-Fi password, parking bay, and building facilities — will unlock automatically.`,
    ar: `يرجى إكمال الخطوة الأولى (تسجيل الهوية — تم استلام ${count} من الضيوف) أولاً عبر فتح بطاقة "تسجيل الهوية" ورفع صورة جواز السفر أو الهوية الإماراتية. بمجرد استلام الهوية، ستُفتح لك تلقائياً جميع تفاصيل الشقة والعنوان وتعليمات الدخول الذكي (Keyless) والواي فاي ومواقف السيارات ومرافق المبنى.`,
    hi: `कृपया पहले चरण 1 — ID पंजीकरण (${count} अतिथि पंजीकृत) पूरा करें। "ID पंजीकरण" कार्ड खोलकर अपना पासपोर्ट या Emirates ID अपलोड करें। आपकी ID प्राप्त होते ही अपार्टमेंट का पता, चेक-इन विवरण, Keyless एक्सेस, Wi-Fi पासवर्ड और बिल्डिंग की सभी जानकारी तुरंत अनलॉक हो जाएगी।`,
    ru: `Пожалуйста, сначала завершите Шаг 1 — «Регистрация ID» (${count} гостей зарегистрировано), загрузив действующий паспорт или Emirates ID. Как только документ будет получен, адрес апартаментов, инструкции по заезду, доступ Keyless, пароль Wi-Fi, парковка и удобства откроются автоматически.`,
    fr: `Veuillez d'abord compléter l'Étape 1 — Pièce d'identité (${count} voyageur(s) enregistré(s)) en téléversant votre Passeport ou Emirates ID dans la carte « Pièce d'identité ». Dès réception de votre pièce d'identité, tous les détails de l'appartement (adresse, arrivée, accès Keyless, Wi-Fi, parking et équipements) seront débloqués immédiatement.`,
    zh: `请先完成第 1 步“证件登记 (ID)”（已登记 ${count} 位宾客），打开证件登记卡片上传有效护照或 Emirates ID。收到证件后，公寓地址、入住指引、Keyless 智能门锁、Wi-Fi 密码、车位和大楼设施将自动解锁。`,
    de: `Bitte schließen Sie zuerst Schritt 1: Ausweisregistrierung (${count} Gäste registriert) ab, indem Sie Ihren gültigen Reisepass oder Emirates ID hochladen. Sobald Ihr Ausweis vorliegt, werden Adresse, Check-in, Keyless-Zugang, WLAN-Passwort, Parkplatz und Gebäudeinfos automatisch freigeschaltet.`,
    ur: `براہِ کرم پہلے مرحلہ 1 — شناختی کارڈ رجسٹریشن (${count} مہمان رجسٹرڈ) مکمل کریں اور اپنا درست پاسپورٹ یا ایمریٹس آئی ڈی اپ لوڈ کریں۔ ID موصول ہوتے ہی اپارٹمنٹ کا پتہ، چیک اِن ہدایات، Keyless رسائی، وائی فائی پاس ورڈ، پارکنگ اور سہولیات خودکار طور پر کھل جائیں گی۔`,
    es: `Por favor completa primero el Paso 1: Registro de ID (${count} huéspedes registrados) subiendo un Pasaporte o Emirates ID válido. En cuanto recibamos tu documento, se desbloquearán automáticamente la dirección, check-in, acceso Keyless, Wi-Fi, estacionamiento e instalaciones.`,
    it: `Completa prima il Passo 1: Registrazione ID (${count} ospiti registrati) caricando un Passaporto o Emirates ID valido. Appena ricevuto il documento, indirizzo, check-in, accesso Keyless, password Wi-Fi, parcheggio e servizi si sbloccheranno automaticamente.`,
    pt: `Por favor conclua primeiro o Passo 1: Registro de ID (${count} hóspede(s) registrado(s)) enviando um Passaporte ou Emirates ID válido. Assim que seu documento for recebido, endereço, check-in, acesso Keyless, Wi-Fi, estacionamento e comodidades serão desbloqueados automaticamente.`,
    tr: `Lütfen önce Adım 1: Kimlik Kaydı (${count} misafir kayıtlı) bölümünden geçerli Pasaport veya Emirates ID belgenizi yükleyin. Kimliğiniz alındığında daire adresi, giriş talimatları, Keyless erişimi, Wi-Fi şifresi, otopark ve tesis detayları otomatik olarak açılacaktır.`,
    fa: `لطفاً ابتدا مرحله ۱ — ثبت مدرک شناسایی (${count} مهمان ثبت شده) را با بارگذاری پاسپورت یا Emirates ID معتبر تکمیل کنید. به محض دریافت مدرک، آدرس آپارتمان، راهنمای ورود، قفل هوشمند Keyless، رمز وای‌فای، پارکینگ و امکانات به‌صورت خودکار باز خواهند شد.`,
    tl: `Mangyaring kumpletuhin muna ang Hakbang 1: Pagpaparehistro ng ID (${count} bisitang nakarehistro) sa pamamagitan ng pag-upload ng Passport o Emirates ID. Kapag natanggap ang iyong ID, awtomatikong mabubuksan ang address, check-in, Keyless, Wi-Fi password, parking, at mga pasilidad.`,
    bn: `অনুগ্রহ করে প্রথমে ধাপ ১ — ID নিবন্ধন (${count} অতিথি নিবন্ধিত) সম্পন্ন করুন এবং বৈধ পাসপোর্ট বা Emirates ID আপলোড করুন। আপনার ID পাওয়ার সাথে সাথেই অ্যাপার্টমেন্টের ঠিকানা, চেক-ইন, Keyless অ্যাক্সেস, Wi-Fi পাসওয়ার্ড, পার্কিং ও সুবিধাগুলো স্বয়ংক্রিয়ভাবে আনলক হয়ে যাবে।`,
    nl: `Voltooi eerst Stap 1: ID-registratie (${count} gast(en) geregistreerd) door een geldig paspoort of Emirates ID te uploaden. Zodra uw ID is ontvangen, worden adres, check-in, Keyless-toegang, Wi-Fi-wachtwoord, parkeren en faciliteiten automatisch ontgrendeld.`,
    ko: `먼저 1단계: 신분증 등록(${count}명 등록 완료) 카드에서 유효한 여권 또는 Emirates ID를 업로드해 주세요. 신분증이 접수되면 객실 주소, 체크인 안내, Keyless 스마트 출입, Wi-Fi 비밀번호, 주차 및 부대시설 정보가 자동으로 열립니다.`,
    ja: `まずはステップ1「身分証登録 (ID)」（${count}名登録済み）から有効なパスポートまたはEmirates IDをアップロードしてください。身分証を受領次第、お部屋の住所、チェックイン方法、Keyless解錠、Wi-Fiパスワード、駐車場・館内施設が自動的に解除されます。`,
    pl: `Najpierw ukończ Krok 1: Rejestracja ID (${count} zarejestrowanych gości), przesyłając ważny paszport lub Emirates ID. Po otrzymaniu dokumentu adres apartamentu, instrukcje zameldowania, dostęp Keyless, hasło Wi-Fi, parking i udogodnienia odblokują się automatycznie.`,
    uk: `Будь ласка, спочатку завершіть Крок 1: Реєстрація ID (${count} гостей зареєстровано), завантаживши дійсний паспорт або Emirates ID. Щойно документ буде отримано, адреса апартаментів, інструкції заїзду, доступ Keyless, пароль Wi-Fi, паркінг та зручності розблокуються автоматично.`,
  };
  return map[language];
}

export function formatPdfDeliveryMessage(params: {
  language: Language;
  invoiceNumber: string;
  unitName: string;
  totalAed: number;
  nights: number;
}): string {
  const { language, invoiceNumber, unitName, totalAed, nights } = params;
  const amt = `AED ${totalAed.toFixed(2)}`;
  const map: Record<Language, string> = {
    en: `Your TruStay Booking Agreement & Tax Invoice (${invoiceNumber}) for ${unitName} (${nights} night(s) — Total ${amt}) is ready. Tap the secure button below to download your PDF via a 15-minute encrypted link.`,
    ar: `تم إصدار اتفاقية الحجز والفاتورة الضريبية (${invoiceNumber}) لإقامتك في ${unitName} (${nights} ليلة — الإجمالي ${amt}). يمكنك تحميل نسخة PDF عبر الرابط المؤمّن أدناه (صالح لمدة 15 دقيقة).`,
    hi: `${unitName} (${nights} रातें — कुल ${amt}) के लिए आपका बुकिंग अनुबंध और टैक्स इनवॉइस (${invoiceNumber}) तैयार है। नीचे दिए सुरक्षित बटन से PDF डाउनलोड करें (15-मिनट वैध साइन लिंक)।`,
    ru: `Ваш договор бронирования и налоговый счёт (${invoiceNumber}) для ${unitName} (${nights} ноч. — Итого ${amt}) готов. Нажмите кнопку ниже для скачивания PDF по защищённой ссылке (15 мин).`,
    fr: `Votre contrat de séjour et facture fiscale (${invoiceNumber}) pour ${unitName} (${nights} nuit(s) — Total ${amt}) est prêt. Utilisez le bouton sécurisé ci-dessous pour télécharger votre PDF (lien signé valable 15 minutes).`,
    zh: `您入住 ${unitName}（${nights} 晚 — 总计 ${amt}）的 TruStay 预订协议与税务发票（${invoiceNumber}）已生成。请点击下方安全按钮下载 PDF（15 分钟有效加密链接）。`,
    de: `Ihre TruStay Buchungsvereinbarung & Rechnung (${invoiceNumber}) für ${unitName} (${nights} Nächte — Gesamt ${amt}) ist bereit. Tippen Sie unten auf den sicheren Button zum PDF-Download (15 Min. gültig).`,
    ur: `${unitName} (${nights} راتیں — کل ${amt}) کے لیے آپ کا TruStay بکنگ معاہدہ اور ٹیکس انوائس (${invoiceNumber}) تیار ہے۔ 15 منٹ کے محفوظ لنک کے ذریعے PDF ڈاؤن لوڈ کرنے کے لیے نیچے دیے گئے بٹن پر کلک کریں۔`,
    es: `Tu Contrato de Reserva y Factura Fiscal (${invoiceNumber}) para ${unitName} (${nights} noche(s) — Total ${amt}) está listo. Pulsa el botón seguro abajo para descargar tu PDF (enlace válido 15 minutos).`,
    it: `Il tuo Contratto di Soggiorno e Fattura Fiscale (${invoiceNumber}) per ${unitName} (${nights} notti — Totale ${amt}) è pronto. Tocca il pulsante sicuro qui sotto per scaricare il PDF (valido 15 minuti).`,
    pt: `Seu Contrato de Reserva e Fatura Fiscal (${invoiceNumber}) para ${unitName} (${nights} noite(s) — Total ${amt}) está pronto. Toque no botão seguro abaixo para baixar seu PDF (link válido por 15 minutos).`,
    tr: `${unitName} (${nights} gece — Toplam ${amt}) için TruStay Konaklama Sözleşmesi ve Faturanız (${invoiceNumber}) hazır. PDF dosyanızı 15 dakikalık güvenli bağlantıyla indirmek için aşağıdaki düğmeye dokunun.`,
    fa: `قرارداد اقامت و فاکتور مالیاتی TruStay (${invoiceNumber}) برای ${unitName} (${nights} شب — مجموع ${amt}) آماده است. برای دانلود PDF با لینک امن ۱۵ دقیقه‌ای روی دکمه زیر بزنید.`,
    tl: `Handa na ang iyong TruStay Booking Agreement at Tax Invoice (${invoiceNumber}) para sa ${unitName} (${nights} gabi — Kabuuan ${amt}). Pindutin ang secure button sa ibaba para i-download ang PDF (valid 15 minuto).`,
    bn: `${unitName} (${nights} রাত — মোট ${amt})-এর জন্য আপনার TruStay বুকিং চুক্তি ও ট্যাক্স ইনভয়েস (${invoiceNumber}) প্রস্তুত। ১৫ মিনিটের সুরক্ষিত লিঙ্কে PDF ডাউনলোড করতে নিচের বাটনে চাপুন।`,
    nl: `Uw TruStay Boekingsovereenkomst & Factuur (${invoiceNumber}) voor ${unitName} (${nights} nacht(en) — Totaal ${amt}) staat klaar. Tik hieronder om uw PDF via een beveiligde link van 15 minuten te downloaden.`,
    ko: `${unitName}(${nights}박 — 총 ${amt})의 TruStay 숙박 계약서 및 세금 계산서(${invoiceNumber})가 준비되었습니다. 아래 보안 버튼을 눌러 15분 유효 암호화 링크로 PDF를 다운로드하세요.`,
    ja: `${unitName}（${nights}泊 — 合計 ${amt}）のTruStay宿泊契約書および請求書（${invoiceNumber}）が準備できました。下の安全なボタンから15分間有効なリンクでPDFをダウンロードしてください。`,
    pl: `Twoja Umowa Rezerwacji i Faktura (${invoiceNumber}) dla ${unitName} (${nights} nocy — Razem ${amt}) jest gotowa. Kliknij poniższy przycisk, aby pobrać plik PDF przez 15-minutowy bezpieczny link.`,
    uk: `Ваш договір бронювання та податковий рахунок (${invoiceNumber}) для ${unitName} (${nights} ноч. — Разом ${amt}) готовий. Натисніть кнопку нижче, щоб завантажити PDF за захищеним посиланням (15 хв).`,
  };
  return map[language];
}

export function formatMaintenanceConfirmation(params: {
  language: Language;
  ticketNumber: string;
  unitName: string;
}): string {
  const { language, ticketNumber, unitName } = params;
  const map: Record<Language, string> = {
    en: `Maintenance Request ${ticketNumber} has been logged and sent directly to our Maintenance Department for ${unitName}. Our team will follow up with you promptly.`,
    ar: `تم تسجيل طلب الصيانة رقم ${ticketNumber} وإرساله مباشرة إلى قسم الصيانة المختص للوحدة ${unitName}. سيتابع فريقنا الأمر معك في أقرب وقت.`,
    hi: `आपका मेंटेनेंस अनुरोध ${ticketNumber} दर्ज हो गया है और ${unitName} के लिए हमारे मेंटेनेंस विभाग को भेज दिया गया है। हमारी टीम शीघ्र आपसे संपर्क करेगी।`,
    ru: `Заявка на обслуживание ${ticketNumber} зарегистрирована и направлена в службу эксплуатации для ${unitName}. Наша команда свяжется с вами в ближайшее время.`,
    fr: `Votre demande de maintenance ${ticketNumber} a bien été transmise à notre service de maintenance pour ${unitName}. Notre équipe reviendra vers vous rapidement.`,
    zh: `您的维修报修单 ${ticketNumber} 已登记并直接发送至 ${unitName} 对应的工程维修部，我们的团队将尽快为您跟进处理。`,
    de: `Ihre Wartungsanfrage ${ticketNumber} wurde erfasst und direkt an unsere Wartungsabteilung für ${unitName} gesendet. Unser Team meldet sich umgehend.`,
    ur: `آپ کی مینٹیننس درخواست ${ticketNumber} درج ہو چکی ہے اور ${unitName} کے لیے براہِ راست مینٹیننس ڈیپارٹمنٹ کو بھیج دی گئی ہے۔ ہماری ٹیم جلد آپ سے رابطہ کرے گی۔`,
    es: `Tu solicitud de mantenimiento ${ticketNumber} ha sido registrada y enviada directamente al departamento de mantenimiento para ${unitName}. Nuestro equipo te responderá pronto.`,
    it: `La richiesta di manutenzione ${ticketNumber} è stata registrata e inoltrata direttamente al reparto manutenzione per ${unitName}. Il nostro team ti aggiornerà a breve.`,
    pt: `Seu pedido de manutenção ${ticketNumber} foi registrado e enviado diretamente ao departamento de manutenção para ${unitName}. Nossa equipe entrará em contato em breve.`,
    tr: `${ticketNumber} numaralı bakım talebiniz kaydedildi ve ${unitName} için doğrudan Bakım Departmanımıza iletildi. Ekibimiz en kısa sürede sizinle ilgilenecektir.`,
    fa: `درخواست تعمیرات شماره ${ticketNumber} ثبت شد و مستقیماً برای واحد ${unitName} به بخش تعمیرات ارسال گردید. تیم ما به‌زودی پیگیری خواهد کرد.`,
    tl: `Naitala na ang Maintenance Request ${ticketNumber} at direktang ipinadala sa Maintenance Department para sa ${unitName}. Makikipag-ugnayan agad ang aming team.`,
    bn: `আপনার রক্ষণাবেক্ষণ অনুরোধ ${ticketNumber} নথিভুক্ত হয়েছে এবং ${unitName}-এর জন্য সরাসরি রক্ষণাবেক্ষণ বিভাগে পাঠানো হয়েছে। আমাদের দল দ্রুত যোগাযোগ করবে।`,
    nl: `Onderhoudsmelding ${ticketNumber} is geregistreerd en direct doorgestuurd naar onze onderhoudsdienst voor ${unitName}. Ons team neemt spoedig contact op.`,
    ko: `유지보수 요청 ${ticketNumber}이(가) 접수되어 ${unitName} 담당 유지보수 부서로 즉시 전달되었습니다. 담당 팀이 신속히 안내해 드리겠습니다.`,
    ja: `メンテナンス依頼 ${ticketNumber} を受付け、${unitName} 担当のメンテナンス部門へ直接通知しました。担当チームより速やかにご連絡いたします。`,
    pl: `Zgłoszenie usterki ${ticketNumber} zostało zapisane i przekazane bezpośrednio do działu technicznego dla ${unitName}. Nasz zespół wkrótce się z Tobą skontaktuje.`,
    uk: `Запит на обслуговування ${ticketNumber} зареєстровано й одразу передано до відділу обслуговування для ${unitName}. Наша команда зв’яжеться з вами найближчим часом.`,
  };
  return map[language];
}

export function formatMaintenanceStatusUpdate(params: {
  language: Language;
  ticketNumber: string;
  status: string;
  staffNotes?: string | null;
}): string {
  const { language, ticketNumber, status, staffNotes } = params;
  const cleanStatus = status.replace('_', ' ');
  const noteSuffix = staffNotes ? `\n${staffNotes}` : '';
  const map: Record<Language, string> = {
    en: `Maintenance update for ${ticketNumber}: status is now "${cleanStatus}".${staffNotes ? `\nNote: ${staffNotes}` : ''}`,
    ar: `تحديث لطلب الصيانة ${ticketNumber}: الحالة الآن (${cleanStatus}).${staffNotes ? `\nملاحظة الفريق: ${staffNotes}` : ''}`,
    hi: `मेंटेनेंस अनुरोध ${ticketNumber} अपडेट: स्थिति अब "${cleanStatus}" है।${staffNotes ? `\nटीम नोट: ${staffNotes}` : ''}`,
    ru: `Обновление по заявке ${ticketNumber}: новый статус — «${cleanStatus}».${noteSuffix}`,
    fr: `Mise à jour de votre demande de maintenance ${ticketNumber} : statut « ${cleanStatus} ».${staffNotes ? `\nNote : ${staffNotes}` : ''}`,
    zh: `维修单 ${ticketNumber} 状态更新：当前状态为「${cleanStatus}」。${noteSuffix}`,
    de: `Wartungs-Update zu ${ticketNumber}: Status ist jetzt „${cleanStatus}“.${noteSuffix}`,
    ur: `مینٹیننس درخواست ${ticketNumber} اپ ڈیٹ: موجودہ حیثیت "${cleanStatus}" ہے۔${noteSuffix}`,
    es: `Actualización de mantenimiento ${ticketNumber}: el estado ahora es «${cleanStatus}».${noteSuffix}`,
    it: `Aggiornamento manutenzione ${ticketNumber}: stato attuale «${cleanStatus}».${noteSuffix}`,
    pt: `Atualização de manutenção ${ticketNumber}: status agora é «${cleanStatus}».${noteSuffix}`,
    tr: `${ticketNumber} bakım talebi güncellemesi: güncel durum "${cleanStatus}".${noteSuffix}`,
    fa: `به‌روزرسانی درخواست تعمیرات ${ticketNumber}: وضعیت اکنون «${cleanStatus}» است.${noteSuffix}`,
    tl: `Update sa maintenance request ${ticketNumber}: ang status ngayon ay "${cleanStatus}".${noteSuffix}`,
    bn: `রক্ষণাবেক্ষণ অনুরোধ ${ticketNumber} আপডেট: বর্তমান অবস্থা "${cleanStatus}"।${noteSuffix}`,
    nl: `Onderhoudsupdate voor ${ticketNumber}: status is nu "${cleanStatus}".${noteSuffix}`,
    ko: `유지보수 요청 ${ticketNumber} 업데이트: 현재 상태는 "${cleanStatus}"입니다.${noteSuffix}`,
    ja: `メンテナンス依頼 ${ticketNumber} の更新：現在のステータスは「${cleanStatus}」です。${noteSuffix}`,
    pl: `Aktualizacja zgłoszenia ${ticketNumber}: aktualny status to „${cleanStatus}”.${noteSuffix}`,
    uk: `Оновлення запиту ${ticketNumber}: новий статус — «${cleanStatus}».${noteSuffix}`,
  };
  return map[language];
}

export function formatPreArrivalReminder(params: {
  language: Language;
  urgencyLabel: string;
  unitName: string;
  unlocked: boolean;
  checkInDate: string;
  reservationCode: string;
  missingBullets: string;
  stayMagicUrl: string;
}): string {
  const {
    language,
    urgencyLabel,
    unitName,
    unlocked,
    checkInDate,
    reservationCode,
    missingBullets,
    stayMagicUrl,
  } = params;

  const genericResidence: Record<Language, string> = {
    en: 'your TruStay residence',
    ar: 'إقامتك في TruStay',
    hi: 'आपके TruStay निवास',
    ru: 'ваших апартаментах TruStay',
    fr: 'votre résidence TruStay',
    zh: '您的 TruStay 公寓',
    de: 'Ihrer TruStay-Residenz',
    ur: 'آپ کی TruStay رہائش گاہ',
    es: 'tu residencia TruStay',
    it: 'la tua residenza TruStay',
    pt: 'sua residência TruStay',
    tr: 'TruStay rezidansınızda',
    fa: 'اقامتگاه TruStay شما',
    tl: 'iyong TruStay residence',
    bn: 'আপনার TruStay নিবাসে',
    nl: 'uw TruStay-verblijf',
    ko: 'TruStay 레지던스',
    ja: 'TruStayレジデンス',
    pl: 'Twoim apartamencie TruStay',
    uk: 'ваших апартаментах TruStay',
  };

  const place = unlocked ? unitName : genericResidence[language];

  if (language === 'ar') {
    return [
      `تذكير ودي قبل الوصول (${urgencyLabel}) — TruStay`,
      `نتطلع لاستقبالك في ${place} بتاريخ ${checkInDate} (الحجز ${reservationCode}).`,
      `يرجى إكمال تسجيل الهوية والخطوات المتبقية لفتح تفاصيل الشقة وإصدار تصريح الدخول وتفعيل تطبيق Keyless:`,
      missingBullets,
      `أكمل التسجيل مباشرة من هنا: ${stayMagicUrl}`,
    ].join('\n');
  }

  if (language === 'fr') {
    return [
      `Rappel de pré-arrivée (${urgencyLabel}) — TruStay`,
      `Nous avons hâte de vous accueillir à ${place} le ${checkInDate} (réservation ${reservationCode}).`,
      `Pour débloquer les détails de l'appartement, préparer l'accès réception et l'application Keyless, merci de compléter :`,
      missingBullets,
      `Lien direct sécurisé : ${stayMagicUrl}`,
    ].join('\n');
  }

  if (language === 'hi') {
    return [
      `प्री-अराइवल रिमाइंडर (${urgencyLabel}) — TruStay`,
      `हम ${checkInDate} को ${place} (बुकिंग ${reservationCode}) में आपका स्वागत करने के लिए उत्साहित हैं।`,
      `अपार्टमेंट विवरण अनलॉक करने, रिसेप्शन स्वीकृति और Keyless ऐप एक्सेस के लिए कृपया शेष विवरण पूरा करें:`,
      missingBullets,
      `सीधा लिंक: ${stayMagicUrl}`,
    ].join('\n');
  }

  const headers: Record<Language, [string, string, string, string]> = {
    en: [
      `Friendly Pre-Arrival Reminder (${urgencyLabel} before check-in) — TruStay`,
      `We look forward to welcoming you to ${place} on ${checkInDate} (Reservation ${reservationCode}).`,
      `To unlock your apartment details and ensure smooth reception clearance and ALMUHARK Keyless App access, please complete your remaining items:`,
      `Complete intake here: ${stayMagicUrl}`,
    ],
    ar: ['', '', '', ''],
    hi: ['', '', '', ''],
    fr: ['', '', '', ''],
    ru: [
      `Напоминание перед заездом (${urgencyLabel}) — TruStay`,
      `Ждём вас в ${place} ${checkInDate} (Бронирование ${reservationCode}).`,
      `Чтобы открыть детали апартаментов и активировать доступ Keyless, пожалуйста, завершите оставшиеся шаги:`,
      `Завершить регистрацию: ${stayMagicUrl}`,
    ],
    zh: [
      `入住前温馨提醒（距离入住 ${urgencyLabel}）— TruStay`,
      `期待于 ${checkInDate} 在 ${place} 迎接您的到来（预订编号 ${reservationCode}）。`,
      `为解锁公寓详情并激活 Keyless 智能门锁，请尽快完成以下剩余步骤：`,
      `点击此处完成登记：${stayMagicUrl}`,
    ],
    de: [
      `Freundliche Erinnerung vor Anreise (${urgencyLabel}) — TruStay`,
      `Wir freuen uns auf Ihren Aufenthalt in ${place} am ${checkInDate} (Buchung ${reservationCode}).`,
      `Bitte vervollständigen Sie die offenen Punkte, um Ihre Wohnungsdetails und den Keyless-Zugang freizuschalten:`,
      `Hier abschließen: ${stayMagicUrl}`,
    ],
    ur: [
      `آمد سے پہلے کی یاد دہانی (${urgencyLabel}) — TruStay`,
      `ہم ${checkInDate} کو ${place} (بکنگ ${reservationCode}) میں آپ کا خیرمقدم کرنے کے منتظر ہیں۔`,
      `اپارٹمنٹ کی تفصیلات کھولنے اور Keyless رسائی کے لیے براہِ کرم باقی مراحل مکمل کریں:`,
      `رجسٹریشن مکمل کریں: ${stayMagicUrl}`,
    ],
    es: [
      `Recordatorio Pre-llegada (${urgencyLabel}) — TruStay`,
      `Esperamos recibirte en ${place} el ${checkInDate} (Reserva ${reservationCode}).`,
      `Para desbloquear los detalles del apartamento y activar tu acceso Keyless, completa los pasos pendientes:`,
      `Completar registro aquí: ${stayMagicUrl}`,
    ],
    it: [
      `Promemoria Pre-arrivo (${urgencyLabel}) — TruStay`,
      `Non vediamo l’ora di accoglierti presso ${place} il ${checkInDate} (Prenotazione ${reservationCode}).`,
      `Per sbloccare i dettagli dell’appartamento e l’accesso Keyless, completa gli elementi rimanenti:`,
      `Completa qui: ${stayMagicUrl}`,
    ],
    pt: [
      `Lembrete Pré-chegada (${urgencyLabel}) — TruStay`,
      `Estamos ansiosos para recebê-lo em ${place} em ${checkInDate} (Reserva ${reservationCode}).`,
      `Para liberar os detalhes do apartamento e ativar o acesso Keyless, conclua os itens pendentes:`,
      `Concluir registro aqui: ${stayMagicUrl}`,
    ],
    tr: [
      `Varış Öncesi Hatırlatma (${urgencyLabel}) — TruStay`,
      `${checkInDate} tarihinde ${place} (Rezervasyon ${reservationCode}) sizi ağırlamayı bekliyoruz.`,
      `Daire detaylarını açmak ve Keyless erişimini etkinleştirmek için lütfen kalan adımları tamamlayın:`,
      `Kaydı tamamlayın: ${stayMagicUrl}`,
    ],
    fa: [
      `یادآوری پیش از ورود (${urgencyLabel}) — TruStay`,
      `مشتاقانه منتظر میزبانی شما در ${place} در تاریخ ${checkInDate} (رزرو ${reservationCode}) هستیم.`,
      `برای باز شدن جزئیات آپارتمان و فعال‌سازی Keyless لطفاً موارد باقی‌مانده را تکمیل کنید:`,
      `تکمیل ثبت‌نام: ${stayMagicUrl}`,
    ],
    tl: [
      `Paalala Bago Dumating (${urgencyLabel}) — TruStay`,
      `Inaasahan naming tanggapin ka sa ${place} sa ${checkInDate} (Reserbasyon ${reservationCode}).`,
      `Upang mabuksan ang detalye ng apartment at Keyless access, pakikumpleto ang natitirang hakbang:`,
      `Kumpletuhin dito: ${stayMagicUrl}`,
    ],
    bn: [
      `আগমন-পূর্ব স্মারক (${urgencyLabel}) — TruStay`,
      `${checkInDate} তারিখে ${place} (বুকিং ${reservationCode})-এ আপনাকে স্বাগত জানাতে আমরা অপেক্ষায় আছি।`,
      `অ্যাপার্টমেন্টের তথ্য ও Keyless অ্যাক্সেস আনলক করতে অনুগ্রহ করে বাকি ধাপগুলো সম্পন্ন করুন:`,
      `এখানে সম্পন্ন করুন: ${stayMagicUrl}`,
    ],
    nl: [
      `Vriendelijke herinnering voor aankomst (${urgencyLabel}) — TruStay`,
      `We kijken ernaar uit u op ${checkInDate} te verwelkomen in ${place} (Reservering ${reservationCode}).`,
      `Voltooi de resterende stappen om uw appartementsgegevens en Keyless-toegang te ontgrendelen:`,
      `Hier voltooien: ${stayMagicUrl}`,
    ],
    ko: [
      `도착 전 안내 알림 (${urgencyLabel} 전) — TruStay`,
      `${checkInDate} ${place}(예약 ${reservationCode})에서 뵙기를 기대합니다.`,
      `객실 정보 잠금 해제와 Keyless 출입 활성화를 위해 남은 항목을 완료해 주세요:`,
      `여기서 완료하기: ${stayMagicUrl}`,
    ],
    ja: [
      `ご到着前リマインダー（チェックイン${urgencyLabel}前）— TruStay`,
      `${checkInDate}に${place}（予約 ${reservationCode}）にてお迎えできることを楽しみにしております。`,
      `お部屋の詳細とKeylessアクセスを解除するため、残りの項目をご入力ください：`,
      `こちらから完了：${stayMagicUrl}`,
    ],
    pl: [
      `Przypomnienie przed przyjazdem (${urgencyLabel}) — TruStay`,
      `Czekamy na Ciebie w ${place} dnia ${checkInDate} (Rezerwacja ${reservationCode}).`,
      `Aby odblokować szczegóły apartamentu i dostęp Keyless, uzupełnij pozostałe elementy:`,
      `Uzupełnij tutaj: ${stayMagicUrl}`,
    ],
    uk: [
      `Нагадування перед заїздом (${urgencyLabel}) — TruStay`,
      `Чекаємо на вас у ${place} ${checkInDate} (Бронювання ${reservationCode}).`,
      `Щоб відкрити деталі апартаментів та активувати доступ Keyless, завершіть залишені кроки:`,
      `Завершити реєстрацію: ${stayMagicUrl}`,
    ],
  };

  const [h1, h2, h3, h4] = headers[language];
  return [h1, h2, h3, missingBullets, h4].join('\n');
}

export function formatKeylessActivationMessage(params: {
  language: Language;
  unitName: string;
  keylessIosUrl: string;
  keylessAndroidUrl: string;
  iosAppStoreId: string;
  guestEmail: string | null;
}): string {
  const {
    language,
    unitName,
    keylessIosUrl,
    keylessAndroidUrl,
    iosAppStoreId,
    guestEmail,
  } = params;
  const emailLabel = guestEmail ?? 'your registered booking email';

  if (language === 'ar') {
    return [
      `تم تفعيل دخولك الذكي عبر تطبيق Keyless (ALMUHARK) للشقة ${unitName}!`,
      `1. حمّل التطبيق: iOS (${keylessIosUrl}) أو Android (${keylessAndroidUrl})`,
      `2. سجّل الدخول باستخدام بريدك المطابق تماماً: ${emailLabel}`,
      '3. فعّل البلوتوث واقترب من الباب ثم اضغط Unlock.',
      'إذا واجهت أي مشكلة في البلوتوث، أخبرني هنا وسأساعدك فوراً.',
    ].join('\n');
  }
  if (language === 'fr') {
    return [
      `Votre accès Keyless (ALMUHARK) pour ${unitName} est maintenant activé !`,
      `1. Téléchargez l'app : iOS (${keylessIosUrl}) ou Android (${keylessAndroidUrl})`,
      `2. Connectez-vous avec votre e-mail exact : ${emailLabel}`,
      '3. Activez le Bluetooth devant la porte puis appuyez sur Unlock.',
    ].join('\n');
  }
  if (language === 'hi') {
    return [
      `${unitName} के लिए आपका Keyless (ALMUHARK) एक्सेस अब सक्रिय हो गया है!`,
      `1. ऐप डाउनलोड करें: iOS (${keylessIosUrl}) या Android (${keylessAndroidUrl})`,
      `2. अपने सटीक पंजीकृत ईमेल (${emailLabel}) से साइन इन करें`,
      '3. दरवाज़े के पास Bluetooth चालू करें और Unlock टैप करें।',
    ].join('\n');
  }

  const headlines: Record<Language, string> = {
    en: `Great news! Your ALMUHARK Keyless App access for ${unitName} is now active.`,
    ar: '',
    hi: '',
    fr: '',
    ru: `Отличные новости! Ваш доступ ALMUHARK Keyless для ${unitName} активирован.`,
    zh: `好消息！您入住 ${unitName} 的 ALMUHARK Keyless 智能门锁权限已激活。`,
    de: `Gute Nachrichten! Ihr ALMUHARK Keyless-Zugang für ${unitName} ist jetzt aktiv.`,
    ur: `خوشخبری! ${unitName} کے لیے آپ کی ALMUHARK Keyless ایپ رسائی اب فعال ہو گئی ہے۔`,
    es: `¡Buenas noticias! Tu acceso ALMUHARK Keyless para ${unitName} ya está activo.`,
    it: `Ottime notizie! Il tuo accesso ALMUHARK Keyless per ${unitName} è ora attivo.`,
    pt: `Ótima notícia! Seu acesso ALMUHARK Keyless para ${unitName} já está ativo.`,
    tr: `Harika haber! ${unitName} için ALMUHARK Keyless erişiminiz şimdi aktif.`,
    fa: `خبر خوب! دسترسی هوشمند ALMUHARK Keyless شما برای ${unitName} اکنون فعال است.`,
    tl: `Magandang balita! Aktibo na ang iyong ALMUHARK Keyless App access para sa ${unitName}.`,
    bn: `সুখবর! ${unitName}-এর জন্য আপনার ALMUHARK Keyless অ্যাপ অ্যাক্সেস এখন সক্রিয়।`,
    nl: `Goed nieuws! Uw ALMUHARK Keyless-toegang voor ${unitName} is nu actief.`,
    ko: `좋은 소식입니다! ${unitName}의 ALMUHARK Keyless 앱 출입이 활성화되었습니다.`,
    ja: `お知らせ：${unitName}のALMUHARK Keylessアプリ解錠が有効になりました。`,
    pl: `Świetna wiadomość! Twój dostęp ALMUHARK Keyless dla ${unitName} jest już aktywny.`,
    uk: `Чудова новина! Ваш доступ ALMUHARK Keyless для ${unitName} уже активовано.`,
  };

  return [
    headlines[language],
    `1. Download Keyless: iOS App Store (ID ${iosAppStoreId}: ${keylessIosUrl}) · Android (${keylessAndroidUrl})`,
    `2. Sign up / log in with your exact booking email: ${emailLabel}`,
    '3. Enable Bluetooth outside the apartment door and tap Unlock.',
  ].join('\n');
}
