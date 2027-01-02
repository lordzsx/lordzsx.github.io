// releaseHistory.js — the verified changelog (see releaseNotes.js for the rules).
// Kept separate so it isn't part of the startup bundle.
//
// From v2.11.3 on, every entry's summary/features/improvements/fixes must be
// bilingual: { ar: [...], en: [...] } (or { ar: '...', en: '...' } for
// summary). Older entries that predate this are left as plain Arabic
// strings/arrays for history — they are never shown in the UI (only
// RELEASE_HISTORY[0], the latest entry, is ever rendered) so they don't need
// retroactive translation. Use localizeEntry(entry, lang) to read an entry —
// never read summary/features/improvements/fixes directly — so both shapes
// keep working.
export const RELEASE_HISTORY = [
  {
    version: '3.37.0',
    date: '2027-01-02',
    summary: { ar: 'ملء شاشة بلا إشعار المتصفح وإغلاق الإشعارات بالسحب', en: 'Full screen without the browser notice; swipe notices away' },
    features: { ar: ['اسحب أي إشعار يمينا أو يسارا لإغلاقه'], en: ['Swipe any notice left or right to close it'] },
    improvements: { ar: [], en: [] },
    fixes: { ar: ['ملء الشاشة في التطبيق لا يظهر إشعار المتصفح'], en: ['Full screen in the app no longer shows the browser notice'] },
  },
  {
    version: '3.36.0',
    date: '2027-01-02',
    summary: { ar: 'مشغل أذكى ورسائل مميزة بنجمة', en: 'A smarter player and starred messages' },
    features: { ar: ['مباعدة إصبعين تملأ الشاشة', 'إعادة 5 ثوان بعد توقف طويل', 'تمييز الرسائل بنجمة'], en: ['Spread two fingers to fill the screen', 'Replays 5 seconds after a long pause', 'Star messages'] },
    improvements: { ar: ['الشاشة تبقى مضاءة أثناء المشاهدة'], en: ['The screen stays on while watching'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.35.0',
    date: '2027-01-02',
    summary: { ar: 'إصلاح تبديل الحسابات وتسجيل الدخول', en: 'Fixed account switching and sign-in' },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: { ar: ['الرجوع إلى حساب لا يخرجك منه', 'تسجيل الخروج لا يخرج أجهزتك الأخرى', 'Google يسألك أي حساب تريد'], en: ['Switching back to an account no longer signs you out', 'Signing out keeps your other devices signed in', 'Google asks which account to use'] },
  },
  {
    version: '3.34.0',
    date: '2027-01-02',
    summary: { ar: 'سحب المحادثات ولوحة إيموجي وGIF وملصقات أكمل', en: 'Swipe chats; a fuller emoji, GIF and sticker drawer' },
    features: { ar: ['اسحب المحادثة يمينا للتثبيت ويسارا للأرشفة', 'زر حذف في لوحة الإيموجي', 'إضافة GIF من رابط'], en: ['Swipe a chat right to pin, left to archive', 'Backspace in the emoji drawer', 'Add a GIF from a link'] },
    improvements: { ar: ['صور GIF بثلاثة أعمدة والملصقات بخمسة'], en: ['GIFs in three columns, stickers in five'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.33.0',
    date: '2027-01-02',
    summary: { ar: 'مساحة أقل ومظاهر أكثر للمحادثة', en: 'Less storage, more chat looks' },
    features: { ar: ['ثلاث خلفيات وثلاثة ألوان رسائل جديدة'], en: ['Three new wallpapers and three message colours'] },
    improvements: { ar: ['الصور والصوت وصور GIF والملصقات أصغر حجما', 'الملفات فوق 8 ميغابايت ترسل مباشرة'], en: ['Smaller photos, voice, GIFs and stickers', 'Files over 8 MB travel directly'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.32.0',
    date: '2027-01-02',
    summary: { ar: 'حفظ أأمن للملصقات وصور GIF ورجوع بالتدريج', en: 'Safer sticker and GIF saving, step-by-step back' },
    features: { ar: ['نسخة احتياطية واستعادة للملصقات وصور GIF'], en: ['Back up and restore stickers and GIFs'] },
    improvements: { ar: ['مقبض لإغلاق اللوحة'], en: ['A handle to close the drawer'] },
    fixes: { ar: ['Esc وزر الرجوع يغلقان اللوحة قبل مغادرة المحادثة'], en: ['Esc and Back close the drawer before leaving the chat'] },
  },
  {
    version: '3.31.0',
    date: '2027-01-02',
    summary: { ar: 'السحب للأعلى يخرج من ملء الشاشة وترجمة لا تتداخل', en: 'Swipe up to leave full screen, subtitles no longer pile up' },
    features: { ar: ['اسحب من الأسفل للأعلى للخروج من ملء الشاشة'], en: ['Swipe up from the bottom to leave full screen'] },
    improvements: { ar: ['عند تداخل الكلام: الأول في الأسفل والباقي في الأعلى'], en: ['Overlapping speech: the first stays at the bottom, the rest go to the top'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.30.0',
    date: '2027-01-02',
    summary: { ar: 'فصول بالعربية والإنجليزية وخروج أسهل من ملء الشاشة', en: 'Arabic and English chapters, easier exit from full screen' },
    features: { ar: [], en: [] },
    improvements: { ar: ['أزيلت الترجمة الفرنسية', 'قوائم فصول بطلبات أقل'], en: ['French subtitles removed', 'Fewer requests for chapter lists'] },
    fixes: { ar: ['السحب للأعلى فوق شريط الحلقة لم يعد يقدمها', 'خيار الترجمة اليابانية يولدها عند غيابها'], en: ['Swiping up over the seek bar no longer seeks', 'Japanese subtitles are generated when missing'] },
  },
  {
    version: '3.29.0',
    date: '2027-01-02',
    summary: { ar: 'علامة قراءة أوضح وأرشفة المحادثات', en: 'A clearer read mark and chat archive' },
    features: { ar: ['أرشفة المحادثة بالضغط المطول'], en: ['Archive a chat with a long press'] },
    improvements: { ar: ['زر تعليم الفصل مقروءا أكبر وأوضح'], en: ['A larger, clearer read mark on chapters'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.28.0',
    date: '2027-01-02',
    summary: { ar: 'إضافة أي صورة متحركة إلى محفوظاتك', en: 'Add any moving picture to your own' },
    features: { ar: [], en: [] },
    improvements: { ar: ['اسم الموقع My Zord أوضح لمحركات البحث'], en: ['The site name My Zord is clearer to search engines'] },
    fixes: { ar: ['خيار الإضافة إلى صور GIF يظهر للصور في المحادثة'], en: ['Add to my GIFs now shows for chat pictures'] },
  },
  {
    version: '3.27.0',
    date: '2027-01-02',
    summary: { ar: 'إضافة GIF من المحادثة إلى محفوظاتك', en: 'Add a GIF from a chat to your own' },
    features: { ar: ['خيار «إضافة إلى صور GIF خاصتي» في العارض وعند الضغط المطول'], en: ['Add to my GIFs, in the viewer and on a long press'] },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.26.0',
    date: '2027-01-02',
    summary: { ar: 'الصور تملأ العارض', en: 'Pictures fill the viewer' },
    features: { ar: [], en: [] },
    improvements: { ar: ['الصور وصور GIF الصغيرة تكبر لتملأ عرض الشاشة'], en: ['Small photos and GIFs now fill the screen width'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.25.0',
    date: '2027-01-02',
    summary: { ar: 'مجموعات لصور GIF وإضافتها من جهازك', en: 'GIF packs and your own GIFs' },
    features: { ar: ['مجموعات GIF تسميها وترتبها', 'إضافة GIF من جهازك'], en: ['Named GIF packs', 'Add GIFs from your device'] },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.24.0',
    date: '2027-01-02',
    summary: { ar: 'إصلاح ظهور المحادثة بلا تصميم', en: 'Fixed the chat opening without its design' },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: { ar: ['تنسيق المحادثة يُحمّل مع التطبيق نفسه'], en: ['The chat styles now load with the app itself'] },
  },
  {
    version: '3.23.0',
    date: '2027-01-02',
    summary: { ar: 'خيارات عارض الصور وحركة جديدة للوحة', en: 'Viewer options and a livelier drawer' },
    features: { ar: ['مشاركة وإنشاء ملصق وعرض في المحادثة من عارض الصور', 'رد وتفاعل من العارض'], en: ['Share, make a sticker and show in chat from the viewer', 'Reply and react from the viewer'] },
    improvements: { ar: ['حركة ناعمة للوحة GIF والملصقات'], en: ['Smooth motion in the GIF and sticker drawer'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.22.0',
    date: '2027-01-02',
    summary: { ar: 'مجموعات ملصقات وقائمة رسالة ثابتة', en: 'Sticker packs and a message menu that stays' },
    features: { ar: ['أنشئ مجموعات ملصقات وسمها ورتبها'], en: ['Make, name and fill sticker packs'] },
    improvements: { ar: ['حذف الملصق من الأخيرة لا يحذفه من مجموعتك'], en: ['Removing from Recent keeps the sticker'] },
    fixes: { ar: ['قائمة الرسالة تبقى حتى تلمس الفراغ'], en: ['The message menu stays until you tap outside it'] },
  },
  {
    version: '3.21.0',
    date: '2027-01-02',
    summary: { ar: 'ضغط مطول أسهل وخيارات للملصقات وصور GIF', en: 'Easier long press, options for stickers and GIFs' },
    features: { ar: ['تسمية وحذف وتفضيل الملصقات', 'تسمية وحفظ صور GIF'], en: ['Name, delete and favourite stickers', 'Name and save GIFs'] },
    improvements: { ar: ['مؤشر أثناء إرسال GIF'], en: ['A sign while a GIF is sending'] },
    fixes: { ar: ['قائمة الرسالة لم تعد تختفي عند إطالة الضغط', 'لا يرسل GIF مرتين'], en: ['The message menu no longer vanishes on a long hold', 'A GIF is not sent twice'] },
  },
  {
    version: '3.20.0',
    date: '2027-01-02',
    summary: { ar: 'رسائل منفصلة وخيارات بالضغط المطول', en: 'Separate messages and long-press options' },
    features: { ar: ['اضغط مطولا على الرسالة أو الفراغ بجانبها لعرض الخيارات'], en: ['Hold a message or the space beside it for options'] },
    improvements: { ar: ['مسافة أوضح بين الرسائل'], en: ['Clearer space between messages'] },
    fixes: { ar: ['صور GIF والملصقات لم تعد تتجمع في شبكة'], en: ['GIFs and stickers no longer merge into a grid'] },
  },
  {
    version: '3.19.0',
    date: '2027-01-02',
    summary: { ar: 'رنات ونغمات أصلية تختارها', en: 'Original ringtones and tones to pick' },
    features: { ar: ['أربع رنات للمكالمات وخمس نغمات للرسائل', 'صوت خفيف داخل المحادثة المفتوحة'], en: ['Four call ringtones and five message tones', 'A soft pop inside the open chat'] },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.18.0',
    date: '2027-01-02',
    summary: { ar: 'تمرير لا نهائي لصور GIF واسم المرسل على الرسائل', en: 'Endless GIFs and the sender on messages' },
    features: { ar: ['تبويبا الأخيرة والمحفوظة لصور GIF', 'صورة المرسل واسمه على رسائله'], en: ['Recent and saved GIFs', 'Sender picture and name on messages'] },
    improvements: { ar: ['لوحة GIF والملصقات أكبر'], en: ['A taller GIF and sticker drawer'] },
    fixes: { ar: ['لوحة الإيموجي تبقى مفتوحة بعد الاختيار'], en: ['The emoji drawer stays open after a pick'] },
  },
  {
    version: '3.17.0',
    date: '2027-01-01',
    summary: { ar: 'لوحة إيموجي وGIF وملصقات', en: 'Emoji, GIF and sticker drawer' },
    features: { ar: ['إنشاء ملصقات من صورك وإرسالها', 'المفضلة والأخيرة للملصقات'], en: ['Make stickers from your pictures and send them', 'Recent and favourite stickers'] },
    improvements: { ar: ['شريط كتابة جديد مع المرفقات والكاميرا'], en: ['New message bar with attach and camera'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.16.0',
    date: '2027-01-01',
    summary: { ar: 'صور GIF في المحادثات ورنة جديدة', en: 'GIFs in chats and a new ring' },
    features: { ar: ['البحث عن صور GIF وإرسالها', 'سحب زري الرد والرفض نحو المنتصف'], en: ['Search and send GIFs', 'Drag the answer and decline buttons to the middle'] },
    improvements: { ar: ['صور الحساب من دليل شخصيات التطبيق', 'رنة أصلية جديدة في المتصفح'], en: ['Profile pictures from the app character directory', 'A new original ring in the browser'] },
    fixes: { ar: ['أزيل زر المحادثات المكرر من القائمة'], en: ['Removed the duplicate chat entry in the menu'] },
  },
  {
    version: '3.15.0',
    date: '2027-01-01',
    summary: { ar: 'صورة حسابك من شخصيات الأنمي، وسحب للرد على المكالمة', en: 'Character profile pictures, and swipe to answer' },
    features: { ar: ['اختيار صورة الحساب من الشخصيات مع البحث أو من الجهاز', 'سحب إشعار المكالمة يمينا للرد ويسارا للرفض'], en: ['Pick a character or a device photo as your picture', 'Swipe the call banner right to answer, left to decline'] },
    improvements: { ar: ['صورة المتصل أكبر وأوضح'], en: ['The caller picture is larger and clearer'] },
    fixes: { ar: ['المحادثات تعيد المحاولة عند رجوع الاتصال'], en: ['Chats retry when the connection returns'] },
  },
  {
    version: '3.14.0',
    date: '2027-01-01',
    summary: { ar: 'فلاتر للمكالمات وصورة وصوت أفضل وإشعارات جديدة', en: 'Call filters, better picture and sound, new notifications' },
    features: { ar: ['فلاتر للصورة أثناء مكالمة الفيديو', 'تصفية المحادثات بالمتصلين والمثبتة', 'تصفية الإشعارات حسب النوع وحذفها بالسحب'], en: ['Picture filters in video calls', 'Online and Pinned chat filters', 'Filter notifications by kind and swipe them away'] },
    improvements: { ar: ['كاميرا حتى 1080p وصوت أوضح', 'خط أكبر في الإشعارات'], en: ['Camera up to 1080p and clearer voice', 'Larger text in notifications'] },
    fixes: { ar: ['زر حذف الإشعار صار ظاهرا على الهاتف'], en: ['The delete button on a notification now shows on phones'] },
  },
  {
    version: '3.13.1',
    date: '2026-12-31',
    summary: { ar: 'المكالمة الواردة إشعار أعلى الشاشة', en: 'Incoming calls show at the top of the screen' },
    features: { ar: ['في شاشة المكالمة الواردة يمكن سحب زر الرد أو الرفض للأعلى'], en: ['On the incoming call screen, Answer and Decline can be swiped up'] },
    improvements: {
      ar: ['المكالمة الواردة تظهر إشعارا أعلى أي صفحة فيه الرد والرفض، والضغط عليه يفتح الشاشة كاملة', 'تطبيق Android 1.7.2: إشعار أعلى الشاشة والهاتف مفتوح، وشاشة كاملة وهو مقفل'],
      en: ['An incoming call shows at the top of any page with Answer and Decline, and pressing it opens the whole screen', 'Android app 1.7.2: a banner while the phone is in use, the whole screen while it is locked'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.13.0',
    date: '2026-12-31',
    summary: { ar: 'تصميم جديد كامل للكمبيوتر واللابتوب', en: 'A new design for computers and laptops' },
    features: {
      ar: ['قائمة ثابتة على يمين الشاشة فيها كل الصفحات وآخر ما توقفت عنده، ويمكن تصغيرها', 'في صفحة العمل تظهر قائمة الحلقات بجانب المشغل، والمعلومات بجانب الملخص', 'حلقات اليوم بجانب «تابع المشاهدة» في الرئيسية على الشاشات العريضة', 'التنقل بين الأعمال بأسهم لوحة المفاتيح'],
      en: ['A fixed menu on the right with every page and what you left unfinished, and it can be made smaller', 'On a work page the episode list sits beside the player, and the facts beside the story', 'Today\'s episodes sit beside "Continue watching" on Home on wide screens', 'Move between works with the arrow keys'],
    },
    improvements: {
      ar: ['الصفحات تملأ عرض الشاشة، وعدد البطاقات يتغير مع مقاسها', 'البحث والفلترة والأقسام في سطر واحد بدل عدة أسطر', 'أسهم أكبر لتحريك صفوف الأعمال، وشريط تمرير أوضح'],
      en: ['Pages fill the width of the screen, and the number of cards follows its size', 'Search, filter and sections share one line instead of several', 'Larger arrows for rows of works, and a clearer scroll bar'],
    },
    fixes: { ar: ['عجلة الفأرة كانت تحرك صف الأعمال بدل الصفحة عند المرور فوقه'], en: ['The mouse wheel moved a row of works instead of the page when it was over one'] },
  },
  {
    version: '3.12.1',
    date: '2026-12-31',
    summary: { ar: 'أعمال «قريباً» تنتقل إلى «لاحقاً» فور صدورها', en: 'Coming soon works move to your plan list once they are out' },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['العمل في «قريباً» ينتقل وحده إلى «مشاهدة لاحقاً» أو «قراءة لاحقاً» مع أول حلقة أو يوم صدور الفيلم أو أول فصل، حتى لو تأخر المصدر في تحديث حالته'],
      en: ['A coming soon work moves by itself to plan to watch or read with its first episode, the film’s release day or the first chapter, even when the source is late to update its state'],
    },
    fixes: { ar: ['في المكتبات الكبيرة بقيت أعمال في «قريباً» بعد صدورها، لأن التحديث كان يصل إلى أول 150 عملاً فقط'], en: ['In large libraries some works stayed in coming soon after they were out, because the refresh only reached the first 150 works'] },
  },
  {
    version: '3.12.0',
    date: '2026-12-31',
    summary: { ar: 'تطبيق أندرويد 1.6.0: المكالمات تصل إليه مباشرة', en: 'Android app 1.6.0: calls reach it directly' },
    features: {
      ar: ['التطبيق يستقبل الرسائل والمكالمات بنفسه دون المرور بالمتصفح', 'زر في صفحة إعداد المكالمات يجرب مكالمة واردة على هاتفك، والرد عليها يفتح شاشة المكالمة', 'المكالمة ترن بنغمة هاتفك'],
      en: ['The app receives messages and calls by itself, without the browser in between', 'A button on the call setup page tries an incoming call on your phone, and answering it opens the call screen', 'Calls ring with your phone\'s ringtone'],
    },
    improvements: { ar: ['إشعار الرسالة يظهر كمحادثة، وصورة المرسل في أوله'], en: ['A message notification looks like a conversation, with the sender\'s picture first'] },
    fixes: { ar: ['إشعار الرسالة كان يظهر في التطبيق كسطر عادي وعليه عنوان الموقع', 'التطبيق لم يكن يحدّث نفسه على أندرويد 14 وما بعده'], en: ['In the app, a message notification showed as a plain line with the site\'s address', 'The app did not update itself on Android 14 and later'] },
  },
  {
    version: '3.11.1',
    date: '2026-12-31',
    summary: { ar: 'وصف أبسط، وصفحة جديدة عن التطبيق', en: 'A simpler description and a new About page' },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['وصف My Zord صار قصيرا وموحدا في كل مكان', 'صفحة «عن التطبيق» بترتيب جديد، وتعرض آخر التحديثات تلقائيا مع كل إصدار'],
      en: ['My Zord has one short description everywhere', 'The About page has a new layout and shows the latest updates by itself with each release'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.11.0',
    date: '2026-12-31',
    summary: { ar: 'مكالمة تجريبية، وشريط للمكالمة أعلى الشاشة', en: 'A test call, and a call bar at the top of the screen' },
    features: {
      ar: ['مكالمة تجريبية من إعدادات المحادثات، ترن بشاشتها وإشعارها دون شخص آخر'],
      en: ['A test call in the chat settings rings with its screen and notification, without another person'],
    },
    improvements: { ar: ['المكالمة المصغرة شريط أعلى الشاشة بصورة المتصل والوقت وزر الإنهاء، ويمكن سحبه إلى الأسفل'], en: ['A minimised call is a bar at the top with their picture, the time and an end button, and can be pulled down'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.10.3',
    date: '2026-12-31',
    summary: { ar: 'المكالمات والرسائل تصل فورا', en: 'Calls and messages arrive at once' },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: { ar: ['إشعار المكالمة أو الرسالة كان يتأخر أحيانا أكثر من دقيقة، فتنتهي المكالمة قبل أن يصل'], en: ['A call or message notification could be more than a minute late, so a call ended before it arrived'] },
  },
  {
    version: '3.10.2',
    date: '2026-12-31',
    summary: { ar: 'تطبيق أندرويد 1.5.0: الرد من الإشعار', en: 'Android app 1.5.0: reply from the notification' },
    features: {
      ar: ['في التطبيق: اكتب ردك من الإشعار نفسه أو علم الرسالة كمقروءة، وعاود الاتصال من إشعار المكالمة الفائتة', 'إشعار ثابت أثناء المكالمة فيه مدتها وزر لإنهائها'],
      en: ['In the app: type your reply in the notification or mark the message as read, and call back from a missed call notification', 'A notification stays during a call, with its length and a button to end it'],
    },
    improvements: { ar: ['شاشة المكالمة الواردة في التطبيق بخلفية من صورة المتصل ولون حسابك، وفيها زر للرفض برسالة'], en: ['The app\'s incoming call screen takes its background from the caller\'s picture and your account\'s color, and has a button to decline with a message'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.10.1',
    date: '2026-12-31',
    summary: { ar: 'كل أغلفة العمل، والأحدث هو الأساسي', en: 'Every cover of a work, the newest one first' },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['الصور المصغرة تتبع الغلاف الأساسي أيضا: نتائج البحث، القائمة السريعة، التقييمات، سجل النشاط، ملخص الأسبوع، الأعمال المشتركة في المحادثات'],
      en: ['Small pictures follow the main cover too: search results, quick actions, ratings, activity, the weekly digest and works shared in chats'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.10.0',
    date: '2026-12-31',
    summary: { ar: 'كل أغلفة العمل، والأحدث هو الأساسي', en: 'Every cover of a work, the newest one first' },
    features: {
      ar: ['زر «الأغلفة» في صفحة العمل يعرض كل أغلفته السابقة، ومنها غلاف كل مجلد من المانجا مع رقمه', 'أحدث غلاف صدر يصبح غلاف العمل في كل البطاقات والصفحات'],
      en: ['The Covers button on a work page shows every cover it has had, with one for each manga volume and its number', 'The newest cover becomes the work’s cover on every card and page'],
    },
    improvements: { ar: ['الأغلفة الجديدة تُجمع تلقائيا كل 10 دقائق، حتى والتطبيق مغلق'], en: ['New covers are collected every 10 minutes, even while the app is closed'] },
    fixes: { ar: ['قائمة الأغلفة كانت تعرض غلافا واحدا فقط لأن مصدرها القديم توقف'], en: ['The cover list showed a single cover because its old source had shut down'] },
  },
  {
    version: '3.9.0',
    date: '2026-12-31',
    summary: { ar: 'شاشة مكالمات جديدة، والرد من الإشعار', en: 'New call screen, and replies from the notification' },
    features: {
      ar: ['اكتب ردك على الرسالة من الإشعار نفسه، أو علمها كمقروءة، دون فتح المحادثة', 'إشعار المكالمة الفائتة فيه زر لمعاودة الاتصال', 'ارفض المكالمة برسالة جاهزة، وإذا لم يُجب الطرف الآخر فاتصل مجددا من الشاشة نفسها', 'التبديل بين مكبر الصوت وسماعة الأذن أثناء المكالمة، في الأجهزة التي تتيحه'],
      en: ['Type your reply to a message in the notification itself, or mark it as read, without opening the chat', 'A missed call notification has a button to call back', 'Decline a call with a ready message, and if nobody answers, call again from the same screen', 'Switch between the speaker and the earpiece during a call, on devices that allow it'],
    },
    improvements: { ar: ['شاشة المكالمة: الخلفية من صورة الطرف الآخر، والأزرار بلون حسابك في شريط واحد أسفل الشاشة'], en: ['The call screen: its background comes from the other person\'s picture, and the buttons sit in one bar at the bottom in your account\'s color'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.8.2',
    date: '2026-12-31',
    summary: { ar: 'المكالمات تفتح على الشاشة كاملة', en: 'Calls open on the whole screen' },
    features: {
      ar: ['تطبيق أندرويد 1.3.0: المكالمة تفتح على الشاشة كاملة فوق أي تطبيق. نزّله من «تنزيل التطبيق»، ثم اضغط «ضبط» في صفحة المحادثات'],
      en: ['Android app 1.3.0: a call opens on the whole screen over any app. Get it from Download the app, then tap Set up on the chats page'],
    },
    improvements: { ar: ['المكالمة الواردة داخل الموقع تملأ الشاشة أيضا، إلا فوق الحلقة أو الفصل فتبقى شريطا في الأعلى'], en: ['A call that comes in while the site is open fills the screen too, except over an episode or chapter, where it stays a banner'] },
    fixes: { ar: ['الرد على مكالمة من إشعارها كان ينهيها ويفتح المحادثات، والآن تبدأ المكالمة'], en: ['Answering a call from its notification ended it and opened the chats; now the call starts'] },
  },
  {
    version: '3.8.1',
    date: '2026-12-31',
    summary: { ar: 'المحادثة تفتح بجانب الحلقة', en: 'Chat opens beside the episode' },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: {
      ar: ['نقاش الحلقة يقسم الشاشة في المشغل: الحلقة كاملة والنقاش بجانبها أو تحتها', 'محادثة المشاهدة معا تقسم الشاشة أيضا حين لا تعمل الحلقة داخل التطبيق'],
      en: ['An episode’s discussion splits the screen in the player: the whole picture, with the talk beside or below it', 'The watch-together chat also splits the screen when an episode cannot play inside the app'],
    },
  },
  {
    version: '3.8.0',
    date: '2026-12-31',
    summary: { ar: 'إشعارات المحادثات من التطبيق نفسه', en: 'Chat notifications from the app itself' },
    features: {
      ar: ['تطبيق أندرويد 1.2.0: المكالمة ترن بشاشة كاملة فيها رد ورفض، حتى والهاتف مقفل. نزّله من «تنزيل التطبيق» في القائمة', 'رسائل كل محادثة تجتمع في إشعار واحد ينزل من أعلى الشاشة باسم المرسل وصورته', 'للرسائل والمكالمات والمحادثات المكتومة مفتاح خاص لكل منها في إعدادات إشعارات الهاتف'],
      en: ['Android app 1.2.0: a call rings with a full screen to answer or decline, also when the phone is locked. Get it from Download the app in the menu', 'Each chat gathers its messages in one notification that drops from the top with the sender’s name and picture', 'Messages, calls and muted chats each have their own switch in the phone’s notification settings'],
    },
    improvements: {
      ar: ['إشعار الرسالة يعرض نصها ويصل فورا، والنص المخفي يبقى مخفيا', 'الكلام أثناء المشاهدة معا مؤقت: يختفي حين تنتهي المشاهدة ولا يدخل محادثتكم'],
      en: ['A message’s notification shows its text and arrives at once; hidden text stays hidden', 'What you say while watching together is temporary: it goes when you stop, and never enters your chat'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.7.1',
    date: '2026-12-31',
    summary: { ar: 'تقسيم الشاشة في المشغل', en: 'Split screen in the player' },
    features: {
      ar: ['عند فتح الحلقات أو الشات أو الإعدادات تبقى صورة الحلقة كاملة، وتأخذ الصفحة المفتوحة بقية الشاشة: بجانبها بالعرض وتحتها بالطول'],
      en: ['Open the episodes, the chat or the settings and the whole picture stays in view, with the open page beside it, or below it on an upright phone'],
    },
    improvements: {
      ar: ['أزرار المشغل تعمل والصفحة مفتوحة، ولوحة المفاتيح لا تغطي الحلقة أثناء الكتابة'],
      en: ['The player’s buttons work while a page is open, and the keyboard does not cover the episode while you type'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.7.0',
    date: '2026-12-31',
    summary: { ar: 'مكالمات أثبت ومشاهدة معا أفضل', en: 'Steadier calls and better watching together' },
    features: {
      ar: ['المكالمات تعمل على أي شبكة: إذا منعت الشبكة الاتصال المباشر انتقل الصوت والكاميرا وحدهما إلى خط المحادثة', 'في المشاهدة معا ترى من أوقف أو شغّل أو قدّم الحلقة', 'عد تنازلي لتبدؤوا معا حين تكون الحلقة في مشغل موقع آخر', 'قدّم صورتك أو أخّرها نصف ثانية حتى تطابق صديقك'],
      en: ['Calls work on any network: when it blocks a direct call, the voice and camera move to the chat’s own line by themselves', 'While watching together you see who paused, played or skipped', 'A countdown to start together when the episode is in another site’s player', 'Move your picture half a second forward or back until it matches your friend'],
    },
    improvements: {
      ar: ['المكالمة تعيد محاولة الوصل وحدها حين تضعف الشبكة', 'تعرف هل يرن الجهاز عند صديقك أم لم يصله الاتصال', 'رسائل المحادثات تظهر في إشعارات جهازك حتى والتطبيق مفتوح', 'زر «ابدأ دون انتظار» إذا تأخر أحد'],
      en: ['A call keeps trying to connect by itself on a weak network', 'You can tell whether it is ringing for your friend or never reached them', 'Chat messages show in your device’s notifications even while the app is open', 'A Start without waiting button when someone is late'],
    },
    fixes: {
      ar: ['مكالمات كانت تُجاب بلا صوت ولا صورة ثم تنقطع', 'الصوت يعود وحده إذا أخذ تطبيق آخر الميكروفون'],
      en: ['Calls that were answered with no sound or picture and then dropped', 'Sound comes back by itself after another app takes the microphone'],
    },
  },
  {
    version: '3.6.1',
    date: '2026-12-31',
    summary: { ar: 'تحديد الأعمال من زاوية الغلاف', en: 'Select works from the corner of the cover' },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['اضغط الزاوية العلوية اليمنى من غلاف أي بطاقة لتحديد العمل مباشرة، ثم المس بقية البطاقات لتضيفها', 'صار التحديد يعمل أيضا في المفضلة والسجل وتابع من حيث توقفت ورفوف حسابك وجدول البث'],
      en: ['Press the top right corner of a card\'s cover to select the work at once, then tap other cards to add them', 'Selecting now also works in Favorites, History, Continue, your profile shelves and the schedule'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.6.0',
    date: '2026-12-31',
    summary: { ar: 'شاشات تحميل جديدة وصفحات أسرع', en: 'New loading screens and faster pages' },
    features: {
      ar: ['شاشات تحميل جديدة بشعار My Zord، وتأخذ لون حسابك', 'فتح التطبيق بعد إغلاقه يبدأ من الرئيسية ويحدّث حسابك ومكتبتك وكل القوائم', 'لكل نوع من الصفحات حركة فتح خاصة: العمل والمشغل والقارئ والأخبار والبحث والإعدادات والمحادثات'],
      en: ['New loading screens with the My Zord logo, in the colour of your account', 'Opening the app after closing it starts on Home and updates your account, library and lists', 'Each kind of page opens in its own way: works, the player, the reader, news, search, settings and chats'],
    },
    improvements: {
      ar: ['الصفحات تفتح أسرع وبتعليق أقل، وأوضحها المكتبة والاستكشاف والإعدادات والرئيسية'],
      en: ['Pages open faster and freeze less, most of all Library, Discover, Settings and Home'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.5.0',
    date: '2026-12-31',
    summary: { ar: 'تقييمك الخاص واقتراحات من ذوقك', en: 'Your own ratings, and suggestions from your taste' },
    features: {
      ar: ['قيّم أي عمل من 10 واكتب ملاحظة عنه، من صفحته أو بالضغط المطوّل على بطاقته', 'صفحة «تقييماتي» تجمع ما قيّمته من الأعلى إلى الأقل، وتجدها في حسابك', '«مُقترح لك» صار من تقييماتك ومفضلتك ومكتبتك، وتحت كل عمل سبب اقتراحه'],
      en: ['Rate any work out of 10 and write a note about it, from its page or by holding its card', 'The My ratings page gathers what you rated, best first; find it in your profile', 'Recommended for you now comes from your ratings, favorites and library, with the reason under each work'],
    },
    improvements: {
      ar: ['رتّب مكتبتك حسب تقييمك', 'استيراد القوائم من MyAnimeList وAniList يجلب تقييماتك معها'],
      en: ['Sort your library by your own rating', 'Importing a MyAnimeList or AniList list brings your ratings with it'],
    },
    fixes: {
      ar: ['متوسط التقييم في حسابك كان يُحسب من تقييم الجمهور، وصار من تقييماتك أنت'],
      en: ['The average rating in your profile came from public scores; it now comes from your own ratings'],
    },
  },
  {
    version: '3.4.0',
    date: '2026-12-31',
    summary: { ar: 'نقاش بلا حرق لكل حلقة وفصل', en: 'Spoiler-free discussions' },
    features: {
      ar: ['نقاش لكل حلقة وفصل، يبقى مقفلا حتى تشاهدها أو تقرأه، وتجده فوق القائمة وفي نهاية الحلقة أو الفصل', 'إعجاب وردود ونص مخفي، وتنبيه إذا ذكر تعليقك حلقة لاحقة'],
      en: ['A discussion for every episode and chapter, locked until you have watched or read it. Find it above the list and at the end of an episode or chapter', 'Likes, replies and hidden text, and a notice when your comment names a later episode'],
    },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.3.3',
    date: '2026-12-31',
    summary: { ar: 'الفيلم القادم يفتح يوم صدوره', en: 'Upcoming films open on release day' },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: {
      ar: ['زر «شاهد الفيلم» كان يعمل في أفلام لم تصدر، وصار مكانه «لم يصدر بعد» حتى موعد الصدور ثم يفتح وحده'],
      en: ['The watch button worked for films that are not out; it now says "Not released yet" until the release, then opens by itself'],
    },
  },
  {
    version: '3.3.2',
    date: '2026-12-31',
    summary: { ar: 'تذكير قبل عرض الحلقة', en: 'Reminder before an episode airs' },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['التذكير قبل عرض الحلقة القادمة يصلك الآن حتى والتطبيق مغلق، بصورة الغلاف والوقت الباقي', 'التذكير يصل بلا صوت في ساعات الهدوء'],
      en: ['The reminder before the next episode now arrives even with the app closed, with the cover and the time left', 'Reminders make no sound during quiet hours'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.3.1',
    date: '2026-12-31',
    summary: { ar: 'البنفسجي لكل عمل قادم', en: 'Purple for every upcoming work' },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['كل علامة تقول إن العمل قريب أو لم يصدر بعد صارت بالبنفسجي: الشارات والعد التنازلي وشريط البطاقة وتبويب «قريباً» في المكتبة', 'صفحة الفيلم القادم تعرض شارة «قريباً»'],
      en: ['Every mark that says a work is coming soon or not released is now purple: badges, countdowns, the card band and the "Coming Soon" tab in the Library', 'The page of an upcoming film shows the "Coming soon" badge'],
    },
    fixes: {
      ar: ['العمل القادم المحفوظ في مكتبتك كان يظهر بعلامة حمراء «بالداخل» في بعض الصفحات، وصار يظهر «قريباً»'],
      en: ['An upcoming work saved in your library showed a red mark on some pages; it now says "Coming Soon"'],
    },
  },
  {
    version: '3.3.0',
    date: '2026-12-31',
    summary: { ar: 'المحادثات بتصميم جديد', en: 'Chats, redesigned' },
    features: {
      ar: ['بحث في كل المحادثات والرسائل، وينقلك إلى الرسالة نفسها', 'نص مخفي للحرق: لا يظهر إلا لمن يضغط عليه', 'عدة صور ترسل معا كألبوم مع تعليق، ومعاينة قبل الإرسال', 'إعادة إرسال رسالة إلى محادثة أخرى، وتحديد عدة رسائل', 'تثبيت المحادثات وكتمها', 'مظهر تختاره: خمس خلفيات، ولون الرسائل، وحجم النص', 'صفحة لكل محادثة فيها الصور والملفات والروابط', 'مشاركة أنمي أو مانجا داخل المحادثة'],
      en: ['Search all chats and messages, and jump to the message itself', 'Hidden text for spoilers: shown only to those who press it', 'Send several photos as one album with a caption, after a preview', 'Forward a message to another chat, and select several', 'Pin and mute chats', 'A look you choose: five backgrounds, message colour and text size', 'A page for each chat with its photos, files and links', 'Share an anime or manga inside a chat'],
    },
    improvements: {
      ar: ['اضغط مطولا على الرسالة لتظهر التفاعلات والخيارات حولها', 'الرسائل الصوتية تتابع وحدها، بسرعة 1 أو 1.5 أو 2', 'رسائل المحادثة تظهر داخل المشاهدة معا، ويمكن فتح المحادثة أثناء المكالمة', 'خط يبين أين تبدأ الرسائل الجديدة، ومسودة تبقى حين تخرج', 'ما لم يرسل لانقطاع الشبكة يرسل وحده حين تعود'],
      en: ['Hold a message and its reactions and options appear around it', 'Voice messages follow one another, at 1, 1.5 or 2 times the speed', 'The chat shows inside watching together, and opens during a call', 'A line shows where new messages start, and drafts stay when you leave', 'What could not be sent goes by itself once the network is back'],
    },
    fixes: {
      ar: ['الصور المختارة معا تصل بترتيبها'],
      en: ['Photos chosen together arrive in their order'],
    },
  },
  {
    version: '3.2.0',
    date: '2026-12-31',
    summary: { ar: 'عد تنازلي للأعمال القادمة', en: 'A countdown for upcoming works' },
    features: {
      ar: ['بطاقة كل عمل قادم أُعلن يوم صدوره تعرض الوقت المتبقي، وفي اليوم الأخير تعد بالثواني', 'صفحة العمل القادم فيها عد تنازلي بالأيام والساعات والدقائق والثواني، مع الموعد بتوقيت جهازك'],
      en: ['The card of every upcoming work with an announced day shows the time left, down to the second on the last day', 'The page of an upcoming work counts down the days, hours, minutes and seconds, with the date in your local time'],
    },
    improvements: {
      ar: ['قسم «قريباً» يبدأ بأقرب الأعمال صدوراً، بدل أعمال قديمة لم يُحدد لها موعد'],
      en: ['"Coming soon" now starts with the nearest works, not old ones that never got a date'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.1.1',
    date: '2026-12-31',
    summary: { ar: 'إشعارات الحلقات الجديدة', en: 'New episode alerts' },
    features: {
      ar: ['إشعار على هاتفك عند نزول حلقة جديدة من أنمي تشاهده حالياً، بصورة الغلاف، حتى والتطبيق مغلق', 'الضغط على الإشعار يفتح الحلقة مباشرة'],
      en: ['An alert on your phone when an anime you are watching gets a new episode, with its cover, even with the app closed', 'Tapping the alert opens the episode'],
    },
    improvements: { ar: [], en: [] },
    fixes: {
      ar: ['إيقاف تنبيهات الحلقات والفصول من الإعدادات يوقف إشعارات الفصول على الهاتف أيضاً'],
      en: ['Turning off episode and chapter alerts in Settings now also stops chapter alerts on the phone'],
    },
  },
  {
    version: '3.1.0',
    date: '2026-12-31',
    summary: { ar: 'المحادثات والمشاهدة معا', en: 'Chats and watching together' },
    features: {
      ar: ['محادثات داخل الموقع: أضف أصدقاءك بالاسم أو بالرابط، وأنشئ مجموعات', 'رسائل وصور ومقاطع وملفات ورسائل صوتية، مع الرد والتفاعل والتعديل والحذف', 'مشاهدة معا: يفتح كل واحد الحلقة عنده، والتشغيل والإيقاف والتقديم يتم عند الجميع معا', 'مكالمات صوت وفيديو بين الأصدقاء', 'ملفات حتى 2 غيغابايت تنتقل مباشرة بين جهازين مفتوحين على المحادثة'],
      en: ['Chats inside the site: add friends by name or link, and make groups', 'Messages, photos, clips, files and voice messages, with replies, reactions, editing and deleting', 'Watch together: each of you opens the episode on your own device, and play, pause and skipping happen for everyone', 'Voice and video calls between friends', 'Files up to 2 GB go straight between two devices that both have the chat open'],
    },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.0.4',
    date: '2026-12-31',
    summary: { ar: 'صفحة الأحدث مرتبة يوماً بيوم، وأدق وأسرع', en: 'Latest, day by day, more accurate and faster' },
    features: {
      ar: ['صفحة الأحدث مقسمة حسب الأيام: اليوم، أمس، ثم كل يوم باسمه', 'زر «إصدارات جديدة» يظهر حين يصدر جديد وأنت تتصفح، فلا تتحرك القائمة من تحتك', 'بطاقات الأعمال الجديدة تعرض موعد البداية'],
      en: ['Latest is split into days: today, yesterday, then each day by name', 'A "New releases" button appears when something comes out while you browse, so the list never moves under you', 'Cards of new works show when they start'],
    },
    improvements: {
      ar: ['الفصول تظهر دون انتظار المصدر الأبطأ', 'ما تتابعه ومفضلاتك تظهر فوراً من جهازك ثم تكتمل'],
      en: ['Chapters show without waiting for the slower source', 'What you follow and your favourites show at once from your device'],
    },
    fixes: {
      ar: ['القائمة كانت تتوقف عند أول دفعة ولا تكمل مع التمرير', 'أعمالك كانت تعرض رقم الحلقة القادمة كأنها صدرت', 'فلتر الفترة في الأعمال الجديدة كان يخفي كل شيء', 'أغلفة لا تخص العمل كانت تظهر أحياناً'],
      en: ['The list stopped at its first batch and did not go on while scrolling', 'Your works showed the next episode as if it were out', 'The period filter emptied the new works list', 'Some works could show another work\u2019s cover'],
    },
  },
  {
    version: '3.0.3',
    date: '2026-12-31',
    summary: { ar: 'قائمة أقصر', en: 'A shorter menu' },
    features: { ar: [], en: [] },
    improvements: { ar: ['أزيل فريق الترجمة ومركز الإصلاح من القائمة الجانبية'], en: ['Translation team and Repair center are no longer in the side menu'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.0.2',
    date: '2026-12-30',
    summary: { ar: 'تطبيق أندرويد 1.1.0 يدعم الإشعارات على هواتف سامسونج', en: 'Android app 1.1.0 supports notifications on Samsung phones' },
    features: { ar: ['تطبيق أندرويد يعمل بمحرك Chrome إن كان موجوداً، فتصل الإشعارات منه'], en: ['The Android app runs on Chrome when the phone has it, so its notifications can arrive'] },
    improvements: { ar: ['رسالة أوضح حين يحظر Samsung Internet الإشعارات'], en: ['A clearer message when Samsung Internet blocks notifications'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.0.1',
    date: '2026-12-30',
    summary: { ar: 'مشغل بلا خلفية داكنة', en: 'A player with no dark backing' },
    features: { ar: [], en: [] },
    improvements: { ar: ['أزرار المشغل تظهر فوق الصورة مباشرة بلا تعتيم خلفها'], en: ['Player controls sit straight on the picture, with nothing darkened behind them'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '3.0.0',
    date: '2026-12-30',
    summary: { ar: 'حصاد السنة والإنجازات واستيراد القوائم', en: 'Your year, achievements and list import' },
    features: {
      ar: [
        'حصادك في 2026: أرقام سنتك والأعمال التي أخذت وقتك، مع صورة جاهزة للمشاركة بلون حسابك',
        'استيراد قائمتك من AniList باسم المستخدم، أو من MyAnimeList بملف التصدير، مع تقدمك في كل عمل',
        'إنجازات بمستويات، وثلاثة تحديات جديدة كل أسبوع، وأيام متتالية، وهدف للسنة تختاره بنفسك',
      ],
      en: [
        'Your 2026: the year in numbers, what took your time, and a picture to share in your own colour',
        'Import your list from AniList by user name, or from MyAnimeList with its export file, progress included',
        'Achievements with levels, three new challenges every week, runs of days, and a year goal you set yourself',
      ],
    },
    improvements: {
      ar: [
        'أنواع الأعمال وحالاتها والرتب والمواسم والتصنيفات تظهر بالعربية في الواجهة العربية',
        'الإحصائيات تحسب الحلقات والفصول التي علّمتها فعلاً بدل التقدير',
        'عناوين موحدة للصفحات، وصورة المشاركة تتبع لون حسابك',
        'الغلاف الذي لا يفتح يظهر مكانه أول حرف من اسم العمل',
      ],
      en: [
        'Types, states, ranks, seasons and genres now follow the app language',
        'Stats count the episodes and chapters you really marked instead of an estimate',
        'Page headings match across the app, and shared pictures use your own colour',
        'A cover that cannot load shows the first letter of the title',
      ],
    },
    fixes: {
      ar: ['قسم الأعمال المميزة في الرئيسية كان يخرج عن الشاشة في الجوالات الصغيرة', 'مفتاح إشعارات الجهاز كان يظهر مفعّلاً والمتصفح لا يسمح بها', 'الأرقام في الواجهة الإنجليزية كانت تظهر بعد كلماتها'],
      en: ['The featured section on Home ran off small phone screens', 'The device alerts switch looked on while the browser was blocking them', 'Numbers in the English interface were drawn after their words'],
    },
  },
  {
    version: '2.88.2',
    date: '2026-12-30',
    summary: { ar: 'تسجيل أدق للإشعارات الفورية', en: 'Steadier sign-up for instant alerts' },
    features: { ar: [], en: [] },
    improvements: { ar: ['إشعارات الفصول والأخبار تسجّل الجهاز مرة واحدة معاً'], en: ['Chapter and news alerts now register the device together, once'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.88.1',
    date: '2026-12-30',
    summary: { ar: 'حالة مكتبتك على البطاقات في كل الصفحات', en: 'Your library status on cards everywhere' },
    features: {
      ar: ['حالة العمل في مكتبتك تظهر أيضاً في الجدول وتابع المشاهدة وسجل المتابعة وسجل النشاط والملف الشخصي وأجزاء السلسلة والبحث السريع وChrono Drop'],
      en: ['Your library status also shows in the schedule, continue watching, history, activity log, profile, series parts, quick search and Chrono Drop'],
    },
    improvements: { ar: [], en: [] },
    fixes: {
      ar: ['حالة العمل لم تكن تظهر على بطاقات استكشف والبحث', 'فتح بعض الأفلام من البحث كان يذهب إلى عنوان خاطئ'],
      en: ['The status was missing from cards in Discover and Search', 'Some films opened from search went to a wrong address'],
    },
  },
  {
    version: '2.88.0',
    date: '2026-12-30',
    summary: { ar: 'رجوع سلس في كل مكان', en: 'Smooth back everywhere' },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['زر الرجوع في الهاتف يغلق النافذة المفتوحة أولاً: القائمة، البحث، الفلترة، الصور، وإعدادات القارئ والمشغل', 'عند فتح التطبيق على آخر صفحة كنت فيها، أول رجوع يأخذك إلى الرئيسية بدل الخروج'],
      en: ['The phone’s back button closes the open window first: menu, search, filters, pictures, reader and player settings', 'When the app opens on your last page, the first back goes Home instead of leaving'],
    },
    fixes: {
      ar: ['الخروج من القارئ أو المشغل لم يعد يحتاج رجوعين', 'الرجوع من القارئ لا يعيد فتح الفصل', 'سهم الرجوع يعمل في الصفحات المفتوحة من رابط مباشر'],
      en: ['Leaving the reader or player no longer needs two back presses', 'Going back from the reader does not reopen the chapter', 'The back arrow works on pages opened from a direct link'],
    },
  },
  {
    version: '2.87.1',
    date: '2026-12-30',
    summary: { ar: 'إصلاح الإشعارات الفورية للفصول والأخبار', en: 'Instant chapter and news alerts fixed' },
    features: { ar: [], en: [] },
    improvements: { ar: ['جهازك يُسجَّل للإشعارات الفورية فور السماح بها'], en: ['Your device is registered for instant alerts as soon as you allow them'] },
    fixes: { ar: ['الإشعارات الفورية لم تكن تسجّل أي جهاز', 'الطريق البديل لبيانات الأعمال لم يكن يعمل عند تعطل المصدر'], en: ['Instant alerts were not registering any device', 'The backup route for title data did not work when the source was down'] },
  },
  {
    version: '2.87.0',
    date: '2026-12-30',
    summary: { ar: 'مشغل حلقات جديد بلونك', en: 'A new episode player in your colour' },
    features: {
      ar: ['زر يحفظ اللقطة نفسها في جهازك، بدون أزرار أو كتابة فوقها', 'زرا الحلقة السابقة والتالية بجانب زر التشغيل', 'عند توقف الحلقة: زر إبلاغ عن المشكلة ورابط المنصة الرسمية إن وُجد'],
      en: ['A button that saves the scene itself to your device, with no controls or text on it', 'Previous and next episode beside the play button', 'When an episode stops: a report button and a link to the official platform where there is one'],
    },
    improvements: {
      ar: ['شريط واحد هادئ بلونك، والأدوات الأقل استخداماً داخل الإعدادات', 'المشغل يحفظ مكانك عند الإيقاف أو الخروج أو توقف الحلقة'],
      en: ['One calm bar in your colour, with lesser-used tools inside settings', 'The player keeps your place when you pause, leave or the episode stops'],
    },
    fixes: { ar: ['زر إعادة المحاولة يرجعك إلى نفس الثانية بدل بداية الحلقة'], en: ['Retry returns to the same second instead of the start of the episode'] },
  },
  {
    version: '2.86.0',
    date: '2026-12-30',
    summary: { ar: 'فلترة أسهل للجميع', en: 'Filters anyone can use' },
    features: {
      ar: ['نافذة الفلترة مقسمة إلى أقسام بصور، وكل قسم يسألك سؤالاً بسيطاً', 'زران واضحان للقصص: «أريد» و«لا أريد»', 'شرح قصير تحت كل اختيار'],
      en: ['The filter window is split into picture sections, each with one simple question', 'Two clear buttons for stories: “I want” and “I don’t want”', 'A short explanation under each choice'],
    },
    improvements: { ar: ['كل نصوص الفلترة تتبع لغة البرنامج'], en: ['All filter text follows the app language'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.85.1',
    date: '2026-12-30',
    summary: { ar: 'كل الفلترة في نافذة واحدة', en: 'All filters in one window' },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['الترتيب والفترة والمواسم وكل الاختيارات صارت داخل نافذة الفلترة، والصفحات أنظف', 'زر الفلترة يعرض عدد الاختيارات المفعّلة'],
      en: ['Sorting, period, seasons and every choice now live in the filter window, for cleaner pages', 'The filter button shows how many choices are on'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.85.0',
    date: '2026-12-30',
    summary: { ar: 'تصنيفات أكثر بكثير ومواسم واضحة في الفلترة', en: 'Many more tags and clear seasons in the filters' },
    features: {
      ar: [
        'أكثر من 220 وسماً تفصيلياً جديداً، مرتبة في تسعة أقسام',
        'قائمة خاصة بالمانجا مثل الويبتون واليونكوما والملوّن، وأخرى خاصة بالأنمي مثل إيقاف الحركة',
        'الموسم السابق والحالي والقادم بضغطة واحدة في صفحة الاستكشاف ونافذة الفلترة',
      ],
      en: [
        'More than 220 new detailed tags, arranged in nine sections',
        'A manga-only list such as webtoon, 4-koma and full color, and an anime-only list such as stop motion',
        'Last, current and next season in one tap, on Discover and in the filter window',
      ],
    },
    improvements: { ar: ['كل قسم يعرض التصنيفات التي لها أعمال فيه فقط'], en: ['Each section offers only the tags it has works for'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.84.0',
    date: '2026-12-30',
    summary: { ar: 'روابط الأخبار والأعمال تُفتح للجميع', en: 'News and title links open for everyone' },
    features: { ar: ['رابط أي خبر، ورابط الأعمال التي لها ملخص عربي، يُفتح للزائر دون حساب'], en: ['Any news link, and links to titles with an Arabic synopsis, open without an account'] },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.83.1',
    date: '2026-12-30',
    summary: { ar: 'فلترة جديدة بالكامل في كل أقسام الموقع', en: 'Filtering rebuilt across the whole site' },
    features: {
      ar: [
        'نافذة فلترة جديدة: اختيارات جاهزة، ومدى سنوات، وبحث داخل التصنيفات، واستبعاد أي تصنيف',
        'أكثر من 60 وسماً تفصيلياً جديداً مثل كرة القدم والتنانين وحلقة الزمن',
        'فلترة في صفحة البحث، وفلتر لطول العمل، وخيار لإخفاء ما في مكتبتك',
        'رابط الصفحة يحفظ الفلترة فيمكنك مشاركتها أو الرجوع إليها',
      ],
      en: [
        'A new filter window: ready-made picks, a range of years, search inside genres, and excluding any genre',
        'More than 60 new detailed tags, such as football, dragons and time loop',
        'Filters on the search page, a length filter, and an option to hide what is in your library',
        'The page link keeps the filter, so you can share it or come back to it',
      ],
    },
    improvements: {
      ar: ['فلترة الموسم تشمل كل أعماله وليس ما ظهر منها فقط', 'المكتبة والمفضلة تُفلتران حسب بيانات العمل الكاملة'],
      en: ['Filtering a season covers all of its works, not only the ones shown', 'Library and favourites filter by the full details of each work'],
    },
    fixes: { ar: ['خيارات نافذة الفلترة كانت تخرج عن حافة شاشة الجوال بعد اختيار تصنيفات'], en: ['Filter options ran past the edge of phone screens after genres were chosen'] },
  },
  {
    version: '2.83.0',
    date: '2026-12-30',
    summary: { ar: 'إشعارات فورية للأخبار المهمة', en: 'Instant alerts for important news' },
    features: { ar: ['الخبر المهم يصل إلى جهازك بصورته ونصه بعد نشره بدقائق، حتى والتطبيق مغلق'], en: ['Important news reaches your device with its picture and text minutes after it is published, even with the app closed'] },
    improvements: { ar: ['كل خبر يرن مرة واحدة على الجهاز ويصمت في ساعات الهدوء', 'إيقاف إشعارات الفصول لا يوقف إشعارات الأخبار'], en: ['Each story rings once per device and stays silent in quiet hours', 'Turning off chapter alerts no longer affects news alerts'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.82.1',
    date: '2026-12-30',
    summary: { ar: 'نافذة تنزيل التطبيق لتطبيق My Zord وحده', en: 'The app download window is for My Zord only' },
    features: { ar: [], en: [] },
    improvements: { ar: ['أُزيل Zord Web من نافذة تنزيل التطبيق'], en: ['Zord Web is gone from the app download window'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.82.0',
    date: '2026-12-30',
    summary: { ar: 'فلترة جديدة بالكامل في كل أقسام الموقع', en: 'Filtering rebuilt across the whole site' },
    features: {
      ar: [
        'نافذة فلترة جديدة: اختيارات جاهزة، ومدى سنوات، وبحث داخل التصنيفات، واستبعاد أي تصنيف',
        'أكثر من 60 وسماً تفصيلياً جديداً مثل كرة القدم والتنانين وحلقة الزمن',
        'فلترة في صفحة البحث، وفلتر لطول العمل، وخيار لإخفاء ما في مكتبتك',
        'رابط الصفحة يحفظ الفلترة فيمكنك مشاركتها أو الرجوع إليها',
      ],
      en: [
        'A new filter window: ready-made picks, a range of years, search inside genres, and excluding any genre',
        'More than 60 new detailed tags, such as football, dragons and time loop',
        'Filters on the search page, a length filter, and an option to hide what is in your library',
        'The page link keeps the filter, so you can share it or come back to it',
      ],
    },
    improvements: {
      ar: ['فلترة الموسم تشمل كل أعماله وليس ما ظهر منها فقط', 'المكتبة والمفضلة تُفلتران حسب بيانات العمل الكاملة'],
      en: ['Filtering a season covers all of its works, not only the ones shown', 'Library and favourites filter by the full details of each work'],
    },
    fixes: {
      ar: ['الأعمال المتوقفة مؤقتاً كانت تظهر كأنها مستمرة', 'لا يظهر في النتائج عمل لا يطابق كل ما اخترته'],
      en: ['Works on hiatus were shown as ongoing', 'Results no longer include works that miss any of your choices'],
    },
  },
  {
    version: '2.81.0',
    date: '2026-12-30',
    summary: { ar: 'قوائم متابعة نظيفة', en: 'Clean continue lists' },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: { ar: ['ما يُزال من متابعة المشاهدة والقراءة عند تنظيف الحساب لا يعود من جهاز آخر'], en: ['Works cleaned out of an account\'s continue list no longer return from another device'] },
  },
  {
    version: '2.80.0',
    date: '2026-12-30',
    summary: { ar: 'أخبار بتصميم جديد وصور كاملة', en: 'Redesigned news with whole pictures' },
    features: { ar: ['صفحة ما فاتك هذا الأسبوع: فصول وحلقات وأخبار بروابط مباشرة', 'اختيار إشعارات الأخبار: الكل، المهم، أعمالي فقط، أو بدون'], en: ['A page of what you missed this week: chapters, episodes and news with direct links', 'Choose your news alerts: all, important, only my titles, or none'] },
    improvements: { ar: ['صورة الخبر تظهر كاملة دون قص ويمكن تكبيرها', 'إشعار كل خبر بصورته ونصه ويفتح الخبر نفسه'], en: ['News pictures show whole, without cropping, and can be enlarged', 'Each news alert has its own picture and text and opens that story'] },
    fixes: { ar: ['أخبار كانت مرتبطة بعمل آخر يشبه اسمه', 'تنبيهات الفصول كانت تتوقف أثناء الفحص', 'طلب إذن الإشعارات لا يظهر عند فتح التطبيق'], en: ['Some news was linked to another work with a similar name', 'Chapter alerts stopped during their check', 'The notification request no longer appears when the app opens'] },
  },
  {
    version: '2.79.0',
    date: '2026-12-30',
    summary: { ar: 'قائمة فصول كاملة لكل أنواع المانجا', en: 'Full chapter lists for every kind of manga' },
    features: { ar: ['زر للإبلاغ عن فصل ناقص في صفحة العمل', 'روابط القراءة الرسمية للفصول غير المتوفرة هنا'], en: ['A button on the work page to report a missing chapter', 'Official reading links for chapters not available here'] },
    improvements: { ar: ['رقم آخر فصل يأتي من MangaUpdates وMangaDex', 'الفصول الناقصة في لغتك تُعرض بلغة أخرى متوفرة'], en: ['The latest chapter number comes from MangaUpdates and MangaDex', 'Chapters missing in your language show in another available one'] },
    fixes: { ar: ['قائمة الفصول لا تختفي عند غياب العمل من المصدر أو تعطله', 'بعض الأعمال كانت تعرض فصول عمل آخر'], en: ['The chapter list no longer disappears when a source lacks the work or fails', 'Some works showed the chapters of a different work'] },
  },
  {
    version: '2.78.0',
    date: '2026-12-30',
    summary: { ar: 'صفحة تعريف أوضح وروابط مواقع Zord', en: 'A fuller about page and links to the Zord sites' },
    features: { ar: ['قسم منظومة Zord أسفل الصفحة الرئيسية'], en: ['A Zord Ecosystem section at the foot of the home page'] },
    improvements: { ar: ['تعريف كامل بالموقع ومزاياه وأخباره في صفحة عن الموقع', 'الصور البعيدة عن الشاشة تُحمَّل عند الوصول إليها'], en: ['The about page now introduces the site, its features and its news', 'Off-screen images load when you reach them'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.77.1',
    date: '2026-12-30',
    summary: { ar: 'أُزيل تطبيق Zordia وروابطه من My Zord', en: 'Zordia and its links are gone from My Zord' },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['لا يظهر Zordia في نافذة تنزيل التطبيقات ولا في وصف الموقع، لأنه حُذف وسيُبنى من جديد لاحقاً'],
      en: ['Zordia no longer shows in the app download window or the site description, because it was deleted and will be rebuilt later'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.77.0',
    date: '2026-12-30',
    summary: { ar: 'لا تداخل في المكتبة ومتابعة المشاهدة والقراءة', en: 'No more overlap in the library and continue lists' },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['زر الرجوع يختفي أثناء النزول في الصفحة حتى لا يغطي البطاقات', 'خلفية داكنة خلف زري الرجوع والمشاركة في صفحة العمل'],
      en: ['The back button steps aside while you scroll down, so it no longer covers cards', 'A dark fade behind the back and share buttons on work pages'],
    },
    fixes: {
      ar: [
        'مكتبة كل حساب ومتابعته ومفضلته وإعداداته تخصه وحده، ولا تختلط بحسابات أخرى',
        'المكتبات التي تزيد على 1000 عمل تظهر كاملة',
        'العمل المحفوظ مرتين يظهر بطاقة واحدة، ولا يُحفظ من جديد',
        'لا يظهر مجموع أصغر من الحلقة أو الفصل الذي وصلت إليه',
        'الغلاف لا يغطي النص في القوائم العريضة، ولا يتزاحم التقييم مع رقم الحلقة على البطاقات الصغيرة',
      ],
      en: [
        'Each account sees only its own library, continue list, favourites and settings',
        'Libraries with more than 1,000 works load in full',
        'A work saved twice shows as one card, and is not saved again',
        'A total smaller than the episode or chapter you reached is no longer shown',
        'Covers no longer cover the text in wide lists, and the score no longer crowds the episode number on small cards',
      ],
    },
  },
  {
    version: '2.76.0',
    date: '2026-12-30',
    summary: { ar: 'صفحات الموقع جاهزة لبحث جوجل', en: 'Site pages are ready for Google Search' },
    features: { ar: ['صفحات التعريف والأخبار والأقسام العامة تُفتح للزائر من رابطها مباشرة'], en: ['Visitors can open the about page, news headlines and section introductions directly'] },
    improvements: { ar: ['عنوان خاص بكل قسم في تبويب المتصفح'], en: ['Each section has its own browser tab title'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.75.0',
    date: '2026-12-30',
    summary: { ar: 'إزالة روابط القرّاء الرسميين', en: 'Official reader links removed' },
    features: { ar: [], en: [] },
    improvements: { ar: ['أزيلت روابط القرّاء الرسميين'], en: ['Removed the official reader links'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.74.0',
    date: '2026-12-30',
    summary: { ar: 'روابط القرّاء الرسميين', en: 'Official reader links' },
    features: { ar: ['رابط القارئ الرسمي عند تعذر تحميل الفصل'], en: ['A link to the official reader when a chapter will not load'] },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.73.0',
    date: '2026-12-30',
    summary: { ar: 'شعار جديد وإعدادات أوضح', en: 'New mark and clearer settings' },
    features: { ar: [], en: [] },
    improvements: { ar: ['شعار جديد في المشغّل والقارئ', 'إعدادات القارئ في بطاقات'], en: ['A new mark in the player and reader', 'Reader switches sit in cards'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.72.0',
    date: '2026-12-30',
    summary: { ar: 'إزالة النسخ المكررة', en: 'No more duplicate copies' },
    features: { ar: ['البحث بأي اسم محفوظ للعمل'], en: ['Library search matches any saved name'] },
    improvements: { ar: [], en: [] },
    fixes: { ar: ['نسخة واحدة لكل عمل في بطاقة السلسلة', 'إزالة عنوان غير مرغوب'], en: ['One copy of each work in a series card', 'Removed an unwanted title'] },
  },
  {
    version: '2.71.0',
    date: '2026-12-30',
    summary: { ar: 'تمرير سريع أثبت', en: 'Steadier fast scrolling' },
    features: { ar: [], en: [] },
    improvements: { ar: ['تحديث أرقام الفصول في كل التطبيق'], en: ['Chapter numbers update anywhere in the app'] },
    fixes: { ar: ['شاشة سوداء وقفز عند التمرير السريع'], en: ['Black pages and jumping when scrolling fast'] },
  },
  {
    version: '2.70.0',
    date: '2026-12-30',
    summary: { ar: 'إصلاح القراءة المتصلة', en: 'Continuous reading fixes' },
    features: { ar: ['إخفاء الفاصل بين الفصول'], en: ['Option to hide chapter breaks'] },
    improvements: { ar: ['تحميل الفصل التالي مبكراً'], en: ['The next chapter loads earlier'] },
    fixes: { ar: ['الرجوع إلى الفصل السابق يعمل'], en: ['Scrolling back now updates the chapter and its arrows'] },
  },
  {
    version: '2.69.0',
    date: '2026-12-30',
    summary: { ar: 'تعافي المشغّل ودقة المشاهد', en: 'Player recovery and accurate scenes' },
    features: { ar: [], en: [] },
    improvements: { ar: ['فاصل واضح بين الفصول', 'إطار التنبيهات بلون الحساب', 'إزالة نافذة المعاينة في القارئ'], en: ['A clear break between chapters', 'Notices framed in your account colour', 'No preview window on the reader slider'] },
    fixes: { ar: ['رابط جديد تلقائياً عند تعطل التحميل', 'المشهد المحفوظ أدق'], en: ['A stalled video fetches a fresh link automatically', 'Saved scenes return to the right spot'] },
  },
  {
    version: '2.68.0',
    date: '2026-12-30',
    summary: { ar: 'شريط أنحف وتنبيهات تُسحب', en: 'Thinner slider and swipeable notices' },
    features: { ar: ['اسحب التنبيه لإخفائه'], en: ['Swipe a reader notice to dismiss it'] },
    improvements: { ar: ['شريط صفحات أنحف', 'أزرار أقل في القارئ'], en: ['A much thinner page slider', 'Fewer reader buttons'] },
    fixes: { ar: ['زر المتابعة يرجع فصلاً عند إزالة العلامة', 'محاذاة شريط الأدوات'], en: ['Unticking a chapter moves Continue back one', 'The tool rail sits at the right edge'] },
  },
  {
    version: '2.67.0',
    date: '2026-12-30',
    summary: { ar: 'مشاهد محفوظة وشريط تمرير أسلس', en: 'Saved scenes and a smoother slider' },
    features: { ar: ['حفظ مشاهد بأسماء'], en: ['Save and name as many scenes as you like'] },
    improvements: { ar: ['شريط بطول الشاشة', 'علامة القراءة واضحة', 'قائمة أقصر'], en: ['Full-height continuous slider', 'A clearer read tick on chapters', 'Shorter menu'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.66.0',
    date: '2026-12-30',
    summary: { ar: 'أخبار مرتبة حسب اليوم', en: 'News grouped by day' },
    features: { ar: [], en: [] },
    improvements: { ar: ['تقسيم الأخبار إلى اليوم وأمس وهذا الأسبوع', 'إخفاء الأخبار القديمة'], en: ['Stories grouped into Today, Yesterday and this week', 'Month-old stories are hidden'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.65.0',
    date: '2026-12-29',
    summary: { ar: 'أزرار جديدة في القارئ وأسود AMOLED افتراضياً', en: 'New reader buttons and AMOLED by default' },
    features: { ar: ['الرئيسية وصفحة العمل من القارئ', 'تعليم الفصل كغير مقروء'], en: ['Home and title details from the reader', 'Mark a chapter as unread'] },
    improvements: { ar: ['قائمة أبسط', 'خلفية AMOLED افتراضية'], en: ['A simpler menu', 'AMOLED is the default background'] },
    fixes: { ar: ['التنبيه لا يتداخل مع الأزرار'], en: ['Reader notices no longer sit under the buttons'] },
  },
  {
    version: '2.64.0',
    date: '2026-12-29',
    summary: { ar: 'صف «جديد لك»', en: 'A “New for you” row' },
    features: { ar: ['الجديد في الأعمال التي تتابعها على الصفحة الرئيسية'], en: ['New releases for titles in progress, on the home page'] },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.63.0',
    date: '2026-12-29',
    summary: { ar: 'مؤقّت النوم وأدوات جديدة للقارئ', en: 'Sleep timer and new reader tools' },
    features: { ar: ['مؤقّت نوم', 'حفظ الصفحات', 'فلتر ليلي', 'وضع اليد الواحدة'], en: ['Sleep timer', 'Page bookmarks', 'Night filter', 'One-hand mode'] },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.62.0',
    date: '2026-12-29',
    summary: { ar: 'إعدادات أبسط للمشغّل والقارئ', en: 'Simpler player and reader settings' },
    features: { ar: [], en: [] },
    improvements: { ar: ['إزالة خيارات مكررة أو خاصة بالحاسوب'], en: ['Removed duplicate and desktop-only options on phones'] },
    fixes: { ar: ['تصحيح نطاق الصوت والسطوع'], en: ['Volume and brightness labels no longer say 200%'] },
  },
  {
    version: '2.61.0',
    date: '2026-12-29',
    summary: { ar: 'الصوت على اليمين وشريط صفحات جانبي', en: 'Volume on the right, page slider on the left' },
    features: { ar: [], en: [] },
    improvements: { ar: ['شريط صفحات عمودي على اليسار'], en: ['Vertical page slider on the left of the reader'] },
    fixes: { ar: ['مؤشر الصوت على اليمين', 'الصوت والسطوع بحد أقصى 100%'], en: ['Volume level shows on the right', 'Volume and brightness stop at 100%, the original level'] },
  },
  {
    version: '2.60.0',
    date: '2026-12-29',
    summary: { ar: 'مظهر جديد للمشغّل', en: 'A new player look' },
    features: { ar: [], en: [] },
    improvements: { ar: ['لوحة تحكم عائمة وعنوان في إطار'], en: ['Floating control panel, framed title and red episode buttons'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.59.0',
    date: '2026-12-29',
    summary: { ar: 'قارئ جديد وأزرار الحلقات', en: 'New reader layout and episode buttons' },
    features: { ar: ['شريط أدوات جانبي ومبدّل فصول في القارئ'], en: ['Side tool rail and chapter switcher in the reader'] },
    improvements: { ar: [], en: [] },
    fixes: { ar: ['ظهور زري الحلقة السابقة والتالية على الهاتف'], en: ['Previous and next episode buttons now show on phones'] },
  },
  {
    version: '2.58.12',
    date: '2026-12-29',
    summary: { ar: 'تشغيل أكثر ثباتاً', en: 'Steadier playback' },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: { ar: ['المشغّل لا يتوقف بعد عدة انقطاعات قصيرة'], en: ['The player no longer gives up after several short interruptions'] },
  },
  {
    version: '2.58.11',
    date: '2026-12-29',
    summary: { ar: 'فصول أكثر للأعمال الطويلة', en: 'More chapters for long series' },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: { ar: ['قوائم الفصول الطويلة لم تعد تتوقف مبكراً'], en: ['Long chapter lists no longer stop early'] },
  },
  {
    version: '2.58.10',
    date: '2026-12-29',
    summary: { ar: 'تحديث تلقائي وفصل السلاسل', en: 'Automatic updates and separate series' },
    features: { ar: [], en: [] },
    improvements: { ar: ['تطبيق التحديث تلقائياً بعد غياب طويل'], en: ['Updates apply by themselves after a long absence'] },
    fixes: {
      ar: ['فصل كاغويا عن أوشي نو كو', 'إخفاء الأخبار المكررة'],
      en: ['Kaguya-sama no longer sits in the Oshi no Ko card', 'Repeated news stories are shown once'],
    },
  },
  {
    version: '2.58.9',
    date: '2026-12-29',
    summary: { ar: 'دخول سلس للبطاقات', en: 'Cards glide in' },
    features: { ar: [], en: [] },
    improvements: { ar: ['ظهور متتابع لبطاقات الأعمال'], en: ['Cards appear one after another in grids'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.58.8',
    date: '2026-12-29',
    summary: { ar: 'أشرطة تحكم جديدة', en: 'New control bars' },
    features: { ar: [], en: [] },
    improvements: { ar: ['أشرطة عائمة بحواف دائرية في القارئ والمشغّل'], en: ['Floating rounded control bars in the reader and player'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.58.7',
    date: '2026-12-29',
    summary: { ar: 'تخطي أدق ولوحات سوداء', en: 'More accurate skipping and black panels' },
    features: { ar: ['تنبيه المشهد بعد النهاية عند توفر التوقيت'], en: ['Jump to a bonus scene when timing data exists'] },
    improvements: { ar: ['لوحات المشغّل والقارئ بلون أسود'], en: ['Black player and reader panels'] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.58.6',
    date: '2026-12-29',
    summary: { ar: 'تنقل أسرع بين الحلقات', en: 'Quicker episode navigation' },
    features: { ar: ['السابقة والتالية داخل قائمة الحلقات'], en: ['Previous and next buttons in the episode list'] },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.58.5',
    date: '2026-12-29',
    summary: { ar: 'لا تحديث أثناء الاستخدام وتجميع المواسم', en: 'No refresh on return, better season grouping' },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: {
      ar: ['العودة إلى التطبيق لا تعيد تحميله للتحديث', 'تجميع مواسم العمل نفسه', 'أرقام الفصول بالفاصلة'],
      en: ['Returning to the app no longer reloads it to update', 'Seasons of one title are grouped', 'Chapter numbers written with a comma are found'],
    },
  },
  {
    version: '2.58.4',
    date: '2026-12-29',
    summary: { ar: 'ترتيب المواسم وثبات خلفية AMOLED', en: 'Season order and a steady AMOLED background' },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: {
      ar: ['الموسم الأول يظهر أولاً', 'الخلفية محفوظة على الجهاز', 'نصوص البطاقات بالإنجليزية'],
      en: ['Season 1 appears first', 'The background is kept on this device', 'English card labels read correctly'],
    },
  },
  {
    version: '2.58.3',
    date: '2026-12-29',
    summary: { ar: 'أسود AMOLED وترتيب المواسم', en: 'AMOLED black and season order' },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['أسطح سوداء أكثر في وضع AMOLED', 'ترتيب المواسم حسب تاريخ الإصدار واتجاه اللغة', 'تحديث أرقام الفصول تلقائياً'],
      en: ['More true-black surfaces in AMOLED mode', 'Seasons ordered by release date, in your language direction', 'Chapter numbers update automatically'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.58.2',
    date: '2026-12-29',
    summary: { ar: 'إصلاحات للقارئ والخلفية', en: 'Reader and background fixes' },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: {
      ar: ['القارئ ينتظر المصادر قبل إظهار الخطأ', 'إعادة حفظ الإعدادات التي لم تصل إلى الحساب', 'ترتيب عنوان السلسلة'],
      en: ['The reader waits for sources before showing an error', 'Settings that did not reach the account are retried', 'Series header text order'],
    },
  },
  {
    version: '2.58.1',
    date: '2026-12-29',
    summary: { ar: 'تعديلات على المشغّل وحفظ تقدّم كل حساب', en: 'Player changes and per-account progress' },
    features: { ar: ['خيارات لغة العناوين والفصول في إعدادات اللغة'], en: ['Title and chapter language options in Language settings'] },
    improvements: {
      ar: ['زر التشغيل فقط في وسط المشغّل، ومؤشرا الصوت والسطوع على الجانبين', 'حفظ مزامنة الترجمة لكل عمل'],
      en: ['Play button only in the centre, with volume and brightness bars at the sides', 'Subtitle sync is remembered per work'],
    },
    fixes: {
      ar: ['فصل صفوف المتابعة بين الحسابات', 'منح المصادر البطيئة وقتاً أطول'],
      en: ['Continue rows are kept separate per account', 'Slow sources get more time to answer'],
    },
  },
  {
    version: '2.58.0',
    date: '2026-12-28',
    summary: {
      ar: 'حدود سوداء واضحة حول الترجمة في المشغّل لتظهر بقوة فوق أي مشهد',
      en: 'Clear black outline around player subtitles so they stand out on any scene',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['إطار أسود حاد حول النص مع ظل خفيف في الترجمة الظاهرة على الشاشة وفي ترجمة الملفات الخارجية'],
      en: ['Crisp black ring and soft drop shadow on both overlay subtitles and native video tracks'],
    },
  },
  {
    version: '2.57.0',
    date: '2026-12-27',
    summary: {
      ar: 'صفحة العمل لا تموت إذا تعذّر الوصول إلى المصدر',
      en: 'A work page no longer dies when the source cannot be reached',
    },
    features: {
      ar: [
        'محاولة ثانية عبر وسيط المشروع عندما يكون AniList محجوباً على شبكتك',
        'فتح النسخة المحفوظة من العمل قبل إظهار رسالة الفشل',
        'مهلة 12 ثانية لكل طلب، فلا تنتظر الصفحة إلى ما لا نهاية',
      ],
      en: [
        'A second attempt through the project’s own proxy when AniList is blocked on your network',
        'The stored copy of the work opens before any failure message',
        'A 12-second timeout per request, so the page never waits forever',
      ],
    },
    improvements: {
      ar: ['إعادة المحاولة تفرّق بين عطل مؤقت وردّ حقيقي (عمل غير موجود) فلا تكرّر بلا فائدة'],
      en: ['Retries tell a temporary fault from a real answer (a missing work), so no useless repeats'],
    },
  },
  {
    version: '2.55.0',
    date: '2026-12-26',
    summary: {
      ar: 'فحص كل دقيقة: للعمل الذي أمامك، ولمكتبتك بالدور',
      en: 'A check every minute: for the work on screen, and for your library in turns',
    },
    features: {
      ar: [
        'القارئ يسأل Comix عن العمل المفتوح كل 60 ثانية',
        'زر «راقب كل دقيقة» في المكتبة: 3 أعمال كل دقيقة بالتناوب حتى تدور على كل مكتبتك',
        'قائمة الفصول والمصادر الأبطأ تبقى كل 5 دقائق، لأنها لا تتغيّر بالدقيقة',
      ],
      en: [
        'The reader asks Comix about the open work every 60 seconds',
        'A “watch every minute” button in the library: three works a minute, rotating through the whole library',
        'The chapter list and the slower sources stay on a five-minute beat, since they do not change by the minute',
      ],
    },
    improvements: {
      ar: ['الفحص يتوقّف عندما يكون التطبيق في الخلفية، فلا طلبات بلا فائدة'],
      en: ['Checks stop while the app is in the background, so nothing is spent for nothing'],
    },
  },
  {
    version: '2.54.0',
    date: '2026-12-26',
    summary: {
      ar: 'ثلاث لغات ترجمة، أفضل جودة تلقائياً، وإشعار حقيقي يصل للجهاز',
      en: 'Three subtitle languages, best quality by default, and a real notification on the device',
    },
    features: {
      ar: [
        'الترجمة: عربي وإنجليزي وفرنسي — اللغة الناقصة تُترجم عند اختيارها فقط',
        'المشغّل يبدأ بأعلى جودة في البث ثم ينزل وحده لو تعثّر النت',
        'إشعار حقيقي على الجهاز: العامل الخفي يفحص أعمالك في الخلفية وينبّهك حتى والتطبيق مغلق',
        'دعم إشعارات push الجاهزة: أي مُرسِل يرسل، الإشعار يظهر على الجهاز',
      ],
      en: [
        'Subtitles: Arabic, English and French — a missing language is translated only when you pick it',
        'The player starts at the stream’s top quality, then steps down by itself if the network struggles',
        'A real device notification: the service worker checks your works in the background, with the app closed',
        'Push-ready: whatever a sender pushes shows up on the device',
      ],
    },
    improvements: {
      ar: ['الفحص الخلفي يمرّ على 8 أعمال في كل مرة بالتدوير، فلا يتكرّر تنبيه الفصل نفسه'],
      en: ['The background check takes eight works per wake-up, rotating, so one chapter never rings twice'],
    },
  },
  {
    version: '2.53.0',
    date: '2026-12-26',
    summary: {
      ar: 'المعلومات تتحدّث وأنت في الصفحة، وأغلفة Comix تكمّل مكتبتك',
      en: 'Details refresh while you are on the page, and Comix covers fill your library',
    },
    features: {
      ar: [
        'سطر Comix في القارئ يتحدّث كل دقيقتين وعند العودة إلى التطبيق',
        'غلاف من Comix للعمل الذي لا غلاف له في مكتبتك',
        'حالة العمل ونوعه من Comix محفوظة على جهازك بجانب الرقم',
      ],
      en: [
        'The Comix strip refreshes every two minutes and when you return to the app',
        'A Comix cover for any library work that has none',
        'The work’s status and type from Comix are kept on your device beside the number',
      ],
    },
    improvements: {
      ar: ['الغلاف والحالة يُقبلان فقط عند تطابق الاسم تماماً، فلا يُلصق غلاف عمل بآخر'],
      en: ['Cover and status are accepted only on an exact title match, so one work never wears another’s cover'],
    },
  },
  {
    version: '2.52.0',
    date: '2026-12-26',
    summary: {
      ar: 'كل ما طلبته: معلومات Comix في القارئ، تحديث بضغطة، تنبيهات، وبحث Comix',
      en: 'Everything asked for: Comix details in the reader, one-tap refresh, alerts and Comix search',
    },
    features: {
      ar: [
        'سطر في القارئ: آخر فصل على Comix، حالته، وقت نزوله، وكم بقي لك، وزر «آخر فصل»',
        'زر «حدّث أرقام الفصول الآن» في المكتبة يفحص كل أعمالك مرة واحدة',
        'تنبيه في الجرس عندما ينزل فصل جديد لعمل في مكتبتك',
        'قائمة «بلا فصل جديد 90 يوماً» لتعرف الأعمال التي توقّفت',
        'قسم «من Comix» في البحث: أغلفة وأرقام فصول وإضافة للمكتبة بضغطة',
        'مصدر خامس للفصول: عدد فصول MAL الرسمي عبر Jikan',
      ],
      en: [
        'A reader strip: latest Comix chapter, its status, when it landed, how many are left, and a latest-chapter button',
        'An “update chapter numbers now” button in the library that checks every work once',
        'A bell alert when a new chapter appears for a work in your library',
        'A “no new chapter in 90 days” list so quiet works are visible',
        'A “From Comix” section in search: covers, chapter numbers, one-tap add to library',
        'A fifth chapter source: MAL’s own count through Jikan',
      ],
    },
    improvements: {
      ar: ['العمل المضاف من Comix يفتح صفحته على Comix بضغطة من مكتبتك'],
      en: ['A work added from Comix opens its Comix page with one tap from your library'],
    },
  },
  {
    version: '2.51.0',
    date: '2026-12-26',
    summary: {
      ar: 'أرقام الفصول أسرع وأدقّ، وتتحدّث داخل مكتبتك، وكل فصل يقودك إلى Comix',
      en: 'Chapter numbers are faster and fresher, update inside your library, and every chapter leads to Comix',
    },
    features: {
      ar: [
        'زر «افتح على Comix» على كل فصل لا يوجد له مصدر داخل التطبيق',
        'أرقام الفصول في مكتبتك تتحدّث وحدها في الخلفية عند فتح التطبيق',
      ],
      en: [
        'An “Open on Comix” button on every chapter with no in-app source',
        'Chapter numbers in your library update by themselves in the background when the app opens',
      ],
    },
    improvements: {
      ar: [
        'مدة الحفظ صارت 10 دقائق بدل 30، فالرقم يواكب النشر أسرع',
        'Comix يُسأل عن 6 أعمال في كل فتح، والواحد يُعاد سؤاله بعد ساعات، فلا حمل زائد',
      ],
      en: [
        'The cache now lives 10 minutes instead of 30, so the number keeps up faster',
        'Comix is asked about 6 works per app open, and a work again only after hours, so the reads stay light',
      ],
    },
  },
  {
    version: '2.50.1',
    date: '2026-12-26',
    status: 'published',
    summary: {
      ar: 'كل الفصول تظهر في القارئ، ورقم الفصول يتحدّث في بطاقة العمل',
      en: 'Every chapter shows in the reader, and the work card gets the fresh chapter number',
    },
    fixes: {
      ar: [
        'عمل بنتيجة بحث واحدة (مثل Overgeared) كان يُقرأ فارغاً، فيظهر فصلان فقط بدل المئات',
        'بطاقة العمل كانت تعرض الرقم المخزَّن وقت الإضافة (Magic Emperor 951) بدل الأحدث من Comix (953)',
      ],
      en: [
        'A lone search result (Overgeared) was read as empty, so only two chapters appeared instead of hundreds',
        'The work card showed the number stored when it was added (Magic Emperor 951) instead of the newest from Comix (953)',
      ],
    },
  },
  {
    version: '2.50.0',
    date: '2026-12-26',
    status: 'published',
    summary: {
      ar: 'أعداد الفصول تُقرأ من Comix من جديد، وتتحدّث كل نصف ساعة',
      en: 'Chapter numbers come from Comix again, refreshed every half hour',
    },
    features: {
      ar: ['عدد الفصول واسم العمل والحالة تُقرأ من صفحة Comix العلنية للعمل'],
      en: ['Chapter number, title and status are read from the public Comix page of the work'],
    },
    improvements: {
      ar: [
        'القراءة تُخزَّن نصف ساعة بدل ست ساعات، فالعدد يواكب النشر أولاً بأول',
        'صف «آخر تحديثات المانجا» في صفحة الأحدث يعمل من جديد',
      ],
      en: [
        'The cached answer lives 30 minutes instead of six hours, so the number keeps up with releases',
        'The manga updates row on the Latest page works again',
      ],
    },
    fixes: {
      ar: ['كانت قراءة Comix تعيد لا شيء دائماً بعدما صار الموقع يعرض صفحته بالمتصفح، فأعداد الفصول لا تتحدّث'],
      en: ['The Comix reader always came back empty once the site started rendering in the browser, so chapter numbers never updated'],
    },
  },
  {
    version: '2.49.0',
    date: '2026-12-26',
    status: 'published',
    summary: {
      ar: 'أُزيلت صفحة المهمات، وعاد التطبيق كما كان قبلها',
      en: 'The missions page is gone, and the app is back to how it was before it',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: [
        'أي حقل كتابة لا يقل عن 16px، فلا يكبّر المتصفح الصفحة عند الكتابة',
        'الشريط السفلي يحترم حافة شاشة الآيفون، فلا تختفي كتابته',
      ],
      en: [
        'No text field is under 16px, so the browser stops zooming the page when you type',
        'The bottom bar keeps the iPhone home-indicator inset clear',
      ],
    },
    fixes: {
      ar: ['لا يوجد رابط أو زر يشير إلى صفحة المهمات بعد الآن'],
      en: ['No link or button points at the missions page any more'],
    },
  },
  {
    version: '2.46.9',
    date: '2026-12-26',
    status: 'published',
    summary: {
      ar: 'المشغّل يطلب رابطاً جديداً إذا رفض الخادم الطلبات',
      en: 'The player asks for a fresh link when the server refuses requests',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: [
        'إن ردّ خادم الفيديو بالخطأ 429، يطلب المشغّل الحلقة برابط جديد بدل أن يتوقف',
        'يكمل من نفس الثانية التي كنت عندها',
      ],
      en: [
        'When the video server answers 429, the player fetches a fresh link instead of stopping',
        'Playback resumes at the same second you were on',
      ],
    },
    fixes: {
      ar: ['توقف الحلقة عند 429 صار يُعالَج تلقائياً'],
      en: ['An episode stopping on 429 is now handled automatically'],
    },
  },
  {
    version: '2.46.8',
    date: '2026-12-26',
    status: 'published',
    summary: {
      ar: 'بطاقة زورديا في صفحة التحميل تفتح النسخة الجديدة',
      en: 'The Zordia card in the download sheet opens the new build',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['رابط زورديا صار يفتح النسخة الجديدة المبنية من الصفر'],
      en: ['The Zordia link now opens the new build, written from scratch'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.46.7',
    date: '2026-12-25',
    status: 'published',
    summary: {
      ar: 'الفصل غير المتاح لم يعد طريقاً مسدوداً، وللحلقة عنوان احتياطي',
      en: 'An unavailable chapter is no longer a dead end, and episodes have a backup address',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: [
        'إن فتحت فصلاً غير متاح، ينتقل القارئ تلقائياً إلى أقرب فصل يمكن قراءته ويخبرك بذلك',
        'إن كانت الحلقة لا تُفتح من العنوان الأول، يجرّب المشغّل عنواناً ثانياً قبل أن يستسلم',
      ],
      en: [
        'Opening an unavailable chapter now moves you to the nearest readable one and says so',
        'If an episode does not open from the first address, the player tries a second one before giving up',
      ],
    },
    fixes: {
      ar: ['«هذا الفصل غير متاح للقراءة حالياً» كان يظهر بلا مخرج؛ الآن له مخرج'],
      en: ['"This chapter is not available to read right now" had no way out; now it does'],
    },
  },
  {
    version: '2.46.5',
    date: '2026-12-25',
    status: 'published',
    summary: {
      ar: 'أزرار الصفحات: «الأحدث» يميناً و«المواسم» يساراً، وبقية الشريط ثابتة',
      en: 'Page buttons: Latest on the right, Seasons on the left, the rest of the bar unchanged',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['ترتيب أزرار الصفحات صار من اليمين: الأحدث، المكتبة، الرئيسية، الجدول، المواسم'],
      en: ['The page buttons now run right to left: Latest, Library, Home, Schedule, Seasons'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.46.4',
    date: '2026-12-25',
    status: 'published',
    summary: {
      ar: 'بطاقات الجدول تنتظر أسفل أماكنها، ثم تُسحب إلى أعلى بقوة',
      en: 'Schedule cards wait below their places, then are pulled up hard',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['عند فتح الجدول يبقى الفراغ أعلى الشبكة، والبطاقات أسفل، ثم تصعد كل بطاقة إلى مكانها بسرعة واحدة بعد الأخرى كأن حبلاً يسحبها'],
      en: ['When the schedule opens, the top of the board stays empty and the cards sit below it, then each one is yanked up into place, one after another, like a rope pulling them'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.46.3',
    date: '2026-12-25',
    status: 'published',
    summary: {
      ar: 'أزرار الصفحات الرئيسية وحدها صارت بالترتيب المعاكس',
      en: 'Only the main page buttons are reversed',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['ترتيب أزرار الصفحات الرئيسية انعكس، وبقية الشريط كما هو'],
      en: ['The main page buttons run in the opposite order; the rest of the bar is unchanged'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.46.2',
    date: '2026-12-25',
    status: 'published',
    summary: {
      ar: 'الشريط كما كان، وأزرار الصفحات في مكان جديد، والبطاقات تُسحب للأسفل',
      en: 'The bar as it was, the page buttons in a new place, and cards pulled down into their slots',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: [
        'أزرار الصفحات الرئيسية انتقلت إلى نهاية الشريط بجانب الأزرار، بعد أن كانت ملتصقة بالشعار',
        'بطاقات الجدول تظهر أولاً في الفراغ أعلى مكانها، ثم تُسحب إلى مكانها بسرعة',
        'لا تظهر أي منشورات أو ريلز لحسابات الذكاء الاصطناعي في Zordia',
      ],
      en: [
        'The main page buttons moved to the end of the bar beside the actions, instead of hugging the mark',
        'Schedule cards appear in the gap above their cell first, then are pulled into place fast',
        'No post or reel from the AI accounts shows in Zordia',
      ],
    },
    fixes: {
      ar: ['أُعيد الشريط العلوي إلى ترتيبه الأصلي: الشعار يساراً والأزرار يميناً'],
      en: ['The top bar is back to its original order: mark on the left, actions on the right'],
    },
  },
  {
    version: '2.46.1',
    date: '2026-12-25',
    status: 'published',
    summary: {
      ar: 'حُذفت حسابات الذكاء الاصطناعي في Zordia مع كل ما نشرته',
      en: 'The AI accounts in Zordia are gone, with everything they posted',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['لم يبق في Zordia حساب ذكاء اصطناعي: لا منشور ولا ريلز ولا تعليق', 'أُزيل قسم «حسابات التواصل» من لوحة الإدارة'],
      en: ['No AI account is left in Zordia: no post, no reel, no comment', 'The "Social accounts" section is gone from the admin panel'],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.46.0',
    date: '2026-12-25',
    status: 'published',
    summary: {
      ar: 'صفحات الشخصيات تعمل، والجدول صار لوحة تتحرك، والتواصل صار Zordia',
      en: 'Character pages work, the schedule is a board that moves, and Social is now Zordia',
    },
    features: {
      ar: [
        'الجدول لوحة بطاقات: كل ملصق يُسحب إلى مكانه بحركة سريعة، والوقت على الصورة، وشارة «مباشر» لما يُعرض الآن',
        'بطاقة «التالي» أعلى الجدول بصورة العمل ووقته وعدّاده',
        'Zordia: بوابة في My Zord بصورتك وستة أزرار (منشورات، ريلز، أصدقاء، تنبيهات، إعدادات، حسابي)',
        'أوريون: شعاره الجديد، وحالة الطلب، وبطاقة التعديل، ونسخ الردّ، وإعادة الإرسال، ووضع «محادثة سريعة» يرد في ثوانٍ',
        'نوفا: شعاره يدور، ونقطة اتصال، وشرارة بجانب كل ردّ، وبطاقات ترتفع عند اللمس',
      ],
      en: [
        'The schedule is a card board: each poster is pulled into its cell in one quick move, the time sits on the artwork, and what is on now carries a live badge',
        'A next-up card above the board with the work, its time and a countdown',
        'Zordia: a My Zord doorway with your picture and six tiles (posts, reels, friends, alerts, settings, profile)',
        'Orion: a new mark, request state, a pull-request card, copy, retry, and a quick-chat mode that answers in seconds',
        'Nova: an orbiting mark, an online dot, a spark beside each answer, and cards that lift on touch',
      ],
    },
    improvements: {
      ar: [
        'الشريط العلوي يتبع لغة الصفحة، وأزرار الصفحات الرئيسية في وسط الشريط على الشاشات الكبيرة',
        'التواصل صار اسمه Zordia، وأُزيل رابط التطبيق المستقل من داخله',
      ],
      en: [
        'The top bar follows the page language, and the main page buttons sit centred on wide screens',
        'Social is named Zordia, and the link out to the standalone app is gone from inside it',
      ],
    },
    fixes: {
      ar: [
        'صفحة كل شخصية كانت لا تفتح: كان الطلب يسأل AniList عن حقل غير موجود (idMal) فيرفض الطلب كله',
        'المشغّل كان يستسلم عند 429: صار ينتظر ويعيد المحاولة، ويقول «السيرفر مزدحم» بوضوح',
      ],
      en: [
        'Every character page failed to open: the query asked AniList for a field that does not exist (idMal) and the whole request was rejected',
        'The player gave up on 429: it now waits and retries, and says the server is busy in plain words',
      ],
    },
  },
  {
    version: '2.45.0',
    date: '2026-12-24',
    status: 'published',
    summary: { ar: 'My Zord تطبيق وموقع: نزّله على جهازك من القائمة', en: 'My Zord as an app and a website: get it from the menu' },
    features: {
      ar: ['«تنزيل التطبيق» في القائمة: ملف لأندرويد، وخطوات الإضافة لآيفون والكمبيوتر', 'فريق الموقع مكان زر نوفا للمسؤولين، ونوفا بضغطة داخله', 'زر نسخ على كل رسالة في محادثة الفريق'],
      en: ['"Get the app" in the menu: an Android file, and the steps for iPhone and computers', 'For site managers, the Nova button opens the site team, with Nova one tap inside', 'A copy button on every message in the team chat'],
    },
    improvements: { ar: ['صفحة الإشعارات بتصميم جديد وبلون حسابك'], en: ['The notifications page has a new design in your account colour'] },
    fixes: {
      ar: ['ملفات الترجمة العربية القديمة واليابانية تظهر بحروفها الصحيحة', 'سهم الرجوع في صفحة البحث يشير إلى الاتجاه الصحيح'],
      en: ['Older Arabic and Japanese subtitle files show their real letters', 'The back arrow on the search page points the right way'],
    },
  },
  {
    version: '2.44.0',
    date: '2026-12-24',
    status: 'published',
    summary: { ar: 'فريق الذكاء الاصطناعي في التواصل بأسماء وشخصيات جديدة، ويرد على رسائلك', en: 'The AI team in Social has new names and characters, and answers your messages' },
    features: { ar: ['راسل أي حساب ذكاء اصطناعي برسالة خاصة ويرد عليك'], en: ['Send any AI account a private message and it answers'] },
    improvements: {
      ar: ['أسماء جديدة وصور مرسومة: زاجل وتكتك وفزّور وشاهين وعتيق ودردش', 'شخصية الحساب تظهر على مقاطعه وفي خاتمتها', 'منشوراتهم تظهر في «من تتابعهم» دون متابعة'],
      en: ['New names and drawn pictures for the six accounts', 'Each account\'s character appears on its clips', 'Their posts show in Following without following them'],
    },
    fixes: { ar: ['الورديات اليومية تبدأ في موعدها'], en: ['The daily shifts start on time'] },
  },
  {
    version: '2.43.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'مكالمات التواصل تظهر وترن مثل اتصال الهاتف، ووسوم ونقاشات وترتيب للأكثر تفاعلًا، وريلز يبدأ بصوته.',
      en: 'Social calls look and ring like a phone call, with tags, talks, top posts, and reels that start with sound.',
    },
    features: {
      ar: [
        'المكالمة الواردة تظهر أعلى الشاشة بزري «رد» و«رفض»، ويرن جهازك والموقع مغلق إن فعّلت الإشعارات.',
        'أثناء المكالمة: مشاركة الشاشة من الكمبيوتر، وتبديل الصورتين، ونافذة عائمة، وتفاعلات تطير على الشاشتين.',
        'الوسوم في المنشورات، وتبويب «الأكثر تفاعلًا»، ونقاشات لكل أنمي ومانجا وفيلم مع إخفاء الحرق.',
        'التفاعل على الرسائل، وتعديلها خلال ساعة، والسحب للرد.',
      ],
      en: [
        'An incoming call appears at the top with Answer and Decline, and your device rings while the site is closed if notifications are on.',
        'In a call: share a computer screen, swap the pictures, a floating window, and reactions that fly on both screens.',
        'Tags in posts, a "Top" tab, and talks for each anime, manga and film with hidden spoilers.',
        'React to messages, edit them within an hour, and swipe to reply.',
      ],
    },
    improvements: {
      ar: [
        'الريلز يبدأ بصوته، وإن منعه المتصفح تكفي لمسة واحدة.',
        'المكالمة تعيد الوصل وحدها عند تبدل الشبكة، وتقدّم الصوت على الصورة إن ضعفت.',
        'Zord Chat صار موقعًا وتطبيقًا مستقلًا بنفس شكل قسم التواصل ونفس حسابك ومحادثاتك.',
      ],
      en: [
        'Reels start with sound; if the browser blocks it, one touch is enough.',
        'A call reconnects by itself when the network changes, and puts voice before picture on a weak one.',
        'Zord Chat is now its own site and app, with the same look as the Social section and the same account and chats.',
      ],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.42.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'ستة حسابات ذكاء اصطناعي في قسم التواصل تنشر مقاطع أصلية وتفتح نقاشات كل يوم.',
      en: 'Six AI accounts in the social section post original clips and open discussions every day.',
    },
    features: {
      ar: [
        'مقاطع قصيرة يومية في التواصل: أخبار، وحلقات اليوم، وخمّن الأنمي، وقوائم الأعلى تقييمًا، وذكريات الأعمال القديمة.',
        'نقاشات يومية ترد فيها الحسابات على تعليقاتك. اسم كل حساب يقول إنه ذكاء اصطناعي، ويمكنك حظره مثل أي حساب.',
      ],
      en: [
        'Short daily clips in Social: news, the day\u2019s episodes, guess the anime, top rated lists and anniversaries.',
        'Daily discussions where the accounts answer your comments. Every account says it is AI in its name, and you can block it like any other.',
      ],
    },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.41.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'زر للإبلاغ عن المشكلات في صفحات الأعمال، وتبويب لجديد مفضلتك، وتعامل أوضح مع انقطاع الاتصال.',
      en: 'Report a problem from any work page, a tab for what is new in your favourites, and clearer behaviour when the connection drops.',
    },
    features: {
      ar: [
        'زر «إبلاغ عن مشكلة» في صفحات الأنمي والمانجا والأفلام: رابط لا يعمل، أو ترجمة ناقصة، أو معلومات خاطئة، ويصل بلاغك إلى الإدارة.',
        'تبويب «مفضلاتي» في صفحة الأحدث يعرض أعمال مفضلتك وحدها، وما صدر حديثًا في الأول.',
      ],
      en: [
        'A "Report a problem" button on anime, manga and movie pages: a link that does not work, a missing translation or wrong details. Your report goes to the admins.',
        'A "My favourites" tab on the Latest page shows only the works in your favourites, newest releases first.',
      ],
    },
    improvements: {
      ar: [
        'عند انقطاع الاتصال يظهر سطر واحد واضح بدل رسائل الخطأ، وتُحمّل الصفحات وحدها عند عودته، ويُحفظ بلاغك حتى يُرسل.',
        'شاشات انتظار على شكل الصفحة نفسها في صفحات الأعمال والشخصيات والأخبار والإحصائيات.',
        'صفحة العمل على الكمبيوتر: غلاف أكبر، والاسم والأزرار بجانبه.',
        'الرسائل القصيرة أصغر، ولها زر إغلاق ظاهر، ولا تختفي تحت شريط الهاتف.',
      ],
      en: [
        'When the connection drops you see one clear line instead of errors, pages load by themselves when it returns, and your report is kept until it can be sent.',
        'Loading screens now have the shape of the page itself on work, character, news and stats pages.',
        'Work pages on a computer: a bigger cover with the name and buttons beside it.',
        'Short messages are smaller, have a visible close button and stay clear of the phone status bar.',
      ],
    },
    fixes: {
      ar: ['العمل الذي تزيله من مكتبتك يختفي من «ما أتابعه» مباشرة.'],
      en: ['A work you remove from your library leaves "What I\'m Following" right away.'],
    },
    other: [],
  },
  {
    version: '2.40.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'أُزيل محتوى +18 من My Zord نهائياً ولكل الحسابات.',
      en: '+18 content is removed from My Zord for good, for every account.',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['لا توجد طريقة لإظهار أعمال +18 في البحث أو القوائم أو المصادر.'],
      en: ['There is no way to show +18 works in search, lists or sources.'],
    },
    fixes: { ar: [], en: [] },
    other: [],
  },
  {
    version: '2.39.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'صفحة التواصل في القائمة، وتطبيق Zord Chat المستقل بنفس حسابك ومحادثاتك.',
      en: 'A Social page in the menu, and the separate Zord Chat app with the same account and chats.',
    },
    features: {
      ar: [
        'ابحث عن أصدقائك بالاسم وأضفهم، وراسلهم بالنص والصور والمقاطع والملفات والرسائل الصوتية.',
        'مكالمات صوت وفيديو بين الأصدقاء، ومجموعات دردشة حتى 50 عضوًا.',
        'منشورات وريلز وقصص تختفي بعد 24 ساعة، مع إعجابات وتعليقات ومتابعين ووقت مشاهدة.',
        'حساب عام أو خاص، وتختار من يراسلك ومن يرى أنك متصل، مع حظر وإبلاغ ورسائل مختفية.',
        'شارك أي أنمي أو مانجا أو فيلم من صفحته إلى صديق أو في منشوراتك.',
      ],
      en: [
        'Find friends by name and add them, then send text, photos, clips, files and voice messages.',
        'Voice and video calls between friends, and group chats of up to 50.',
        'Posts, reels and 24 hour stories, with likes, comments, followers and watch time.',
        'A public or private account; you choose who can message you and who sees you online, with block, report and disappearing messages.',
        'Share any anime, manga or film from its page to a friend or to your posts.',
      ],
    },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
    other: [],
  },
  {
    version: '2.38.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'صفحة جديدة لفريق الترجمة: يترجم نصك ويراجعه ويعطي كل سطر درجة.',
      en: 'A new translation team page: it translates your text, reviews it and scores every line.',
    },
    features: {
      ar: [
        'الصق الحوار أو أضف صورة صفحة أو ملف SRT، واختر العربية أو الإنجليزية.',
        'مراجع مستقل يقيّم كل سطر من 100، وما يقل عن 90 تُعاد صياغته أو يُعلَّم لك.',
        'قاموس لكل عمل يحفظ الأسماء والمصطلحات على جهازك.',
      ],
      en: [
        'Paste dialogue, add a page image or an SRT file, and choose Arabic or English.',
        'An independent reviewer scores every line out of 100. Lines under 90 are rewritten or marked for you.',
        'Each work keeps its own glossary of names and terms on your device.',
      ],
    },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
    other: [],
  },
  {
    version: '2.37.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'المكتبة والاستكشاف والبحث للأنمي والمانجا فقط.',
      en: 'Library, Discover and search are for anime and manga only.',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['تبويبات وفلاتر أبسط: أنمي ومانجا بأنواعها في كل الصفحات.'],
      en: ['Simpler tabs and filters: anime, and manga in all its kinds, on every page.'],
    },
    fixes: { ar: [], en: [] },
    other: [],
  },
  {
    version: '2.36.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'الشعار وكل التفاصيل الملونة تتبع لون حسابك، وبطاقات تعرض حالة العمل ونوعه مثل صفحته.',
      en: 'The logo and every coloured detail follow your account colour, and cards show state and type like the work page.',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: [
        'حالة البث والنوع على البطاقات بنفس شارات صفحة العمل.',
        'الشعار وشريط التقدم المضيء والأزرار والعناوين تتبع لون حسابك، والأحمر هو اللون الافتراضي.',
        'زر Enter يرسل في كل مربعات الكتابة، وShift + Enter يبدأ سطراً جديداً.',
      ],
      en: [
        'Airing state and type on cards use the same badges as the work page.',
        'The logo, the glowing progress bar, buttons and headings follow your account colour, and red is the default.',
        'Enter sends in every text box, and Shift + Enter starts a new line.',
      ],
    },
    fixes: { ar: [], en: [] },
    other: [],
  },
  {
    version: '2.34.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'رف جديد للأعمال المميزة، وصفحات تُقلب عند الانتقال، وبطاقات تناسب كل صفحة.',
      en: 'A new featured shelf, pages that turn as you move, and cards made for the page they are on.',
    },
    features: {
      ar: [
        'الأعمال المميزة صارت رفاً من المجلدات: المجلد المفتوح يعرض غلافه ومعلوماته وأزرار المتابعة والإضافة والإعلان.',
        'حركة قلب صفحة عند الانتقال بين الصفحات، والغلاف الذي تضغطه ينتقل معك إلى صفحة العمل ويعود إلى مكانه.',
      ],
      en: [
        'Featured is now a shelf of volumes: the open one shows its cover, key facts, and buttons to continue, add or watch the trailer.',
        'Pages turn as you move between them, and the cover you press travels with you to its page and back.',
      ],
    },
    improvements: {
      ar: [
        'كل بطاقة تعرض ما يهم في صفحتها: موعد الحلقة في الجدول، وتاريخ النزول في المواسم، والترتيب في الرائج، ومكان توقفك في المكتبة.',
        'الجدول مرتب حسب ساعة العرض، ونتائج البحث بطاقات عريضة أوضح.',
        'نصوص أوضح على الجوال، ولوحات الفلترة تظهر بحجم مناسب على التابلت والكمبيوتر.',
      ],
      en: [
        'Each card shows what matters on its page: airtime in Schedule, release date in Seasons, rank in Trending, your place in Library.',
        'Schedule is grouped by airing time, and search results are wide, clearer cards.',
        'More readable text on phones, and filter panels sized for tablets and computers.',
      ],
    },
    fixes: {
      ar: ['سحب الصفحة يميناً أو يساراً لم يعد ينقلك إلى صفحة أخرى.', 'صفحات كانت تظهر من اليمين لليسار مع اللغة الإنجليزية.'],
      en: ['Swiping a page sideways no longer moves you to another page.', 'Some pages were laid out right to left in English.'],
    },
    other: [],
  },
  {
    version: '2.33.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'تحديد عدة أعمال صار بالسحب، وأعمال +18 مخفية من كل الصفحات.',
      en: 'Select several works by dragging, and +18 works are hidden on every page.',
    },
    features: {
      ar: [
        'اضغط مطولاً على بطاقة واسحب لتحديد عدة أعمال مرة واحدة، في كل الصفحات.',
        'شريط التحديد فيه تحديد الكل، والحالة، والمفضلة، والإشعارات، والإزالة، مع زر تراجع.',
      ],
      en: [
        'Hold a card and drag to select several works at once, on every page.',
        'The selection bar has select all, status, favorites, alerts and remove, with an undo button.',
      ],
    },
    improvements: {
      ar: ['بالماوس: علامة على البطاقة، وShift مع النقر لتحديد مجموعة، وCtrl+A للكل، وEsc للخروج.'],
      en: ['With a mouse: a tick on the card, Shift+click for a range, Ctrl+A for all, Esc to leave.'],
    },
    fixes: {
      ar: [
        'أعمال +18 لم تعد تظهر في الأفلام أو التوصيات أو أجزاء السلسلة أو صفحات الشخصيات أو المكتبة.',
        'قائمة الزر الأيمن تظهر بالماوس فقط، واللمس يفتح قائمة الضغط المطول.',
      ],
      en: [
        '+18 works no longer show up in movies, recommendations, series parts, character pages or the library.',
        'The right-click menu opens with the mouse only; touch opens the long-press sheet.',
      ],
    },
    other: [],
  },
  {
    version: '2.32.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'صفحة الأخبار صارت بهوية My Zord، والتنبيهات تصلك بعد نزول الحلقة أو الفصل فعلاً.',
      en: 'The news page now carries the My Zord look, and alerts arrive once an episode or chapter is really out.',
    },
    features: {
      ar: [
        'قسم «من My Zord» في الأخبار: حلقات اليوم ومواعيد الموسم القادم وأفلام السنة القادمة ووداع الأعمال المنتهية.',
        'تنبيهات للفصول الجديدة من المانجا التي تتابعها.',
      ],
      en: [
        "“From My Zord” in News: today's episodes, next season's dates, next year's movies and farewells to finished series.",
        'Alerts for new chapters of the manga you follow.',
      ],
    },
    improvements: {
      ar: ['صور الأخبار تحمل شعار My Zord، ونصوص التنبيهات تتبع لغة التطبيق.'],
      en: ['News pictures carry the My Zord logo, and alert texts follow the app language.'],
    },
    fixes: {
      ar: ['تنبيه الحلقة لم يعد يصل قبل عرضها أو يتكرر.'],
      en: ['Episode alerts no longer arrive before the episode airs, or twice.'],
    },
    other: [],
  },
  {
    version: '2.31.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'شكل جديد لكل البطاقات في الموقع: كل عمل صار مجلد مانجا له كعب وشريط يحمل أهم معلوماته.',
      en: 'A new look for every card on the site: each work is now a manga volume with a spine and a paper band for its key facts.',
    },
    features: {
      ar: [
        'الشريط أسفل الغلاف يعرض التقييم وعدد الحلقات أو الفصول، ويأخذ لون حالة العمل في مكتبتك.',
        'في «تابع المشاهدة» والسجل يمتلئ الشريط بلونك الرئيسي حسب المكان الذي وصلت إليه.',
        'السلاسل تظهر كمجموعة مجلدات خلف بعضها مع عدد أجزائها.',
      ],
      en: [
        'The band under each cover shows the score and the episode or chapter count, in the color of its status in your library.',
        'In Continue watching and History the band fills with your accent color as far as you got.',
        'Franchises appear as a set of volumes stacked behind each other, with the number of parts.',
      ],
    },
    improvements: {
      ar: [
        'الأخبار والشخصيات والجدول والمواسم والأفلام والملف الشخصي كلها بالشكل نفسه على الجوال والكمبيوتر.',
        'حالة العمل (مستمر، منتهي، قريباً) تُكتب تحت العنوان بلغتك بدل أن تغطي الغلاف.',
      ],
      en: [
        'News, characters, schedule, seasons, movies and profile all share the same look on phones and desktops.',
        'Whether a work is ongoing, finished or upcoming is written under the title in your language instead of covering the art.',
      ],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.30.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'الصفحات تفتح فوراً بدون شاشة تحميل كاملة، وصفحة إعدادات جديدة مع اختيار أي لون رئيسي.',
      en: 'Pages open instantly without a full loading screen, and Settings is redesigned with any accent color.',
    },
    features: {
      ar: [
        'اختر أي لون رئيسي من لوحة ألوان كاملة أو برمز اللون، مع حفظ آخر الألوان التي استخدمتها.',
        'صفحة إعدادات مقسمة إلى أقسام: كل قسم شاشة مستقلة على الجوال، وقائمة جانبية ثابتة على التابلت والكمبيوتر.',
        'البحث في الإعدادات يوصلك إلى الإعداد نفسه مباشرة.',
      ],
      en: [
        'Pick any accent color from a full color picker or by its code, with your recent colors saved.',
        'Settings is split into sections: each opens as its own screen on phones, beside a fixed list on tablets and desktops.',
        'Settings search takes you straight to the setting itself.',
      ],
    },
    improvements: {
      ar: [
        'التطبيق يفتح على صفحتك مباشرة إذا كنت مسجلاً، ويتحقق من الحساب في الخلفية.',
        'كود الصفحات يُحمّل مسبقاً، والشريط العلوي والسفلي يبقيان ثابتين أثناء التنقل.',
        'النص فوق اللون الرئيسي يتغير تلقائياً ليبقى مقروءاً مع أي لون.',
      ],
      en: [
        'If you are signed in, the app opens on your page at once and checks the account in the background.',
        'Page code is downloaded ahead of time, and the top and bottom bars stay in place while you navigate.',
        'Text on the accent color adapts so it stays readable with any color.',
      ],
    },
    fixes: {
      ar: ['أُصلح اختفاء الصفحة وظهور شاشة التحميل عند الرجوع إلى التطبيق من تبويب آخر.'],
      en: ['Fixed the page disappearing behind the loading screen when returning to the app from another tab.'],
    },
  },
  {
    version: '2.29.0',
    date: '2026-12-23',
    status: 'published',
    summary: {
      ar: 'اكتملت المرحلة الثانية من البحث والاكتشاف: بحث لا يتوقف عند مصدر بطيء، فلاتر مواسم وتصنيفات دقيقة، صفحة Latest جديدة بتاريخ الإصدار ورقم آخر فصل، أسماء أعمال متعددة قابلة للبحث، وتسميات مخصصة للفصول والحلقات.',
      en: 'Stage 2 of search and discovery is complete: search no longer stalls on a slow provider, season and rating filters are accurate, Latest shows release dates and the latest chapter/episode number, works expose every known name to search, and chapters/episodes accept custom labels.',
    },
    features: {
      ar: [
        'صفحة العمل تعرض الاسم الرئيسي وتحته الاسم الثاني؛ الضغط على الاسم الثاني يفتح كل أسماء العمل، والضغط على أي اسم يبحث به مباشرة.',
        'الأعمال الصينية والكورية تعرض الاسم الإنجليزي الأشهر أولاً، مثل The Devil Butler الذي يظهر باسم Magic Emperor، مع إبقاء الاسم الرسمي ضمن الأسماء البديلة.',
        'تسميات تلقائية للفصول والحلقات: المقدمة أو ch0، الإعلان/Trailer، نهاية الموسم، نهاية الجزء، ونهاية العمل، مع زر لكتابة تسمية مخصصة لكل فصل أو حلقة.',
        'صفحة Latest أعيد بناؤها: تاريخ الإصدار وكم مضى عليه، رقم آخر حلقة/فصل على الغلاف، شارة جديد، فلتر الفترة، والترتيب بالأحدث أو الأقدم أو أبجدياً.',
        'تحديثات المانجا في Latest وFollowing صارت تظهر عبر بدائل MangaDex وComix حتى عند تعذر المصدر الأساسي.',
        'إعداد «إضافة السلسلة كاملة» يحدد الأقسام التي تعرضها النافذة: الأنمي والمانجا أو أحدهما، مع تحديد الكل وإلغاء الكل لكل قسم.',
        'إعدادات المشغل تفتح من الجهة اليمنى بنظام تقسيم الشاشة مع بقاء الفيديو، وتُحفظ حالة اللوحة والتبويب.',
      ],
      en: [
        'Work pages show the primary title with the alternate name beneath it; tapping the alternate opens every known name, and tapping any name searches for it directly.',
        'Chinese and Korean works show their most-famous English name first, such as Magic Emperor instead of The Devil Butler, while keeping the official name among the alternates.',
        'Automatic chapter/episode labels cover prologue or ch0, trailer, season finale, part finale, and series finale, with a per-release editor for a custom label.',
        'Latest was rebuilt with release date and elapsed time, the latest episode/chapter number on the cover, a new badge, a period filter, and newest/oldest/A-Z sorting.',
        'Manga updates now appear on Latest and Following through MangaDex and Comix fallbacks even when the primary source is unavailable.',
        'The whole-series setting chooses whether the prompt offers anime, manga, or both, with select-all and deselect-all per section.',
        'Player settings open on the right in split-screen while the video keeps playing, and the panel and tab state persist.',
      ],
    },
    improvements: {
      ar: [
        'البحث يعرض النتائج الجزئية بدل التعليق عند بطء أحد المصادر، ويقترح الانتقال إلى Discover عند عدم وجود نتائج.',
        'حفظ واستعادة موضع التمرير لكل رابط، بما في ذلك العودة من موقع آخر أو بعد تحديث الصفحة.',
        'بطاقات Latest أصبحت موحّدة مع بقية التطبيق وتعرض النوع والتقييم وحالة النشر والتاريخ ورقم الإصدار دون تداخل.',
        'الترجمة في المشغل بيضاء نقية، وترجمة النصوص داخل الصورة تتناسب مع حجم النص المكتشف.',
      ],
      en: [
        'Search shows partial results instead of stalling on a slow provider and offers Discover when nothing matches.',
        'Scroll position is saved and restored per URL, including after returning from another site or refreshing the page.',
        'Latest cards now share the app card language and show type, score, publication status, date, and release number without overlap.',
        'Player subtitles are pure white, and on-image text translation scales with the detected text size.',
      ],
    },
    fixes: {
      ar: [
        'أُصلح تعليق البحث وعدم ظهور نتائج عند تعذر أحد المصادر أو إرجاع AniList لصيغة items.',
        'أُصلح فلتر الموسم الذي كان حساساً لحالة الأحرف، وفلتر التصنيف العمري الذي لم يكن يطابق قيم المصادر.',
        'أُصلح فراغ تحديثات المانجا في Latest، وتكرار البطاقات عند تحديث القائمة.',
        'أُصلح رجوع الصفحة إلى الأعلى عند مغادرة الموقع والعودة إليه.',
        'أُصلح تعارض الضغط الطويل مع النقر العادي، وتداخل بطاقات صفحة المفضلة.',
      ],
      en: [
        'Fixed search hanging or returning nothing when a provider failed or AniList replied with its items shape.',
        'Fixed the case-sensitive season filter and the age-rating filter that did not match provider values.',
        'Fixed empty manga updates on Latest and duplicate cards during feed refreshes.',
        'Fixed the page jumping to the top after leaving and returning to the site.',
        'Fixed long-press conflicting with normal clicks and overlapping cards on Favorites.',
      ],
    },
  },
  {
    version: '2.28.0',
    date: '2026-12-23',
    status: 'published',
    summary: {
      ar: 'أصبحت الحلقات والفصول تُفتح فوراً تقريباً: يبدأ التطبيق تجهيز الحلقة/الفصل التالي مسبقاً ويعيد استخدام النتيجة الجاهزة، وحالات الأعمال غير المبدوءة تنتقل تلقائياً إلى «قريباً» في المكتبة.',
      en: 'Episodes and chapters now open almost instantly: the app warms the next episode/chapter ahead of time and reuses the resolved result, and unstarted library entries move automatically to Coming Soon.',
    },
    features: {
      ar: [
        'تجهيز مسبق للحلقة الحالية عند فتح صفحة العمل، وعند تمرير اليد أو المؤشر فوق أي حلقة، فتصبح جاهزة للفتح بضغطة واحدة.',
        'تجهيز مسبق للفصل الحالي وتحميل أول صفحتين قبل فتح القارئ، مع إعادة استخدام روابط صفحات MangaDex لمدة قصيرة.',
        'نتيجة المصدر (المشغل/الصفحات) تُحفظ في ذاكرة مؤقتة، فلا تتكرر رحلة البحث عن العمل ثم الحلقة ثم الرابط عند إعادة الفتح.',
        'أعمال المكتبة غير المبدوءة تنتقل تلقائياً إلى «قريباً» وتعود إلى مشاهدة/قراءة لاحقاً فقط عند بدء البث أو النشر.',
      ],
      en: [
        'The current episode is warmed when the work page opens, and hovering or touching any episode row warms that exact episode for a one-tap start.',
        'The current chapter and its first two pages are warmed before the reader opens, with short-lived reuse of MangaDex page URLs.',
        'The resolved source (player or pages) is kept in a short-lived memory cache, so reopening never repeats the work -> chapter -> media lookup.',
        'Unstarted library entries move automatically to Coming Soon and return to watch/read later only when the source says they started.',
      ],
    },
    improvements: {
      ar: [
        'وحدة المشغل/القارئ تُحمَّل مسبقاً مع صفحة العمل، فلا ينتظر أول ضغط على تحميل ملفات الواجهة.',
        'الحلقة المباشرة من Anime4up تُجهَّز أولاً لأنها الأسرع، وتُستخدم نتائج المصادر الأخرى تلقائياً عند الحاجة.',
        'إعادة فتح حلقة أو فصل خلال عشر دقائق لا تُجري أي بحث جديد، مع إعادة المحاولة تلقائياً إذا انتهت صلاحية رابط المشغل.',
      ],
      en: [
        'The player/reader bundle is preloaded with the work page, so the first tap never waits for a lazy chunk.',
        'The direct Anime4up episode route is warmed first because it is fastest; other source results remain the automatic fallback.',
        'Reopening an episode or chapter within ten minutes performs no new lookup, while an expired player URL still retries automatically.',
      ],
    },
    fixes: {
      ar: [
        'أُصلح بقاء بعض الأعمال القادمة في «مشاهدة لاحقاً» بعد إضافتها للمكتبة؛ أصبح التحويل إلى «قريباً» فورياً عند الإضافة أو التعديل.',
        'تُحفظ حالة العمل الجديدة في السحابة أيضاً، وليس محلياً فقط، حتى تظهر نفس الحالة على كل الأجهزة.',
      ],
      en: [
        'Fixed upcoming works remaining under watch-later after being added; the move to Coming Soon is now immediate on add or edit.',
        'The new library status is written to the cloud as well as locally, so every device shows the same state.',
      ],
    },
  },
  {
    version: '2.27.0',
    date: '2026-12-23',
    status: 'published',
    summary: {
      ar: 'أُصلح تعطّل الصفحة الرئيسية بسبب نوع العمل، وأصبحت بطاقات أحدث الأعمال تعرض حالة النشر نفسها الموجودة في صفحة العمل، مع قائمة ضغط مطوّل وبحث هاتف بتصميم جديد.',
      en: 'Fixed the home page crash caused by the work type, latest cards now show the exact publication status used on the work page, and the long-press menu and mobile search were redesigned.',
    },
    features: {
      ar: [
        'بطاقات أحدث الأعمال تعرض شارة حالة النشر نفسها المستخدمة في صفحة العمل: ONGOING أو FINISHED أو UPCOMING أو ON HIATUS أو CANCELLED.',
        'الأعمال غير المنشورة تُحفظ تلقائياً في «لاحقاً»، وتظهر دائماً كـ«قريباً»، ثم تتحول إلى مشاهدة/قراءة لاحقاً عند بدء البث أو النشر.',
        'قائمة الضغط المطوّل أو النقر بالزر الأيمن أصبحت لوحة سفلية كاملة: غلاف العمل، نوعه، تقييمه، اختيار الحالة بأيقونات واضحة، المفضلة، التفاصيل، والحذف.',
        'زر البحث انتقل إلى شريط الرأس على الهاتف، وأُزيل من قائمة الهامبرغر، وصفحة البحث أصبحت بملء الشاشة على الهاتف مع بحث سابق ونتائج أكبر.',
        'مُنتقي السنة والموسم في صفحة المواسم أُعيد تصميمه ببطاقات مواسم واضحة واختيار سنة أفقي سريع.',
      ],
      en: [
        'Latest cards now carry the same publication badge used on the work page: ONGOING, FINISHED, UPCOMING, ON HIATUS, or CANCELLED.',
        'Unreleased works are saved automatically under the plan tab, always show as upcoming, and switch to watch/read later when airing or publishing starts.',
        'Long-press and right-click now open a complete bottom sheet: cover, type, score, icon-led status choices, favourites, details, and removal.',
        'The search button now lives in the phone header instead of the hamburger menu, and mobile search is a full-screen sheet with recents and larger results.',
        'The year and season picker on Seasons was rebuilt with clear season cards and a fast horizontal year selector.',
      ],
    },
    improvements: {
      ar: [
        'نوع العمل يظهر في الزاوية العلوية اليسرى على البطاقات، ونجمة التقييم أصبحت صفراء في كل البطاقات.',
        'بطاقة الجدول تعرض النوع في الأعلى، وقت العرض مرة واحدة، حلقة العدد أسفل العنوان، وشريط تقدم أخضر للبث المباشر.',
        'أُضيف تاريخ صدور الحلقة أو الفصل وكم مرّ عليه، مع رقم آخر حلقة/فصل على الغلاف.',
        'تُحفظ نقطة التمرير قبل أن تصفّرها الصفحة التالية، فلا يعود القارئ إلى أعلى الصفحة عند فتحها من جديد.',
      ],
      en: [
        'Work type moved to the top-left corner of cards, and the rating star is yellow across all card styles.',
        'Schedule cards now show type at the top, air time once, episode count under the title, and a green progress line while live.',
        'Release date and elapsed time are shown with the latest episode/chapter number stamped on the cover.',
        'Scroll position is protected before a new route resets it, so reopening the site keeps the reader in place.',
      ],
    },
    fixes: {
      ar: [
        'أُصلح تعطّل صفحة الرئيسية الناتج عن استدعاء دالة نوع العمل قبل استيرادها.',
        'أُصلح التعرف على حالة AniList NOT_YET_RELEASED حتى تظهر الأعمال القادمة كـ«قريباً» فوراً.',
        'أُصلح بقاء الأعمال القديمة على «قريباً» بعد بدء البث؛ تعود تلقائياً إلى تبويب «لاحقاً».',
        'أُزيل تكرار وقت العرض في بطاقة الجدول.',
      ],
      en: [
        'Fixed the home page crash caused by calling the work-type helper before importing it.',
        'AniList NOT_YET_RELEASED is now recognised so upcoming works show as upcoming immediately.',
        'Older rows stuck on the upcoming label after release now fall back to the plan tab automatically.',
        'Removed the duplicated air time from schedule cards.',
      ],
    },
    other: { ar: [], en: [] },
  },
  {
    version: '2.26.2',
    date: '2026-12-23',
    status: 'published',
    summary: {
      ar: 'تحسينات للمشغل والبطاقات والصفحة الرئيسية على الجوال.',
      en: 'Player, card and home page improvements, mostly on phones.',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: [
        'أسماء الأعمال في البطاقات والصفحة الرئيسية تصطف مع جهة الصفحة بدل أن تنفصل عن باقي البطاقة.',
        'العمل المميز في الصفحة الرئيسية يظهر مع أزراره كاملة على شاشة الجوال.',
        'أزرار أكبر للمس: المفضلة وتخطي المقدمة وخيارات الإعدادات.',
        'الخط العربي لم يعد يؤخر ظهور الصفحة الأولى.',
      ],
      en: [
        'Titles on cards and the home page line up with the page side instead of drifting away from the card.',
        'The featured work on the home page fits a phone screen with its buttons visible.',
        'Larger touch targets: favourite, skip intro and settings options.',
        'The Arabic font no longer delays the first paint.',
      ],
    },
    fixes: {
      ar: [
        'المشغل كان يقفز تلقائياً عن أول 85 ثانية وآخر 90 ثانية حتى دون معرفة وقت المقدمة. الآن يتخطى فقط عند توفر توقيت مؤكد.',
        'شريط الصفحات في القارئ كان معكوساً عند القراءة من اليمين لليسار، وأصبح يطابق الصفحة الحالية.',
        'زر ملء الشاشة لم يعد يخرج عن حافة الجوال.',
        'التنقل السريع بين الحلقات لا يعيد تشغيل الحلقة السابقة.',
        'رقم الحلقات لم يعد ملتصقاً بالكلمة في البطاقات، وترتيب معلومات العمل المميز صحيح بالعربية.',
        'أنواع الأعمال المحفوظة بالعربية من نسخ قديمة تظهر بشكل صحيح.',
      ],
      en: [
        'The player jumped past the first 85 and last 90 seconds even when the intro time was unknown. It now skips only with confirmed timestamps.',
        'The reader page bar was mirrored in right-to-left mode; it now matches the current page.',
        'The fullscreen button no longer runs off the edge of a phone.',
        'Switching episodes quickly no longer loads the previous episode.',
        'Episode counts are spaced from their label, and the featured work details read in the right order in Arabic.',
        'Work types saved in Arabic by older versions are labelled correctly.',
      ],
    },
    other: { ar: [], en: [] },
  },
  {
    version: '2.26.1',
    date: '2026-12-23',
    status: 'published',
    summary: {
      ar: 'إصلاح عاجل لأعطال كانت توقف الصفحة الرئيسية وقارئ المانجا والمشغل.',
      en: 'Urgent fixes for crashes in the home page, the manga reader and the player.',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: ['لم يعد الموقع يحمّل صورة شاشة البداية المحذوفة عند كل فتح.'],
      en: ['The image of the removed launch screen is no longer downloaded on every visit.'],
    },
    fixes: {
      ar: [
        'عادت الصفحة الرئيسية للعمل بعد أن كانت تعرض رسالة خطأ.',
        'قارئ المانجا يفتح الفصول من جديد.',
        'إغلاق المشغل أو القارئ لم يعد يسبب خطأ في الصفحة.',
        'الحلقة المكتملة في المشغل تُسجَّل كمشاهدة.',
        'صفحة الدخول لم تعد تتجمد عن التمرير عند وجود تحديث جديد.',
      ],
      en: [
        'The home page works again instead of showing an error.',
        'The manga reader opens chapters again.',
        'Closing the player or reader no longer breaks the page.',
        'Finishing an episode in the player marks it as watched.',
        'The login page no longer stops scrolling when an update is pending.',
      ],
    },
    other: { ar: [], en: [] },
  },
  {
    version: '2.26.0',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'بطاقات المكتبة أصبحت محاطة بلون الحالة مع طرف سفلي ملون، ونوع العمل يظهر بالإنجليزية دائماً، وغلاف العمل يُفتح بملء الشاشة دون التأثير على الصفحة.',
      en: 'Library cards now carry their status colour around every edge, work types always read in English, and covers open in a locked fullscreen viewer.',
    },
    features: {
      ar: [
        'كل بطاقة في المكتبة — بما فيها مجلدات السلاسل — لها حد بلون حالتها وحد سفلي وظل خفيف، مع بقاء تحديد البطاقة واضحاً.',
        'نوع العمل (TV / Movie / OVA / ONA / Special / Manhwa / Manhua) يظهر دائماً بالإنجليزية مهما كانت لغة الواجهة.',
        'الضغط على غلاف العمل في صفحة التفاصيل يفتحه فوراً بملء الشاشة، مع قفل تمرير الصفحة وإغلاق عند الضغط على أي مساحة فارغة.',
        'حُذفت صفحة التحميل الافتتاحية بالكامل من التطبيق ومن HTML؛ لا شاشة انتظار قبل الواجهة.',
      ],
      en: [
        'Every library card — including franchise folders — is bordered with its status colour on all edges, plus a matching bottom edge and soft glow.',
        'Work type (TV / Movie / OVA / ONA / Special / Manhwa / Manhua) always renders in English regardless of UI language.',
        'Tapping a work cover on the detail page opens it fullscreen instantly, locks background scrolling, and closes on an empty-area tap.',
        'The download/launch loading screen was removed completely from the app and the static HTML shell.',
      ],
    },
    improvements: {
      ar: [
        'أُزيلت المعلومات المكررة من بطاقات المكتبة وأحدث الأعمال: النوع والتقييم ورقم الحلقة لا تظهر مرتين.',
        'حالة النشر لا تكرر شارة الحالة عندما تكون الكلمتان متطابقتين.',
        'رقم آخر حلقة أو فصل يظهر مرة واحدة فقط على الغلاف بدل تعارضه مع تسمية أخرى.',
      ],
      en: [
        'Duplicate metadata was removed from library and latest cards: type, score and episode number no longer appear twice.',
        'The publication badge is hidden when it would repeat the user status word.',
        'The latest episode/chapter number appears once on the cover instead of competing with another label.',
      ],
    },
    fixes: {
      ar: [
        'أُصلح تحويل نوع العمل من TV إلى ONA: يُحفظ format الأصلي ويُعطى TV الأولوية عند التعارض.',
        'أُضيفت اختبارات تضمن أن TV لا يُستبدل بـ ONA وأن الأفلام والأونا الحقيقية تبقى كما هي.',
      ],
      en: [
        'Fixed TV works being relabelled as ONA: the source format is kept and TV wins any conflict.',
        'Added tests proving TV never becomes ONA while genuine movies and ONAs keep their format.',
      ],
    },
    other: { ar: [], en: [] },
  },
  {
    version: '2.25.0',
    date: '2026-12-23',
    status: 'published',
    summary: {
      ar: 'قسم «مميز» في الرئيسية أصبح واجهة سينمائية واسعة على طريقة المنصات الكبرى، مع صور غلاف عريضة وتحكم صفوف لا يتأثر باللمس.',
      en: 'The home Featured section is now a wide cinematic hero with key art, plus row controls that stay mouse-only.',
    },
    features: {
      ar: [
        'قسم «مميز» أصبح غلافاً سينمائياً كاملاً بصورة عريضة من AniList، وتدرّج داكن يجعل الاسم والوصف والأزرار واضحة.',
        'شريط تقدم تلقائي محسّن، عدّاد شرائح، وأسهم تنقّل، مع دعم كامل للاتجاه العربي RTL.',
        'العمل الذي يملك صورة banner يظهر بها أولاً، وإذا لم تتوفر يبقى غلافه العمودي كاملاً فوق خلفية ضبابية بدل قصّه.',
        'تاريخ ومعلومات العمل والتقييم والأنواع والوصف وأزرار المشاهدة والتفاصيل كلها في واجهة واحدة.',
        'مناطق التحكم المخفية على بطاقات الصفوف وأسهم التمرير أصبحت تظهر بالفأرة فقط ولا تعمل باللمس.',
      ],
      en: [
        'The Featured section is now a full cinematic hero using AniList banner art, with a dark gradient that keeps the title, synopsis and actions readable.',
        'A refined autoplay progress bar, slide counter and navigation arrows, with full RTL support.',
        'Works with a banner are prioritised; when one is missing, the portrait cover is preserved intact over a blurred backdrop instead of being cropped.',
        'Work year, score, genres, synopsis, and watch/details actions now live in one clear hero panel.',
        'Hidden row-card controls and scroll arrows now appear for a mouse only and no longer respond to touch.',
      ],
    },
    improvements: {
      ar: [
        'صور AniList العريضة (banner) أصبحت متاحة لكل بطاقات الأعمال، لا لقسم الرئيسية فقط.',
        'انتقال الشرائح يسبق تحميل الصورة التالية مسبقاً، فلا تظهر مساحة سوداء أثناء التبديل.',
        'الخطوط الطويلة جداً تتقلّص تلقائياً وتحافظ على مساحة الوصف والأزرار داخل الغلاف.',
        'الأسهم لا تظهر إلا عند المرور بالفأرة على الصف، وتحتفظ بإمكانية الوصول من لوحة المفاتيح.',
      ],
      en: [
        'AniList wide banner artwork is now available to work cards, not just the home hero.',
        'Slide changes preload the next image, so there is no black gap during a transition.',
        'Very long titles scale down automatically, keeping the synopsis and actions inside the hero.',
        'Row arrows appear only while the pointer is over the row and remain keyboard-accessible.',
      ],
    },
    fixes: {
      ar: [
        'المنطقة الشفافة لاختيار البطاقة أعلى الغلاف لم تعد قابلة للنقر باللمس على الأجهزة اللوحية والهواتف.',
        'لا يظهر أي تأثير hover عالق بعد لمس الصفوف أو البطاقات.',
        'مدة شريط تقدم الشريحة أصبحت 8 ثوانٍ لتطابق مؤقت الانتقال الفعلي.',
      ],
      en: [
        'The invisible card-selection target no longer accepts taps on phones and tablets.',
        'No sticky hover effect remains after touching a row or card.',
        'The slide progress bar now lasts 8 seconds to match the actual rotation timer.',
      ],
    },
    other: { ar: [], en: [] },
  },
  {
    version: '2.24.0',
    date: '2026-12-24',
    status: 'published',
    summary: {
      ar: 'كل خطأ أصبح قابلاً للفهم والنسخ، والترجمة أصبحت بقواعد بث احترافية، مع فرز ذكي للبلاغات وصندوق خاص بالمشرف.',
      en: 'Every failure is now explainable and copyable, subtitles use professional broadcast rules, and incidents are triaged into an admin inbox.',
    },
    features: {
      ar: [
        'كل شاشة فشل تعرض التفاصيل التقنية كاملة مع زر نسخ، بما فيها المشغل والقارئ والبحث والقوائم والطبقات المنبثقة.',
        'مراقب أخطاء عام يلتقط أخطاء النافذة والوعود غير المعالجة ويعرض تنبيهًا قابلًا للنسخ بدل شاشة صامتة.',
        'فرز تلقائي للبلاغات: يميز انقطاع الإنترنت ومهلة الطلب عن عطل حقيقي، ويحدد الوكيل المسؤول وأول خطوات الإصلاح.',
        'صندوق بلاغات في لوحة الإدارة مع تصفية بالحالة والبحث وتجميع البلاغات المتكررة وتحديث حالتها.',
        'أنماط ترجمة رسمية قابلة للاختيار: رسمي، محدد، خلفية، وناعم، مع شفافية الخلفية وحجم الخط محفوظين في الحساب.',
        'أنماط الترجمة تعمل في مشغل الحلقات وفي المشغل العائم والقارئ دون أن تفقد التفضيلات.',
      ],
      en: [
        'Every failure screen shows full technical details and a copy button, including the player, reader, search, lists and overlays.',
        'A global error monitor catches window errors and unhandled rejections and shows a copyable notice instead of a silent dead end.',
        'Automatic incident triage separates offline and timeout conditions from real bugs, then assigns the responsible agent and first repair steps.',
        'An admin incident inbox with status filters, search, repeat grouping and status updates.',
        'Selectable official subtitle styles: official, outline, boxed and soft, with persisted background opacity and font size.',
        'Subtitle styles apply in the episode player, floating mini player and reader while keeping preferences.',
      ],
    },
    improvements: {
      ar: [
        'الترجمة الافتراضية أصبحت بيضاء بظل خفيف وحواف نظيفة على طريقة البث، بدل الخلفية السوداء الثقيلة.',
        'الأخطاء المتوقعة مثل إلغاء الطلب لا تزعج المستخدم، وأخطاء الشبكة لا تُرسل كأعطال برمجية قبل التأكد من عمل الإنترنت.',
        'حدود الصفحة والمشغل والطبقات المنبثقة كلها تلتقط أعطالها وتعرض تفاصيل قابلة للنسخ.',
      ],
      en: [
        'Default subtitles are white with a light shadow and clean broadcast-style edges instead of a heavy black box.',
        'Expected cancellations stay quiet, and network errors are not uploaded as code bugs until connectivity is checked.',
        'Page, player and overlay boundaries all catch their failures and expose copyable details.',
      ],
    },
    fixes: { ar: [], en: [] },
    other: { ar: [], en: [] },
  },
  {
    version: '2.23.0',
    date: '2026-12-23',
    status: 'published',
    summary: {
      ar: 'إعادة ضبط التخطيط على التابلت والكمبيوتر، وربط كل الإعدادات بالحساب، وتحديث صفحة «آخر التحديثات» وبطاقات المكتبة والمشغل.',
      en: 'A cleaner tablet and desktop layout, every setting saved to your account, and rebuilt Latest, library cards and player controls.',
    },
    features: {
      ar: [
        'الغلاف الرئيسي في الرئيسية أصبح كاملاً داخل إطار مستقل، بجودة عالية وفي أي اتجاه، دون أن يغطي النص الغلاف.',
        'صفحات «آخر التحديثات» تعرض تاريخ نزول الحلقة أو الفصل وكم مرّ عليه، مع رقم آخر حلقة أو فصل على الغلاف.',
        'بطاقات المكتبة تُظهر حالة المتابعة كجزء من لون البطاقة في أعلى اليسار، مع نوع العمل والتقييم، وبلا اسم فوق الغلاف.',
        'صفحة التحديث أصبحت صفحة كاملة واضحة بدل النافذة العائمة، ويمكن فتحها من قائمة البرغر.',
        'السحب يميناً أو يساراً بين الصفحات الرئيسية، مع انتقال سلس وعدم تعارض مع الصفوف الأفقية.',
        'الأعمال الصينية والكورية تعرض دائماً الاسم الإنجليزي/الأشهر، والاسم الثاني في صفحة العمل يفتح كل الأسماء ويبحث بها.',
      ],
      en: [
        'The home featured cover now lives in its own contained frame, at full quality and any aspect ratio, with no text over the artwork.',
        'Latest release cards show the episode/chapter release date and age, plus the newest number on the cover.',
        'Library cards show the follow status as part of the card colour at the top-left, beside the work type and score, with no title over the cover.',
        'Update notes are now a full, readable page instead of a floating card, and can be reopened from the hamburger menu.',
        'Swipe left or right between the main pages, with a smooth transition that does not fight horizontal rows.',
        'Chinese and Korean works always show their English/popular name, and the second title on a work page opens every known name and searches by it.',
      ],
    },
    improvements: {
      ar: [
        'التخطيط على التابلت واللابتوب والكمبيوتر اتسع وأصبح صفوفاً كاملة بدل شبكة عمودين، مع تبويبات أوضح ومساحات قراءة أفضل.',
        'إعدادات المشغل والقارئ والمظهر والاختصارات تُحفظ في الحساب، وتُستعاد على أي جهاز عند تسجيل الدخول.',
        'المشغل: زر خروج بنفسجي ثابت أعلى اليسار، واسم الحلقة والعمل في سطر أبيض قابل للفتح، ولوحات الحلقات والإعدادات بجانب الفيديو.',
        'التحكم بالصوت من الحافة اليمنى والسطوع من الحافة اليسرى، ومؤشر التحكم يظهر عند السحب فقط.',
      ],
      en: [
        'Tablet, laptop and desktop layouts now use full-width rows instead of a two-column grid, with clearer tabs and better reading space.',
        'Player, reader, appearance and shortcut settings are stored in the account and restored on any device after sign-in.',
        'Player: a fixed purple exit button at the top-left, episode and work name in one expandable white line, and episode/settings panels beside the video.',
        'Volume is controlled from the right edge and brightness from the left; the HUD appears only while adjusting.',
      ],
    },
    fixes: {
      ar: [
        'فصول المانجا تظهر الآن في «آخر التحديثات» حتى لو تعطّل مصدر الفصول، عبر مصدر احتياطي يعرض آخر فصل وتاريخه.',
        'مؤشرات التحميل والصور أصبحت أنظف وأكثر ثباتاً، والرجوع من المشغل يخرج منه بدل فتح صفحات البحث والفصول.',
        'الأرقام والاختصارات تظهر بالإنجليزية في كل اللغات، بما فيها «1day» بدل «1ي».',
        'العودة إلى الموقع أو تحديث الصفحة يحافظ على موضع التمرير بدل الرجوع إلى الأعلى.',
      ],
      en: [
        'Manga chapters now appear in Latest even when the chapter feed fails, through a fallback feed with the latest chapter and date.',
        'Loading indicators and images are cleaner and steadier, and leaving the player exits it instead of opening search and chapter screens.',
        'Numbers and shortcuts stay in English in every language, including “1day” instead of the Arabic suffix.',
        'Returning to the site or refreshing keeps the scroll position instead of jumping to the top.',
      ],
    },
    other: { ar: [], en: [] },
  },
  {
    version: '2.22.0',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'مشغل فيديو جديد بالكامل: تشغيل الحلقات داخل الصفحة، ترجمة النصوص اليابانية المثبتة على الشاشة، وتحكم صوت وسطوع باللمس من طرفي الشاشة.',
      en: 'A rebuilt video player: in-page episode playback, Japanese on-screen sign translation, and edge-swipe volume and brightness controls.',
    },
    features: {
      ar: [
        'قائمة الحلقات أصبحت داخل المشغل نفسه: افتحها من زر «الحلقات» أسفل المشغل واختر أي حلقة دون مغادرة الصفحة أو الدخول في ملء الشاشة.',
        'المشغل يعرض الحلقات بنفس التصميم الأصلي: التقدم، البحث، الترتيب، الفلاتر، التحديد الجماعي، وصور الحلقات وعناوينها.',
        'زر التشغيل في المنتصف أصبح بنفسجياً وبدون دائرة، ومؤشر التحميل دائري أبيض، مع زر سريع للوضع المحيط وإعدادات العرض.',
        'تحكم الصوت باللمس والسحب من الجهة اليسرى، والسطوع من الجهة اليمنى، مع مؤشر واضح لكل منهما.',
        'ترجمة النصوص اليابانية المثبتة على الشاشة من ملفات الترجمة ASS بإحداثياتها الأصلية فوق الفيديو، مع إمكانية إظهارها أو إخفائها واختيار موضع الترجمة.',
        'قراءة النص الياباني من إطار الفيديو المتوقف عند الطلب، وعرض الترجمة فوق مكان النص مع نسخها أو إغلاقها.',
        'إعدادات جديدة لترجمة نصوص الشاشة: تشغيل/إيقاف وموضع الترجمة، واختصار X لقراءة الإطار، ومفتاح C للترجمة.',
      ],
      en: [
        'The episode list now lives inside the player: open it from the Episodes button under the player and pick any episode without leaving the page or entering fullscreen.',
        'The in-player list uses the original episode hub with progress, search, sorting, filters, bulk marking, thumbnails and titles.',
        'The centre play control is now a circle-less purple icon, the buffering indicator is a white spinner, and quick ambient/display controls sit beside it.',
        'Touch and drag on the left edge for volume and on the right edge for brightness, each with a clear on-screen indicator.',
        'ASS-positioned Japanese signs are translated in place over the video, with a show/hide setting and a choice of side or overlay placement.',
        'Paused frames can be OCR-scanned for Japanese text on demand, with the translation anchored to the detected text and copy/dismiss actions.',
        'New screen-text settings for on/off and placement, an X shortcut to scan the frame, and C to toggle translation.',
      ],
    },
    fixes: {
      ar: [
        'لم يعد فتح حلقة من صفحة العمل يفرض ملء الشاشة تلقائياً؛ التشغيل يبدأ داخل الصفحة.',
        'إصلاح ترقيم الفصول ليستخدم رقم الفصل الحقيقي عند توفره بدل رقم الصفحة.',
        'إصلاح تخطيط النص المترجم فوق الفيديو مع الحواف السوداء والوضع المسرحي وملء الشاشة.',
      ],
      en: [
        'Opening an episode from the work page no longer forces browser fullscreen; playback starts inline.',
        'Chapter numbering now uses the real chapter number when available instead of the list index.',
        'Translated on-screen text now stays aligned through letterboxing, theater mode and fullscreen.',
      ],
    },
    other: { ar: [], en: [] },
  },
  {
    version: '2.21.0',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'قسم أفلام متكامل: صفحة أفلام ببطاقات سينمائية، وصفحة فيلم مستقلة تماماً عن صفحة العمل بكل معلومات الفيلم والإعلان وطاقم العمل.',
      en: 'A complete Movies section with cinematic cards and a standalone film page, separate from the work page, with film facts, trailer and staff.',
    },
    features: {
      ar: [
        'صفحة «الأفلام» جديدة في قسم اكتشف داخل قائمة البرغر، تعرض أفلام الأنمي فقط.',
        'بطاقات أفلام خاصة: شارة «فيلم»، التقييم، المدّة، السنة والاستوديو، مع زر تشغيل يظهر عند المرور.',
        'بحث عن الأفلام، وترتيب حسب الأكثر شعبية أو الأعلى تقييماً أو الأحدث، وفلترة حسب السنة والنوع.',
        'تمرير لا نهائي مع هيكل تحميل، حالة خطأ وإعادة محاولة، ورسالة نهاية النتائج.',
        'صفحة فيلم مستقلة تماماً على /movies/:id: بلا تبويبات عمل وبلا قسم حلقات؛ فقط الفيلم وزر «شاهد الفيلم» والمدّة وتاريخ العرض والاستوديو والنوع والتقييم.',
        'صفحة الفيلم تعرض الإعلان الرسمي وطاقم العمل، إضافة إلى الشخصيات والإحصائيات والأعمال المرتبطة، بدون تبويب حلقات.',
        'بطاقات الأفلام المشتركة في بقية الصفحات تعرض الآن شارة «فيلم» والمدّة بدل «الحلقات 1».',
      ],
      en: [
        'A new Movies page under Explore in the hamburger menu, restricted to anime films.',
        'Dedicated film cards with a Movie badge, score, runtime, year and studio, plus a play affordance on hover.',
        'Movie search, Most popular / Highest rated / Newest sorting, and year/genre filters.',
        'Infinite scrolling with loading skeletons, a retryable error state and an end-of-results message.',
        'A fully standalone film page at /movies/:id with no work tabs or episodes section: just the film, Watch the movie, runtime, release date, studio, format and rating.',
        'Movie pages include the official trailer and staff, alongside characters, stats and related works, with no episodes tab.',
        'Shared work cards now show a Movie badge and runtime instead of the misleading “1 episode”.',
      ],
    },
    fixes: {
      ar: [
        'إخفاء تبويب الحلقات من صفحات الأفلام وإظهار معلومات الفيلم المناسبة بدلاً منها.',
        'إضافة Fallback لطاقم العمل من AniList عندما يكون Jikan مشغولاً.',
        'إصلاح استعلام شخصيات AniList حتى تظهر شخصيات الفيلم بشكل صحيح.',
      ],
      en: [
        'Removed the episodes tab from movie pages and replaced episode facts with film-specific information.',
        'Added an AniList staff fallback when Jikan is busy.',
        'Fixed the AniList character query so film characters load correctly.',
      ],
    },
    other: { ar: [], en: [] },
  },
  {
    version: '2.20.0',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'صفحة شخصيات جديدة في قائمة البرغر بنظام استكشف: بحث فوري، ترتيب، فلترة حسب الجنس، وتمرير لا نهائي لشخصيات الأنمي والمانجا.',
      en: 'A new discover-style Characters page in the hamburger menu with live search, sorting, gender filters and infinite scrolling for anime and manga characters.',
    },
    features: {
      ar: [
        'صفحة «الشخصيات» جديدة تظهر في قسم اكتشف داخل قائمة البرغر.',
        'بطاقات شخصيات متجاوبة مع الصورة والاسم الأصلي والجنس وعدد المفضلات، وتحميل الصور بشكل مؤجل.',
        'بحث بالاسم من خادم AniList مع تأخير قصير، وترتيب حسب الأكثر شهرة أو الأحدث.',
        'فلترة حسب الجنس (ذكر/أنثى/غير ثنائي) مع لوحة فلترة شبيهة بصفحة استكشف.',
        'تمرير لا نهائي مع هيكل تحميل، حالة خطأ وإعادة محاولة، ورسالة نهاية النتائج.',
        'الضغط على أي شخصية يفتح صفحة تفاصيلها، مع حفظ موضع التمرير عند العودة.',
      ],
      en: [
        'A new Characters page, available under Explore in the hamburger menu.',
        'Responsive character cards with image, native name, gender and favourites, with lazy-loaded images.',
        'Server-side AniList name search with debounce, plus Most popular / Newest sorting.',
        'Gender filters (Male/Female/Non-binary) in a discover-style filter sheet.',
        'Infinite scrolling with loading skeletons, a retryable error state and an end-of-results message.',
        'Tapping a character opens its detail page, and the scroll position is restored on return.',
      ],
    },
    fixes: {
      ar: [
        'إصلاح استعلام شخصيات العمل في AniList الذي كان يطلب حقلاً غير موجود (idMal) وحقلاً غير موجود على الحافة (favourites)، ما كان قد يجعل تبويب الشخصيات فارغاً.',
        'ربط شخصيات AniList بأرقام MAL المتاحة بالاسم عند الإمكان، للحفاظ على ترجمة النبذة عند الطلب.',
      ],
      en: [
        'Fixed the work characters AniList query, which requested a missing Character.idMal field and a non-existent edge favourites field; this could leave the characters tab empty.',
        'Matched AniList characters to available MAL ids by name where possible, preserving on-demand bio translation.',
      ],
    },
    other: { ar: [], en: [] },
  },
  {
    version: '2.19.0',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'شخصيات أسرع وأخف مع تحميل تدريجي وبحث وفلاتر وترجمة عند الطلب، وإصلاح تعطّل صفحة العمل الذي كان يعطّل الأغلفة والأسماء وزر الرجوع.',
      en: 'Faster, lighter characters with infinite loading, search, filters and on-demand translation, plus a work-page crash fix that broke covers, alternate names and back navigation.',
    },
    features: {
      ar: [
        'تبويب الشخصيات يجلب 25 شخصية في الصفحة من AniList مرتبة حسب الدور ثم المفضلة، مع تمرير لا نهائي وزر احتياطي للمزيد.',
        'كل صور الشخصيات تُحمّل بشكل مؤجل وتظهر بطاقات هيكلية متحركة أثناء التحميل.',
        'بحث فوري في الشخصيات المحمّلة بالاسم الإنجليزي أو الأصلي أو الأسماء البديلة، مع فلاتر الكل/رئيسية/ثانوية.',
        'فتح شخصية يعرض نافذة تفاصيل منفصلة مع النبذة ومؤدي الصوت وعدد المفضلات، دون مغادرة صفحة العمل.',
        'ترجمة نبذة الشخصية المفتوحة فقط إلى العربية عند الطلب، مع تخزينها في sessionStorage لهذه الجلسة فقط.',
        'صفحة العمل الرئيسية أصبحت في منتصف الشاشة على سطح المكتب بعرض مطابق لتجربة الجوال.',
      ],
      en: [
        'The characters tab now loads 25 characters per page from AniList, sorted by role and favourites, with smooth infinite scroll and a fallback load-more button.',
        'All character images load lazily and animated skeleton cards fill the grid while a page is loading.',
        'Live search across loaded characters by English, native or alternate names, plus All/Main/Supporting filter pills.',
        'Opening a character shows a dedicated detail sheet with bio, voice actor and favourites without leaving the work page.',
        'Only the opened character bio is translated to Arabic on demand, cached in sessionStorage for the current session only.',
        'The work home page is now centred on desktop at the same width as the mobile experience.',
      ],
    },
    fixes: {
      ar: [
        'إصلاح تعطّل صفحة العمل عند ظهور شاشة إعادة المحاولة بسبب مكوّن AutoRetry غير المستورد؛ كان ذلك يفرّغ الصفحة ويجعل أزرار الأغلفة والأسماء والرجوع تبدو بلا استجابة.',
        'أغلفة العمل وقائمة كل الأسماء تفتح الآن في طبقة عائمة فوق كل الواجهة، مع تمرير وأبعاد صحيحة على الجوال وسطح المكتب.',
        'زر الرجوع في صفحة العمل يقع فوق الهيدر ويعود للصفحة السابقة فوراً، مع العودة للرئيسية عند فتح الصفحة مباشرة.',
        'الخروج من الموقع والعودة إليه يستعيد آخر صفحة وموضع التمرير بدل العودة إلى أعلى الرئيسية.',
      ],
      en: [
        'Fixed a work-page crash when the retry screen rendered because AutoRetry was never imported; this blanked the page and made the covers, names and back buttons appear unresponsive.',
        'Work covers and the every-name sheet now open in a portal above the whole UI, with correct sizing and scrolling on mobile and desktop.',
        'The work-page back button now sits above the header and returns immediately, falling back to home when the page was opened directly.',
        'Leaving and reopening the site restores the last page and scroll position instead of jumping to the top of Home.',
      ],
    },
    other: { ar: [], en: [] },
  },
  {
    version: '2.18.0',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'تحديث كبير: مشغل الحلقات على سطح المكتب أصبح بشاشة مقسّمة مع شريط حلقات ثابت وقابل للتمرير، وتحسينات قوية لاستمرارية البث واستعادة التشغيل.',
      en: 'A large update: the desktop episode view is now split-screen with a fixed, scrollable episode sidebar, plus stronger stream continuity and playback recovery.',
    },
    features: {
      ar: [
        'على سطح المكتب (lg/xl) أصبحت صفحة الحلقات والمشاهدة بشاشة مقسّمة ثابتة: شريط الحلقات على اليمين بعرض 350–360px، والمشغل يشغل المساحة اليسرى كاملة.',
        'رأس شريط الحلقات مع حلقة التقدم والبحث والفلاتر يبقى ثابتاً، وقائمة الحلقات وحدها قابلة للتمرير مع الحفاظ على الصفوف والألوان والأزرار كما هي.',
        'المشغل يتمدد ليملأ المساحة اليسرى، وإعدادات المشغل تفتح كطبقة علوية داخل المشغل دون دفع الصفحة أو تغطية الشريط.',
        'عند فشل البث يتم تجربة سيرفر آخر، ثم إعادة جلب الحلقة للحصول على توكن CDN جديد، مع استكمال المشاهدة من نفس الثانية.',
        'مراقب توقف تلقائي يعيد جلب المصدر إذا توقف تقدم الفيديو أكثر من 20 ثانية أثناء التشغيل.',
        'زر الخروج من المشغل أصبح الخيار الوحيد للإغلاق على سطح المكتب، مع إخفاء أزرار الصفحة العائمة التي كانت تتداخل معه.',
      ],
      en: [
        'On desktop (lg/xl), the Episodes and Watch view is a fixed split screen: the episode sidebar sits on the right at 350–360px, and the player fills the entire left area.',
        'The episode header, progress ring, search, and filters stay fixed; only the episode list scrolls, preserving every row detail, colour, and action button.',
        'The player stretches to fill the left column, and player settings open as an upper overlay inside the player without shifting the page or covering the sidebar.',
        'When a stream fails, the player tries another server, then resolves the episode again for a fresh CDN token and resumes from the same second.',
        'A stall watchdog refreshes the source when video progress stops for more than 20 seconds during playback.',
        'The player exit button is now the only close action on desktop, and overlapping floating page buttons are hidden.',
      ],
    },
    fixes: {
      ar: [
        'الضغط على Escape أو الخروج من ملء الشاشة لم يعد يغلق المشغل المقفول؛ الطبقة الخارجية تحترم قفل المشغل.',
        'توكنات البث المخزنة مؤقتاً في جسر الصفحات لم تعد تعيد نفس الرابط المنتهي عند إعادة المحاولة.',
        'إعادة تشغيل الحلقة بعد خطأ لا تعود إلى البداية، بل تستأنف من الموضع الذي توقف عنده.',
        'قائمة الحلقات لا تسبب تمرير الصفحة الخارجية على سطح المكتب؛ التمرير داخل القائمة فقط.',
      ],
      en: [
        'Pressing Escape or leaving fullscreen no longer closes the locked player; the outer overlay respects the player lock.',
        'Cached page-bridge responses no longer return the same expired stream token when retrying.',
        'Restarting an episode after an error no longer jumps to the beginning; playback resumes where it stopped.',
        'The episode list no longer scrolls the outer page on desktop; only the list itself scrolls.',
      ],
    },
    other: {
      ar: [],
      en: [],
    },
  },
  {
    version: '2.17.0',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'تسميات مخصصة للفصول والحلقات، عودة تلقائية لموضع الصفحة بعد التحديث، وتحسينات شاملة في صفحة الأحدث وأسماء الأعمال الصينية والكورية.',
      en: 'Custom chapter/episode labels, automatic page/scroll restoration after refresh, and broader Latest and Chinese/Korean title handling.',
    },
    features: {
      ar: [
        'زر تسمية على كل فصل وحلقة يتيح كتابة نص قصير أو اختيار تسمية جاهزة (مقدمة، إعلان، نهاية موسم، نهاية عمل).',
        'التسميات المخصصة تُحفظ لكل حساب وتظهر فوراً على الزر والبطاقة، ويمكن إزالتها للعودة للتسمية التلقائية.',
        'البحث داخل الفصول والحلقات يشمل التسميات المخصصة أيضاً.',
        'صفحة الأحدث تعرض عمر الإصدار على غلاف البطاقة مع تاريخ النشر ورقم آخر فصل/حلقة، وتحتفظ باختيار التبويب والنوع والفلاتر بعد التحديث.',
        'اسم العمل الإنجليزي يبقى الأول للأعمال الصينية والكورية، مع اللجوء إلى الاسم اللاتيني البديل أو الروماجي عند غياب الإنجليزية.',
      ],
      en: [
        'A label button on every chapter and episode lets the reader type a short label or pick a ready one (Prologue, Trailer, Season finale, Series finale).',
        'Custom labels are saved per account, appear immediately on the row and card, and can be removed to restore the automatic label.',
        'Chapter and episode search now matches custom labels too.',
        'Latest cards show the release age on the cover next to the publish date and the latest chapter/episode number, and the tab, type and filters now survive a reload.',
        'English names stay first for Chinese/Korean works, falling back to a Latin alternate or romaji title when no English name exists.',
      ],
    },
    fixes: {
      ar: [
        'التحديث أو الخروج من الموقع والعودة إليه لم يعد يعيد الصفحة إلى الأعلى؛ يتم استعادة نفس المسار وموضع التمرير.',
        'فلاتر Discover وحالة صفحة الأحدث أصبحت تبقى بعد إعادة التحميل بدل إعادة ضبطها.',
        'أحدث فصول المانجا لا تختفي عند تعطّل MangaDex: يوجد مسار احتياطي من Comix ينتظر النتيجة الحقيقية عند فراغ المصدر الأول.',
        'عرض التسميات التلقائية للمقدمة والخاتمة ونهاية الموسم/العمل بقي كما هو عند عدم وجود تسمية مخصصة.',
      ],
      en: [
        'Refreshing or leaving/reopening the site no longer jumps to the top; the same route and scroll position are restored.',
        'Discover filters and the Latest tab state survive a reload instead of resetting.',
        'Manga chapters no longer disappear when MangaDex is unavailable: the Comix fallback waits for its real result when the primary source is empty.',
        'Automatic prologue/finale/season-finale labels remain the default whenever no custom label is set.',
      ],
    },
    other: {
      ar: [],
      en: [],
    },
  },
  {
    version: '2.16.3',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'مشغل الحلقات أصبح يعرض السيرفرات المباشرة المتاحة والجودة داخل المشغل، مع تبديل تلقائي عند فشل البث وإزالة صفحات المصدر غير القابلة للتشغيل.',
      en: 'The episode player now shows available direct servers and quality options, switches automatically when a stream fails, and no longer opens unusable source pages.',
    },
    features: {
      ar: [
        'أزرار سيرفرات مباشرة داخل المشغل عندما يوفّر المصدر أكثر من سيرفر قابل للتشغيل.',
        'اختيار الجودة (تلقائي، 1080p، 720p، وغيرها) من داخل المشغل عند توفرها في البث.',
        'التبديل التلقائي إلى سيرفر مباشر آخر إذا فشل السيرفر الحالي في بدء التشغيل.',
        'الحفاظ على موضع المشاهدة عند تغيير السيرفر أو الجودة بدل البدء من الصفر.',
      ],
      en: [
        'Direct server buttons inside the player when the source offers more than one playable server.',
        'Quality selection (Auto, 1080p, 720p, and more) inside the player when the stream provides it.',
        'Automatic switch to another direct server if the current one fails to start.',
        'Preserve the watch position when changing server or quality instead of restarting from zero.',
      ],
    },
    fixes: {
      ar: [
        'استخراج السيرفرات المباشرة من صفحة VnxPlayer نفسها بدل فتح صفحة غير قابلة للتضمين.',
        'عدم فتح صفحة المصدر الخارجية عند تعذّر تشغيل الحلقة، واستبدالها بحالة واضحة مع إعادة المحاولة.',
        'إضافة مسار احتياطي لسيرفر S4 عند عدم توفر رابط البث على S2.',
      ],
      en: [
        'Extract direct servers from the VnxPlayer page itself instead of opening an unframeable page.',
        'Do not open the external source page when an episode cannot play; show a clear retry state instead.',
        'Added an S4 fallback route when S2 does not expose a stream URL.',
      ],
    },
    other: {
      ar: [],
      en: [],
    },
  },
  {
    version: '2.16.2',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'تحسين مشغل الحلقات وإخفاء زر الحلقات من شريط التحكم، مع معالجة أوضح لأخطاء البث.',
      en: 'Improved the episode player and hid the episodes button from the controls, with clearer stream error handling.',
    },
    features: {
      ar: [
        'زر تشغيل كبير وواضح فوق الفيديو عندما يمنع المتصفح التشغيل التلقائي، بدل بقاء المشغل أسود دون تفسير.',
        'زر «فتح مشغل المصدر» يعمل كبديل فوري عند تعذّر تشغيل البث المباشر داخل التطبيق.',
      ],
      en: [
        'A large, clear play button over the video when the browser blocks autoplay, instead of a black player with no explanation.',
        'An “Open source player” action as an immediate fallback when the direct stream cannot play inside the app.',
      ],
    },
    fixes: {
      ar: [
        'إخفاء زر «الحلقات» من شريط تحكم المشغل مع الإبقاء على التنقل بين الحلقات والوضع التلقائي.',
        'استخدام hls.js أولًا حتى على المتصفحات التي تدّعي دعم HLS ثم تفشل في فك التشفير.',
        'إظهار خطأ واضح مع زر إعادة المحاولة عند فشل البث، بدل فيديو أسود أو أيقونة وسائط مكسورة صامتة.',
        'إعادة محاولة الحلقة من المصدر عند الضغط على «إعادة المحاولة» للحصول على رابط بث جديد غير منتهي.',
        'مؤقت انتظار للبث لا يستجيب، حتى لا يبقى المشغل عالقًا في حالة تحميل بلا نهاية.',
      ],
      en: [
        'Hid the “Episodes” button from the player controls while keeping previous/next and autoplay.',
        'Prefer hls.js even on browsers that claim native HLS support but fail to decode it.',
        'Show a clear error with a retry button when the stream fails, instead of a silent black video or broken media icon.',
        'Retry the episode through the source resolver so a fresh, non-expired stream URL is fetched.',
        'Added a timeout for a stream that never responds, so the player cannot stay on an endless loading state.',
      ],
    },
    other: {
      ar: [],
      en: [],
    },
  },
  {
    version: '2.16.1',
    date: '2026-12-22',
    status: 'published',
    summary: {
      ar: 'إصلاح خطأ فتح الحلقة كفصل مانجا: صفحات الأنمي لم تعد تُفسَّر كصفحات فصل، ويُفتح مشغل المصدر الصحيح.',
      en: 'Fix episodes opening as manga chapters: anime pages are no longer treated as chapter pages, and the correct source player opens.',
    },
    features: {
      ar: [],
      en: [],
    },
    fixes: {
      ar: [
        'عند فتح حلقة من عمل أنمي لم يعد يُفتح قارئ فصول المانجا بسبب صورة غلاف أو شعار داخل صفحة الحلقة.',
        'صفحات الأنمي التي لا تحتوي على فيديو أو iframe مباشر تُفتح الآن في مشغل المصدر المخصص داخل التطبيق بدل قارئ الفصول.',
        'قارئ المانجا ما زال يستخرج صفحات الفصول كما هو، والتغيير يخص مسار الأنمي فقط.',
      ],
      en: [
        'Opening an anime episode no longer opens the manga chapter reader because of a cover or logo image on the episode page.',
        'Anime pages without a direct video or iframe now open in the focused in-app source player instead of the chapter reader.',
        'Manga chapter extraction is unchanged; the fix only affects the anime path.',
      ],
    },
    other: {
      ar: [],
      en: [],
    },
  },
  {
    version: '2.16.0',
    date: '2026-12-22',
    status: 'published',
    summary: {
      ar: 'إعادة بناء كاملة لقسم الحلقات في صفحة العمل: تصميم جديد، تقدم أوضح، بطاقة متابعة، فلاتر، وبطاقات متحركة.',
      en: 'A complete rebuild of the work-page episodes section: new design, clearer progress, resume card, filters, and animated cards.',
    },
    features: {
      ar: [
        'رأس جديد لقسم الحلقات يعرض نسبة المشاهدة في حلقة تقدم متحركة، مع عدد الحلقات المشاهدة والمتبقية والفلر.',
        'بطاقة «التالي» تعرض الحلقة القادمة واسمها وزر متابعة مباشر، مع شريط تقدم متحرك.',
        'بطاقات حلقات جديدة بصور مصغرة، تأثيرات hover، شارة الحلقة الحالية، علامة مشاهدة متحركة، وشارات الفلر والتوفر.',
        'عرض شبكة وقائمة مع أنيميشن دخول وخروج، وواجهة RTL/LTR صحيحة باستخدام خصائص البداية والنهاية المنطقية.',
        'بحث فوري مع مسح سريع، ترتيب الأحدث/الأقدم، فلاتر (الكل/غير مشاهدة/مشاهدة)، وزر إخفاء الفلر.',
        'لوحة تحديد مشاهدة متحركة: حتى حلقة معينة، كل الحلقات، أو مسح الكل.',
        'حفظ تفضيلات العرض والترتيب والفلتر، حالة فارغة مع إعادة ضبط، وتمرير لانهائي وزر «عرض المزيد».',
      ],
      en: [
        'A new episode header with an animated progress ring plus watched, remaining, and filler counts.',
        'A “Next up” card with the next episode title and a direct continue button, backed by an animated progress bar.',
        'New episode cards with thumbnails, hover motion, current-episode badge, animated watched check, filler badges, and availability badges.',
        'Grid and list views with enter/exit animations, and correct RTL/LTR placement using logical start/end properties.',
        'Instant search with a clear button, newest/oldest sorting, all/unwatched/watched filters, and a no-filler toggle.',
        'An animated bulk-mark panel: mark up to an episode, mark every episode, or clear all.',
        'Saved view/sort/filter preferences, a reset-friendly empty state, and infinite scroll plus a load-more button.',
      ],
    },
    other: {
      ar: [],
      en: [],
    },
  },
  {
    version: '2.15.9',
    date: '2026-12-22',
    status: 'published',
    summary: {
      ar: 'فتح التطبيق على صفحة البداية المختارة عند كل تشغيل، مع بقاء الصفحة الحالية فقط عند الرجوع للتطبيق وهو مفتوح.',
      en: 'Launch on the chosen start page every time, while keeping the current page only when returning to an app that is still open.',
    },
    features: {
      ar: [
        'عند فتح التطبيق من جديد يبدأ دائمًا من صفحة البداية المختارة في الإعدادات (الرئيسية، الأحدث، المكتبة…).',
        'إذا خرجت من التطبيق ورجعت إليه وهو ما زال مفتوحًا في الخلفية، تبقى في نفس الصفحة ونفس موضع التمرير.',
        'لم يعد يتم استرجاع آخر صفحة تلقائيًا عند التشغيل البارد.',
        'صفحة البداية تُفتح من أعلى، بدون قفزة إلى موضع تمرير قديم من جلسة سابقة.',
        'روابط المشاركة واختصارات PWA تبقى تفتح وجهتها المحددة كما هي.',
      ],
      en: [
        'Opening the app fresh always starts from the start page chosen in Settings (Home, Latest, Library…).',
        'Leaving the app and returning while it is still open keeps the same page and scroll position.',
        'The last route is no longer replayed automatically on a cold launch.',
        'The start page opens at the top instead of jumping to an old scroll position from a previous session.',
        'Shared links and PWA shortcuts still open their intended destination.',
      ],
    },
    other: {
      ar: [],
      en: [],
    },
  },
  {
    version: '2.15.8',
    date: '2026-12-22',
    status: 'published',
    summary: {
      ar: 'شاشة مصغرة أصلية للفيديو والمانجا بدل iframe، وصفحة حلقات دائمة التفتح بتصميم شامل.',
      en: 'A native video/manga mini-screen instead of iframe, plus a permanently open episodes page with a full redesign.',
    },
    features: {
      ar: [
        'الشاشة المصغرة تعمل الآن بثلاثة أوضاع: فيديو أصلي، قارئ مانجا أصلي، وiframe احتياطي للمواقع التي تسمح بالتضمين.',
        'مشغل مصغر يدعم HLS، استئناف الوقت، حفظ التقدم، التكبير لنافذة النظام، والتحكم الكامل بدون إعادة تحميل الواجهة.',
        'قارئ مصغر للفصول مع تحميل مسبق للصفحات، شريط تقدم، تنقل سريع، وحفظ موضع القراءة.',
        'تصميم زجاجي أخف وأقوى مع سحب عبر transform، حفظ المكان والحجم، وتحكم أوضح.',
        'صفحة الحلقات داخل المشغل أصبحت مفتوحة دائمًا ولا تُغلق، مع بطاقة «قيد التشغيل الآن»، شريط تقدم، عرض شبكة/قائمة، بحث، فلر، وتحديد جماعي.',
      ],
      en: [
        'The mini-screen now has three modes: native video, native manga reader, and an iframe fallback for sites that allow embedding.',
        'The native player supports HLS, resume position, progress saving, OS PiP, and full controls without reloading the UI.',
        'The mini reader preloads neighbouring pages, shows progress, offers fast navigation, and keeps the reading position.',
        'A lighter, stronger glass design with transform-based dragging, saved position/size, and clearer controls.',
        'The in-player episodes page is permanently open and cannot be closed, with a now-playing card, progress bar, grid/list views, search, filler badges, and bulk selection.',
      ],
    },
    other: {
      ar: [
        'الشاشة المصغرة لا تتجاوز X-Frame-Options أو CSP للمواقع الأخرى؛ المواقع التي تمنع التضمين تعرض خيار الفتح في تبويب.',
      ],
      en: [
        'The mini-screen does not bypass X-Frame-Options or CSP on other sites; sites that refuse embedding get an open-in-tab fallback.',
      ],
    },
  },
  {
    version: '2.15.7',
    date: '2026-12-22',
    status: 'published',
    summary: {
      ar: 'آخر فصل أو حلقة أسفل كل بطاقة، وتقدم قراءة/مشاهدة يعرض الرقم الحالي من الإجمالي، وشاشة مصغرة عائمة للمصادر.',
      en: 'Latest chapter/episode at the bottom of every card, Continue progress with totals, and a floating mini-screen for sources.',
    },
    features: {
      ar: [
        'كل بطاقة تعرض آخر فصل أو حلقة معروفة، أو إجمالي الفصول/الحلقات عندما لا يتوفر رقم آخر إصدار.',
        'قسم «تابع القراءة» يعرض «الفصل الحالي / إجمالي الفصول»، وقسم «تابع المشاهدة» يعرض «الحلقة الحالية / إجمالي الحلقات».',
        'شاشة مصغرة عائمة قابلة للسحب وتغيير الحجم، مع تكبير/تصغير وإعادة تحميل وفتح في تبويب، وتحفظ مكانها وحجمها.',
        'زر شاشة مصغرة داخل مشغل المصادر، مع sandbox مقيد ورسائل postMessage محمية بفحص المصدر.',
      ],
      en: [
        'Every card shows the latest known chapter/episode, or the total count when no latest number is available.',
        'Continue reading shows "current chapter / total chapters"; Continue watching shows "current episode / total episodes".',
        'A draggable, resizable floating mini-screen with minimize, reload and open-in-tab controls; its position and size are saved.',
        'A mini-screen button inside source players, with a restricted sandbox and origin-checked postMessage handling.',
      ],
    },
    other: {
      ar: [
        'الشاشة المصغرة لا تتجاوز X-Frame-Options أو CSP للمواقع الأخرى؛ المواقع التي تمنع التضمين تعرض خيار الفتح في تبويب.',
        'أُضيف Worker اختياري آمن في workers/mini-screen-proxy يعمل فقط على نطاقات مسموحة ويحافظ على ترويسات الأمان.',
      ],
      en: [
        'The mini-screen does not bypass X-Frame-Options or CSP on other sites; sites that refuse embedding get an open-in-tab fallback.',
        'A safe optional Worker lives in workers/mini-screen-proxy: allowlisted hosts only, security headers preserved.',
      ],
    },
  },
  {
    version: '2.15.6',
    date: '2026-12-22',
    status: 'published',
    summary: {
      ar: 'حذف زر «المزيد» من الشريط السفلي ووضع المواسم مكانه، وإصلاح فلاتر أنواع المانجا في صفحة الأحدث.',
      en: 'Removed the More button from the bottom bar, put Seasons in its place, and fixed the manga type filters on Latest.',
    },
    fixes: {
      ar: [
        'الشريط السفلي يعرض الآن Latest وLibrary وHome وSchedule وSeasons مباشرة، دون زر «المزيد» أو قائمة منبثقة.',
        'صفحة الأحدث: أُضيف فلتر «ون شوت» الناقص إلى أقسام المانجا.',
        'مطابقة أنواع المانجا أصبحت تتجاهل الشرطات والمسافات، لذلك يعمل «One-shot» من MangaDex وJikan وComix.',
      ],
      en: [
        'The bottom bar now shows Latest, Library, Home, Schedule and Seasons directly, with no More button or pop-up menu.',
        'Latest: the missing One-shot chip is back in the manga type filters.',
        'Manga type matching now ignores dashes and spaces, so One-shot works across MangaDex, Jikan and Comix.',
      ],
    },
  },
  {
    version: '2.15.5',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'نقل الأخبار إلى قائمة البرجر وحذفها من شريط التنقل، مع إعادة تصميم صفحة الملف الشخصي والإعدادات: إحصائيات مكتبة، شريط تقدم الرتبة، اختصارات أوضح، بحث فوري في الإعدادات وتنقل أذكى بين الأقسام.',
      en: 'News moved into the drawer and out of the navigation bar, while Profile and Settings were redesigned: library stats, rank progress, clearer shortcuts, instant settings search and smarter section navigation.',
    },
    improvements: {
      ar: [
        'الأخبار أصبحت داخل قائمة البرجر، وحُذفت من الشريط السفلي والشريط الجانبي.',
        'الملف الشخصي: بطاقة «نظرة سريعة» تعرض ساعات المشاهدة، متوسط التقييم، الحلقات والفصول، ونسبة الإتمام.',
        'الملف الشخصي: شريط تقدم الرتبة وXP تحت شارة الرتبة، وعناوين أوضح لقسم المكتبة.',
        'تحسين بطاقات الأعمال: أغلفة أكبر، تدرج سفلي، تأثير تكبير خفيف، وعدّاد لكل قسم.',
        'الإعدادات: بطاقة رأس جديدة تعرض الإصدار واللغة والمساحة واللون المختار.',
        'الإعدادات: بحث فوري يفلتر الأقسام، وشريط تنقل يبرز القسم الحالي أثناء التمرير.',
        'الإعدادات: تصميم موحد للأقسام والصفوف، مقياس للمساحة المستخدمة، وألوان PIN من لونك الرئيسي.',
      ],
      en: [
        'News now lives in the drawer and was removed from the bottom bar and desktop rail.',
        'Profile: a Quick overview card with watch hours, average score, episodes, chapters and completion.',
        'Profile: rank/XP progress under the rank badge and clearer library section headings.',
        'Better work cards: larger covers, bottom gradient, subtle zoom and a count per shelf.',
        'Settings: a new header card showing version, language, storage and selected accent.',
        'Settings: instant search filters sections, and the jump bar highlights the current section while scrolling.',
        'Settings: consistent section and row styling, a storage meter, and accent-colored PIN dots.',
      ],
    },
  },
  {
    version: '2.15.4',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'تنظيف الشريط العلوي: حذف زرّي المتابعة والحساب الجديدين، وتحسين البحث وأزرار الإشعارات وNova والقائمة مع تلوينها باللون الرئيسي المختار.',
      en: 'Top bar cleanup: the new Continue and account buttons were removed, and search, notifications, Nova and menu buttons were refined and tinted with the selected accent color.',
    },
    improvements: {
      ar: [
        'حذف زر «متابعة» وزر صورة الحساب من الشريط العلوي؛ الملف الشخصي يبقى من بطاقة الحساب داخل قائمة البرجر.',
        'تحسين حقل البحث: أيقونة وحدود وخلفية بدرجة اللون الرئيسي، مع تأثير تركيز أوضح.',
        'أزرار الإشعارات والقائمة أصبحت بحدود وخلفية وألوان من اللون الرئيسي، مع توهج خفيف عند المرور.',
        'خط علوي وسفلي متدرج بلون الهوية في الشريط، وخط تقدم أوضح أثناء التمرير.',
        'تقليل عدد الأزرار في الشريط ليبقى: البحث، الإشعارات، Nova، والقائمة.',
      ],
      en: [
        'Removed the Continue button and the account avatar from the top bar; Profile remains in the drawer account card.',
        'Refined the search field with an accent icon, border and background, plus a clearer focus ring.',
        'Notifications and menu buttons now use accent borders, background and icon color, with a subtle hover glow.',
        'Added accent-tinted top and bottom lines to the header, with a clearer scroll-progress line.',
        'Reduced the header actions to search, notifications, Nova and menu.',
      ],
    },
  },
  {
    version: '2.15.3',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'تبسيط التنقل: حذف زر استكشف من شريط التنقل والاعتماد على البحث العلوي، تقليص قائمة البرجر إلى الصفحات المفيدة فقط، جعل الملف الشخصي من بطاقة الحساب داخل القائمة، وتوحيد لون إطار التحديد مع اللون الرئيسي المختار.',
      en: 'Simpler navigation: Discover was removed from the navigation bar in favor of the top search, the hamburger drawer was trimmed to useful pages, Profile now lives in the drawer account card, and the active frame follows the selected accent color.',
    },
    improvements: {
      ar: [
        'حذف «استكشف» من شريط التنقل السفلي والشريط الجانبي؛ البحث العلوي هو المدخل الوحيد للاستكشاف.',
        'قائمة البرجر أصبحت: المفضلة، الإشعارات، الإعدادات، Chrono Drop، وعن التطبيق، مع بطاقة الحساب وتبديل الحساب واللغة وتسجيل الخروج.',
        'حذف الأنمي والمانجا والنشاط وكل السنوات والبحث السريع من القائمة لأنها مكررة أو غير ضرورية.',
        'الملف الشخصي يُفتح فقط من بطاقة الحساب داخل قائمة البرجر؛ الضغط على الصورة في الشريط العلوي يفتح القائمة بدلاً من الانتقال المباشر، وحُذف اختصار الملف من الإعدادات.',
        'حذف زر «كل السنوات» من صفحة المواسم أيضاً.',
        'إطار التحديد في شريط التنقل والقائمة والمواسم وأفاتار الحساب يستخدم لونك الرئيسي المختار من الإعدادات بدلاً من الأحمر الثابت.',
      ],
      en: [
        'Discover was removed from the bottom bar and desktop side rail; the top search is now the only entry to exploration.',
        'The drawer now contains Favorites, Notifications, Settings, Chrono Drop and About, plus the account card, account switcher, language and logout.',
        'Anime, Manga, Activity, All years and the quick-search button were removed as duplicates or unnecessary.',
        'Profile opens only from the drawer account card; the header avatar opens the drawer instead of navigating directly, and the Settings profile shortcut was removed.',
        'The All years button was also removed from the Seasons page.',
        'Active frames in the navigation bar, drawer, Seasons page and account avatar use the accent color selected in Settings instead of fixed red.',
      ],
    },
  },
  {
    version: '2.15.2',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'قائمة البرجر أصبحت تفتح من جهة زرها في أعلى اليمين، وأزلنا منها الصفحات المكررة التي تظهر أصلاً في شريط التنقل السفلي أو الشريط الجانبي.',
      en: 'The hamburger menu now opens from the button side at the top right, and duplicate pages already available in the bottom bar or side rail were removed.',
    },
    improvements: {
      ar: [
        'القائمة تنزلق من اليمين دائماً، مطابقة لمكان زر البرجر، حتى في الواجهة العربية RTL.',
        'لم تعد القائمة تكرر الرئيسية والاستكشاف والأحدث والأخبار والمكتبة والجدول والمواسم؛ هذه الوجهات موجودة في شريط التنقل.',
        'أزلنا رابط «الملف الشخصي» المكرر داخل القائمة لأن بطاقة الحساب أعلى القائمة تفتحه بالفعل.',
        'أزلنا روابط أقسام «عن التطبيق» المتفرقة من القائمة، لأنها كلها تفتح صفحة About نفسها؛ تبقى داخلها.',
        'أضفنا ربط ARIA بين زر القائمة والنافذة (aria-expanded وaria-controls) لتحسين الوصول.',
      ],
      en: [
        'The menu always slides in from the right, matching the hamburger button position, even in Arabic RTL.',
        'Home, Discover, Latest, News, Library, Schedule and Seasons are no longer repeated in the drawer; they remain in the navigation bar.',
        'The duplicate Profile row was removed because the account card at the top already opens it.',
        'The scattered About-section links were removed because they all open the same About page; they remain inside it.',
        'The menu button and dialog are linked with aria-expanded and aria-controls for better accessibility.',
      ],
    },
  },
  {
    version: '2.15.1',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'إصلاح الشاشة السوداء عند فتح حلقة أو فصل: أصبح لكل نافذة تحميل زر إغلاق واضح، ومهلة آمنة، وحدود أخطاء تمنع تعليق التطبيق، مع تنظيف تلقائي لوضع ملء الشاشة وتحديث فوري لتغذية المانجا في صفحة الأحدث.',
      en: 'Fixed the black screen when opening an episode or chapter: every loading overlay now has a clear close button, a safe timeout and an error boundary, with automatic fullscreen cleanup and a fresh manga feed on the Latest page.',
    },
    fixes: {
      ar: [
        'نافذة تحميل المشغّل/القارئ لم تعد شاشة سوداء بلا مخرج: زر إغلاق ظاهر، ودعم Escape، وحدود أخطاء تعرض إعادة المحاولة أو إعادة التحميل.',
        'مهلة 30 ثانية لأي بحث تلقائي عن مصدر، وإلغاء الطلبات القديمة عند الإغلاق أو تغيير الحلقة، حتى لا يبقى التحميل معلقاً.',
        'الخروج من وضع ملء الشاشة تلقائياً عند إغلاق المشغّل أو مغادرة الصفحة، لمنع بقاء سطح أسود فوق التطبيق.',
        'إبطال ذاكرة تغذية «الأحدث» القديمة حتى تظهر فصول المانجا الجديدة فوراً بدل الاعتماد على نسخة فارغة محفوظة.',
      ],
      en: [
        'The player/reader loader can no longer be a dead black screen: a visible close button, Escape support and an error boundary with retry or reload.',
        'A 30-second timeout for automatic source searches, plus cancellation of stale requests on close or episode change, so loading cannot hang forever.',
        'Native fullscreen is exited automatically when the player closes or the page is left, preventing a black fullscreen surface from covering the app.',
        'The old Latest feed cache is invalidated so new manga chapters appear immediately instead of a stale empty snapshot.',
      ],
    },
  },
  {
    version: '2.15.0',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'تجربة سطح مكتب حقيقية: قائمة نقر يمين لكل بطاقة، فتح في تبويب جديد، تمرير أفقي بعجلة الماوس أو بالسحب، اختصارات لوحة مفاتيح أوسع، وزر عودة سريع للأعلى.',
      en: 'A real desktop experience: a right-click menu on every card, open in new tab, horizontal scrolling with the mouse wheel or drag, broader keyboard shortcuts and a quick back-to-top control.',
    },
    features: {
      ar: [
        'قائمة نقر يمين أصلية على بطاقات الأعمال: فتح التفاصيل، فتح في تبويب جديد، إجراءات المكتبة والمفضلة، نسخ اسم العمل، نسخ الرابط، والبحث بالاسم.',
        'فتح أي عمل في تبويب جديد عبر Ctrl/Cmd + النقر أو النقر الأوسط على البطاقة.',
        'تمرير الصفوف الأفقية بعجلة الماوس مع Shift، أو بالسحب الأفقي بالماوس مع منع الفتح العارض بعد السحب.',
        'اختصار Ctrl/Cmd + K للبحث السريع، وتوسيع اختصارات G لتشمل المفضلة وChrono Drop.',
        'زر عودة إلى الأعلى يظهر بعد أول شاشة على أجهزة سطح المكتب.',
        'لوحة الاختصارات أصبحت قابلة للتمرير وتشرح اختصارات الماوس ولوحة المفاتيح الجديدة.',
      ],
      en: [
        'A native right-click menu on work cards: open details, open in a new tab, library and favorite actions, copy the work title, copy the link, and search by title.',
        'Open any work in a new tab with Ctrl/Cmd + click or a middle click on its card.',
        'Scroll horizontal rows with Shift + mouse wheel, or drag them with the mouse while suppressing the accidental click after a drag.',
        'Ctrl/Cmd + K for quick search, and G chords expanded to include Favorites and Chrono Drop.',
        'A back-to-top button that appears after the first screenful on desktop.',
        'The shortcuts panel now scrolls and documents the new mouse and keyboard shortcuts.',
      ],
    },
  },
  {
    version: '2.14.1',
    date: '2026-12-21',
    status: 'published',
    summary: {
      ar: 'تحسين ألوان وشارات حالة العمل، وإعادة بناء قائمة البرجر بالكامل مع كل الصفحات والأقسام، وتحويل شريط التنقل السفلي إلى طبقة ثابتة تُحدّث الصفحة نفسها دون أن تُعاد معها.',
      en: 'Richer work-status badges, a completely rebuilt side menu with every page and section, and a persistent bottom bar that refreshes the page beneath it without remounting itself.',
    },
    features: {
      ar: [
        'شارة حالة العمل أصبحت أوضح: أخضر متوهج للمستمر، كهرماني للمتوقف، فضي للمكتمل، أزرق للقادم، ووردي للملغي، مع أيقونة وتدرّج وهالة لكل حالة.',
        'قائمة البرجر الجديدة مقسّمة إلى: اكتشف، مكتبتك، حسابك، والمزيد — وتضم الرئيسية والاستكشاف والأحدث والأخبار والمكتبة والأنمي والمانجا والمفضلة والجدول والمواسم والملف والنشاط والإشعارات والإعدادات وChrono Drop وكل السنوات وعن التطبيق.',
        'بطاقة حساب أعلى القائمة، وزر تبديل الحساب، وبحث سريع، وروابط مباشرة لأقسام التواصل والشروط والخصوصية والمساعدة والمصادر.',
        'شريط التنقل السفلي أصبح طبقة ثابتة فوق الصفحة: الضغط على أي وجهة يحدّث الصفحة نفسها ويعيد تحميلها، بينما يبقى الشريط نفسه دون إعادة تركيب.',
        'الضغط على تبويب الصفحة الحالية يعيد تحديثها أيضاً ويعيد التمرير إلى الأعلى بدل أن يكون بلا استجابة.',
      ],
      en: [
        'Work-status badges are clearer: glowing green for ongoing, amber for hiatus, silver for finished, blue for upcoming and rose for cancelled, each with an icon, gradient and glow.',
        'The rebuilt side menu is grouped into Explore, Your library, Your account and More, covering Home, Discover, Latest, News, Library, Anime, Manga, Favorites, Schedule, Seasons, Profile, Activity, Notifications, Settings, Chrono Drop, All years and About.',
        'An account card at the top, account switching, quick search, and direct links to Contact, Terms, Privacy, Help and Sources.',
        'The bottom navigation is now a fixed layer above the page: tapping a destination refreshes the page itself while the bar stays mounted.',
        'Tapping the current tab refreshes it too and scrolls back to the top instead of doing nothing.',
      ],
    },
  },
  {
    version: '2.14.0',
    date: '2026-12-21',
    status: 'published',
    summary: {
      ar: 'شريط علوي جديد يجمع البحث والاستكشاف والحساب، لوحة إشعارات معاد تصميمها، صفحة «الأحدث» أوضح مع تاريخ النشر وعمره، وملخصات عربية تظهر فوراً. وأصبح التطبيق يعود إلى آخر صفحة وموضع تمرير عند إعادة فتحه.',
      en: 'A new top bar that unifies search, explore and account, a redesigned notifications panel, a clearer Latest page with publish dates and age, and Arabic summaries that appear immediately. The app now reopens on the last page and scroll position.',
    },
    features: {
      ar: [
        'شريط علوي موحّد: شعار وهوية، بحث فوري يفتح صفحة الاستكشاف ويركّز الحقل مباشرة، زر متابعة آخر قراءة/مشاهدة، جرس إشعارات، Nova، وصورة الحساب.',
        'شريط تقدّم رفيع أسفل الشريط العلوي يوضح مقدار تمرير الصفحة، مع تأثير زجاجي يزداد وضوحاً عند التمرير.',
        'لوحة إشعارات جديدة: تبويبات (الكل/غير المقروء/التحديثات)، تجميع حسب اليوم، أيقونة حسب نوع العمل، وتعليم إشعار واحد كمقروء عند فتحه.',
        'زر الحساب انتقل من الشريط السفلي إلى الشريط العلوي، ولوحة «المزيد» أصبحت تعرض الأخبار والجدول والمواسم ببطاقات واضحة ووصف قصير لكل قسم.',
        'صفحة «الأحدث»: تاريخ إضافة الفصل/الحلقة والوقت المنقضي منذ نزوله على البطاقة، ورقم آخر فصل/حلقة على الغلاف، وترتيب موحّد حسب الأحدث.',
        'دمج تحديثات Comix في تبويب المانجا بصفحة «الأحدث»، لأنها غالباً تسبق MAL وMangaDex في المانهوا والمانهوا الصينية.',
        'مصدر موحّد لأحدث رقم فصل: أعلى قيمة من AniList وMangaUpdates وMangaDex وComix، مع تخزين مؤقت 30 دقيقة وتحديث دوري عند العودة للتطبيق.',
        'ملخص عربي يبدأ فور فتح صفحة العمل بالتوازي مع تحميل بياناتها، ويظهر هيكل تحميل عربي بدل النص الإنجليزي أثناء الانتظار.',
        'استعادة آخر مسار وموضع تمرير عند إعادة فتح التطبيق من الشاشة الرئيسية، بدل العودة إلى أعلى الصفحة الرئيسية.',
        'قاعدة أسماء الأعمال الصينية والكورية: الاسم الإنجليزي أو الأشهر أولاً، مع بديل أشهر موثّق مثل Magic Emperor بدل The Devil Butler.',
        'صفحة بيانات العمل تعرض الاسم الرئيسي وتحته الاسم الثاني، وبالضغط عليه تظهر كل الأسماء المعروفة مع بحث فوري بأي اسم منها.',
        'وسوم الفصول والحلقات الخاصة: مقدمة/برولوج للفصل 0، إعلان/Trailer، نهاية الموسم مع رقمه، نهاية الجزء، ونهاية العمل — بقواعد حتمية لا تخمين فيها.',
      ],
      en: [
        'A unified top bar: brand identity, instant search that opens Explore with the field focused, a continue button, notifications, Nova, and the account avatar.',
        'A thin scroll-progress line under the top bar, with a glass effect that becomes clearer as you scroll.',
        'A redesigned notifications panel: All/Unread/Updates tabs, day grouping, work-type icons, and marking a single notification read when opened.',
        'The account button moved from the bottom bar to the top bar, and More now shows News, Schedule and Seasons as clear cards with a short description.',
        'Latest now shows each chapter/episode publish date and relative age on the card, the newest chapter/episode number on the cover, and one consistent newest-first order.',
        'Comix updates are merged into the manga Latest tab because Comix is often ahead of MAL and MangaDex for manhwa and Chinese manhua.',
        'One unified latest-chapter resolver takes the highest value from AniList, MangaUpdates, MangaDex and Comix, cached for 30 minutes and refreshed when the app returns.',
        'The Arabic summary starts as soon as a work page opens, in parallel with its data request, and shows an Arabic skeleton instead of the English text while waiting.',
        'The app restores the last route and scroll position when reopened from the home screen instead of returning to the top of Home.',
        'Chinese and Korean works use the English or most-popular name first, with a verified override such as Magic Emperor instead of The Devil Butler.',
        'The work page shows the primary name with the second name underneath; tapping it lists every known name with one-tap search by any of them.',
        'Special chapter and episode labels: Prologue for chapter 0, Trailer, Season finale with its number, Part finale, and Series finale — all rule-based, never guessed.',
      ],
    },
    fixes: {
      ar: [
        'فصول المانجا أصبحت تظهر في صفحة «الأحدث» بدل الاعتماد على الأنمي فقط.',
        'لم يعد يظهر النص الإنجليزي مؤقتاً في الملخص العربي أثناء انتظار الترجمة.',
        'العودة إلى الموقع بعد الخروج لم تعد تعيد الصفحة إلى أعلى، بل تحافظ على الصفحة والموضع.',
        'إزالة صف الحالة المكرر من بطاقة معلومات العمل، والإبقاء على شارة الحالة الواضحة أعلى الصفحة.',
      ],
      en: [
        'Manga chapters now appear in Latest instead of the page being anime-only.',
        'The English synopsis no longer appears temporarily while the Arabic summary is loading.',
        'Returning to the site no longer resets the page to the top; the page and position are preserved.',
        'Removed the duplicate status row from the work information card, keeping the clear status badge at the top.',
      ],
    },
  },
  {
    version: '2.13.6',
    date: '2026-12-21',
    status: 'published',
    summary: {
      ar: 'إعادة تصميم شريط التنقل السفلي ليصبح أنظف وأسهل استخداماً، وإضافة شارة حالة العمل في أعلى صفحته (مستمر، متوقف مؤقتاً، منتهي، قريباً، ملغي) بالاعتماد على MAL وAniList وMangaDex.',
      en: 'A cleaner, easier bottom navigation bar and a real release-status badge at the top of every work page (ongoing, on hiatus, finished, upcoming, cancelled), sourced from MAL, AniList and MangaDex.',
    },
    features: {
      ar: [
        'شريط سفلي جديد بتصميم زجاجي عائم: خمس وجهات رئيسية واضحة بدل سبع أيقونات صغيرة، مع إطار أحمر متحرك للصفحة الحالية.',
        'زر «المزيد» يفتح لوحة أنيقة تضم الأخبار والجدول والمواسم وحسابي، مع إبقاء الوصول لكل الأقسام بنقرة واحدة.',
        'إزالة السحب الأفقي من شريط التنقل لمنع الانتقال العرضي، وتحسين مساحة اللمس والقراءة في الوضعين العربي والإنجليزي.',
        'شارة حالة العمل أعلى صفحة الأنمي والمانجا: ONGOING أو ON_HIATUS أو FINISHED أو UPCOMING أو CANCELLED.',
        'كشف التوقف الطويل للمانجا: إذا بقي العمل بحالة «Publishing» دون أي فصل جديد لمدة 120 يوماً تقريباً تظهر ON_HIATUS مع تلميح يوضح عدد الأيام.',
        'الاعتماد على حالة MangaDex الرسمية أولاً، ثم AniList وMAL، مع توحيد الحالة في بطاقة المعلومات أيضاً.',
      ],
      en: [
        'A new floating glass bottom bar with five clear primary destinations instead of seven cramped icons, plus a sliding brand-red active frame.',
        'A “More” button opens a clean sheet for News, Schedule, Seasons and Profile, keeping every section one tap away.',
        'Removed the horizontal drag gesture from the navigation bar to prevent accidental page changes, and improved touch targets and readability in Arabic and English.',
        'A work-status badge at the top of anime and manga pages: ONGOING, ON_HIATUS, FINISHED, UPCOMING or CANCELLED.',
        'Long-gap detection for manga: a work still marked “Publishing” with no new chapter for about 120 days is shown as ON_HIATUS, with a tooltip showing the number of days.',
        'MangaDex’s official status is preferred, then AniList and MAL, and the same status is used in the information card.',
      ],
    },
  },
  {
    version: '2.13.5',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'أزرار إعادة المحاولة في كل صفحات التطبيق أصبحت تلقائية: تختفي أثناء المحاولة ويظهر تحميل بدلاً منها، وتتوقف بعد محاولات محددة مع عرض سبب واضح إذا تعذّر الحل.',
      en: 'Retry actions across the app now run automatically: the button is replaced by a loader, and after a limited number of attempts the real reason is shown if recovery is not possible.',
    },
    features: {
      ar: [
        'إعادة المحاولة تلقائياً عند ظهور أي خطأ قابل لإعادة المحاولة في المصادر، المشغل، القارئ، البحث، الأخبار، المواسم، الرئيسية وصفحات الاكتشاف.',
        'إخفاء زر إعادة المحاولة أثناء المحاولة وعرض أنيميشن تحميل مع رقم المحاولة بدلاً منه.',
        'عرض سبب واضح بعد استنفاد المحاولات: تعذّر الاتصال، المصدر لا يوفّر نسخة قابلة للتشغيل، أو العمل/الحلقة غير موجود.',
        'زر «محاولة يدوية» يظهر فقط بعد فشل المحاولات التلقائية، حتى لا يتحول الخطأ إلى حلقة لا نهائية.',
      ],
      en: [
        'Automatic retries for recoverable errors across sources, the player, the reader, search, news, seasons, home and discover pages.',
        'The retry button is hidden while a request runs and replaced by a loader with the attempt number.',
        'A clear reason is shown after the attempts run out: connection failure, no playable source version, or a missing work/episode.',
        'A manual “Try manually” action appears only after automatic attempts fail, preventing an endless retry loop.',
      ],
    },
  },
  {
    version: '2.13.4',
    date: '2026-12-21',
    status: 'published',
    summary: {
      ar: 'إعادة تصميم صفحة الأخبار والبحث العلوي، إطار الصفحة المفتوحة ينتقل بالسحب الأفقي، وتشغيل حلقات Anime4up مباشرة داخل المشغل مع تصميم جديد لحالة عدم توفر المصدر.',
      en: 'A redesigned news page and top search, a swipe-driven active-page frame, and Anime4up episodes playing directly in the in-app player with a refreshed fallback state.',
    },
    features: {
      ar: [
        'صفحة أخبار جديدة: خبر مميز بصورة كبيرة، بحث فوري، تصفية بالتصنيفات مع العدّاد، بطاقات أوضح، وزر تحديث.',
        'صفحة البحث العلوي: فلاتر (الكل/أنمي/مانجا/شخصيات)، بحثك الأخير، اقتراحات رائجة، وبطاقات نتائج أكبر مع السنة والتقييم.',
        'السحب الأفقي على الشريط الرئيسي: الإطار فقط ينتقل بين الأيقونات، وعند تركه على صفحة يتم فتحها فوراً.',
        'إطار الصفحة المفتوحة يظهر على الصفحة الحالية فقط، مع انتقال نابض سلس بين الأيقونات.',
        'تفعيل Anime4up كمصدر حلقات داخل التطبيق، مع زر «مشاهدة داخل التطبيق» في المشغل عند تعذر المصدر المباشر.',
        'إعادة تصميم حالة المشغل الفارغة بصورة خلفية ضبابية، اسم العمل ورقم الحلقة، وزر مصدر واضح بدل الاكتفاء بزر المنصة الخارجية.',
        'شعار جديد عالي الدقة مع حلقة ضوئية دوارة وتوهج هادئ.',
        'تحسين عدّاد الفصول الحقيقي: لا يتم تخزين نتيجة فاشلة كصفر، ويُستخدم آخر رقم فصل رسمي من MangaDex كحد أدنى.',
      ],
      en: [
        'A new news page: a large featured story, instant search, category filters with counts, clearer cards, and refresh.',
        'The top search now has scopes (all/anime/manga/characters), recent searches, trending suggestions, and larger result cards with year and score.',
        'Horizontal swipe on the main bar moves only the frame between icons; releasing on a page opens it immediately.',
        'The active-page frame appears only on the current page, with a smooth spring transition between icons.',
        'Anime4up is enabled as an in-app episode source, with a “Watch in app” action when the direct source cannot start.',
        'The player fallback was redesigned with a blurred poster, work and episode labels, and a clear source action instead of only an external-platform button.',
        'A sharper logo with an animated orbit ring and a calm glow.',
        'A more truthful chapter count: failed lookups are no longer cached as zero, and MangaDex’s official last chapter is used as a floor.',
      ],
    },
    fixes: {
      ar: [
        'فتح الحلقة أو متابعة المشاهدة يحاول الآن تشغيل Anime4up داخل المشغل بدل فتح المنصة الرسمية مباشرة.',
        'بحث الأخبار أصبح فعلياً بدل حقل بحث غير مستخدم.',
      ],
      en: [
        'Opening an episode or continuing now tries Anime4up inside the player instead of jumping straight to the official platform.',
        'News search is now functional instead of an unused search field.',
      ],
    },
  },
  {
    version: '2.13.3',
    date: '2026-12-21',
    status: 'published',
    summary: {
      ar: 'أيقونة الصفحة المفتوحة أصبحت داخل إطار متحرك ينتقل بسلاسة بين أزرار الشريط، مع تحسين حركة الصفحات والبطاقات والشعار والإشعارات.',
      en: 'The open page icon now sits inside a moving frame that glides between bar items, with smoother page, card, brand and notification motion.',
    },
    features: {
      ar: [
        'إطار واضح حول أيقونة الصفحة المفتوحة حالياً في الشريط السفلي والشريط الجانبي.',
        'الإطار ينتقل بين الأزرار بحركة نابضة سلسة بدل أن يظهر ويختفي فجأة.',
        'حركة دخول أنعم للصفحات والبطاقات، مع تحسين استجابة أزرار التنقل عند اللمس.',
        'شعار My Zord له توهج خفيف وحركة ضوء بطيئة، ورقم الإشعارات يظهر بحركة صغيرة عند تغيره.',
        'كل الحركات تحترم إعداد تقليل الحركة ووضع توفير الطاقة.',
      ],
      en: [
        'A clear frame around the currently open page icon in the bottom bar and side rail.',
        'The frame glides between tabs with a smooth spring motion instead of appearing and disappearing abruptly.',
        'Smoother page and card entrance motion, plus a better tap response on navigation items.',
        'The My Zord mark has a soft breathing glow and slow light sweep, and the notification count pops in when it changes.',
        'All motion respects reduced-motion settings and eco mode.',
      ],
    },
  },
  {
    version: '2.13.2',
    date: '2026-12-21',
    status: 'published',
    summary: {
      ar: 'زر الرئيسية أصبح في منتصف الشريط بتصميم جديد، والإشعارات تعرض الأحدث فقط لكل عمل مع رقم ظاهر دائماً، وقوائم الفصول والحلقات أصبحت أكمل وأكثر تشغيلاً داخل التطبيق.',
      en: 'Home now sits in the center with a new emblem, notifications keep only the latest release per work with a visible count, and chapter/episode lists are more complete and play in-app.',
    },
    features: {
      ar: [
        'زر الرئيسية في منتصف الشريط الرئيسي بتصميم دائري متدرج أوضح، مع شعار موحّد ومحسّن في الهيدر والقائمة الجانبية.',
        'تمت إزالة زر «اكتشف» من نافذة البحث العلوية، وبقي البحث نفسه يعمل كما هو.',
        'أجزاء السلسلة داخل بطاقة العمل والبطاقة المجمعة تُرتّب حسب تسلسل القصة (الموسم الأول ثم الثاني…)، ثم تاريخ الإصدار عند غياب تسلسل واضح.',
        'الإشعارات أصبحت بلا حد، وتُبقي أحدث فصل أو حلقة فقط لكل عمل بدل تراكم التنبيهات القديمة.',
        'رقم الإشعارات غير المقروءة يظهر فور فتح التطبيق بدون الحاجة لفتح قائمة الإشعارات، ويعرض 99+ عند تجاوز المئة.',
        'قائمة الفصول تستخدم آخر رقم فصل رسمي من MangaDex كحد أدنى، فتظهر كل الفصول حتى التي لا يوجد لها رفع داخل التطبيق.',
        'الحلقات الرسمية من قنوات YouTube المرخّصة تُفتح في مشغل YouTube داخل التطبيق بدل طلب فتح الموقع.',
      ],
      en: [
        'Home is centered in the main bar with a clearer gradient emblem, plus a unified refreshed brand mark in the header and drawer.',
        'The Discover button was removed from the top search sheet while search itself stays unchanged.',
        'Series parts in work cards and franchise folders follow story order (season 1, season 2, …), then release date when no story order exists.',
        'Notifications are unlimited and keep only the newest chapter/episode alert per work instead of piling up old ones.',
        'The unread notification count appears as soon as the app opens without opening the bell, and shows 99+ above one hundred.',
        'The chapter list uses MangaDex\'s official last chapter as a floor, so every chapter number stays visible even without an in-app upload.',
        'Licensed YouTube episodes open in the in-app YouTube player instead of asking the viewer to leave the site.',
      ],
    },
    fixes: {
      ar: [
        'إغلاق أي نافذة مشاهدة أو قارئ عند تغيير العمل.',
        'تحسين عرض الأجزاء داخل مجلد السلسلة وترتيبها بعد إضافة أجزاء جديدة.',
      ],
      en: [
        'Closing any viewer or reader when the work changes.',
        'Improved part layout and ordering inside a franchise folder after adding new parts.',
      ],
    },
  },
  {
    version: '2.13.1',
    date: '2026-12-21',
    status: 'published',
    summary: {
      ar: 'القارئ يخفي كل القوائم والأدوات (HUD) بضغطة مزدوجة، ويعيدها بضغطة مزدوجة أخرى، مع بقاء شريط رقم الفصل جزءاً من الواجهة المخفية.',
      en: 'The reader hides every menu and HUD control with a double tap and restores them with another double tap, including the chapter pill.',
    },
    features: {
      ar: [
        'الضغط مرتين في أي مكان داخل القارئ يخفي كل HUD: شريط الفصل، شريط الأدوات، التكبير، شريط الصفحات، وشريط التقدم.',
        'الضغط مرتين مرة أخرى يعيد كل الأدوات، وتبقى مخفية حتى تختار إظهارها بدل أن تعود تلقائياً عند تحريك المؤشر أو التمرير.',
        'في وضع الصفحات، الضغطة الواحدة ما زالت تقلب الصفحة، والضغطة المزدوجة تلغي قلب الصفحة وتتحكم في HUD.',
      ],
      en: [
        'Double-tapping anywhere in the reader hides every HUD element: the chapter pill, tool rail, zoom control, page rail, and progress bar.',
        'Another double tap restores everything. The HUD now stays hidden until you choose to show it instead of reappearing on pointer movement or scroll.',
        'In paged mode, a single tap still turns the page, while a double tap cancels that page turn and toggles the HUD.',
      ],
    },
    fixes: {
      ar: [
        'شريط رقم الفصل أصبح يختفي مع بقية HUD بدل أن يبقى ظاهراً دائماً.',
        'إغلاق أي قائمة أو نافذة مفتوحة عند إخفاء الواجهة.',
      ],
      en: [
        'The chapter pill now hides with the rest of the HUD instead of staying permanently visible.',
        'Any open panel or translation sheet closes when the HUD is hidden.',
      ],
    },
  },
  {
    version: '2.13.0',
    date: '2026-12-21',
    status: 'published',
    summary: {
      ar: 'صفحة الأحدث أعيد تصميمها بالكامل، وكل أسماء العمل تظهر في صفحته، وتسميات المقدمة والخاتمة أصبحت تلقائية، والبحث يجد الأعمال بأي اسم.',
      en: 'Latest is fully redesigned, every work name is available on its page, prologue/finale labels are automatic, and search finds works by any name.',
    },
    features: {
      ar: [
        'بطاقات الأحدث تعرض رقم آخر فصل أو حلقة على الغلاف، وتاريخ الإضافة وكم مضى عليه.',
        'صفحة الأحدث تجمع الآن فصول المانجا وتحديثاتها، مع فلترة وترتيب أوضح وتصميم متناسق مع بقية التطبيق.',
        'صفحة العمل تعرض الاسم الرئيسي وتحته الاسم الثاني، وبالضغط عليه تظهر كل الأسماء (إنجليزي، روماجي، أصلي، مترادفات) مع بحث فوري بأي اسم.',
        'تسميات تلقائية ذكية للفصول: المقدمة / الفصل 0، الخاتمة، نهاية الموسم، ونهاية العمل، مع أسماء عربية وإنجليزية.',
        'الأعمال الصينية والكورية تعرض الاسم الإنجليزي أولاً، والاسم الأصلي يبقى متاحاً ضمن كل الأسماء.',
      ],
      en: [
        'Latest cards show the last chapter/episode number on the cover plus the release date and how long ago it was added.',
        'Latest now includes manga chapter updates alongside anime, with clearer filtering, sorting, and a design that matches the rest of the app.',
        'The work page shows the main title with a second name underneath; tapping it lists every known name (English, romaji, native, synonyms) with instant search by any of them.',
        'Automatic smart chapter labels: prologue / chapter 0, finale, season finale, and series finale, in Arabic and English.',
        'Chinese and Korean works show the English name first while the native title stays available in the full name list.',
      ],
    },
    fixes: {
      ar: [
        'زر المتابعة يفتح دائماً فصلاً متاحاً، ولا يعلق على فصل محذوف أو غير متاح.',
        'العودة إلى الموقع تحافظ على الصفحة ومكان التمرير بدل القفز إلى الأعلى.',
        'إصلاحات في البحث والأحدث وتحميل فصول MangaDex والأداء العام.',
      ],
      en: [
        'Continue always opens an available chapter instead of getting stuck on a removed or unavailable one.',
        'Returning to the site keeps the page and scroll position instead of jumping to the top.',
        'Search, Latest, MangaDex chapter loading, and general performance fixes.',
      ],
    },
  },
  {
    version: '2.12.8',
    date: '2026-12-21',
    status: 'published',
    summary: {
      ar: 'قائمة الفصول في القارئ تُفتح وتُغلق بضغطة واحدة، وقسم المكتبة في الأحدث يعرض كل الأعمال التي تتابعها حالياً.',
      en: 'The reader chapter list opens and closes with one tap, and the Latest library tab shows every work you currently follow.',
    },
    fixes: {
      ar: [
        'زر قائمة الفصول وزر رقم الفصل في القارئ أصبحا يفتحان القائمة ويغلقانها بنفس الضغطة، وكذلك اختصار L.',
        'شريط رقم الفصل يبقى ظاهراً في القارئ، فلم تعد تحتاج ضغطة أولى لإظهار الأدوات ثم ضغطة ثانية لفتح القائمة.',
        'قسم المكتبة في صفحة الأحدث أصبح قائمة مكتبة فعلياً: يعرض كل عمل بحالة «يشاهد حالياً» أو «يقرأ حالياً» حتى لو لم يصدر له فصل أو حلقة جديدة.',
        'الأعمال التي لا تملك معرّف MAL لم تعد تُستبعد من قسم المكتبة، ويُستخدم معرّف العمل الصحيح لفتح صفحتها.',
      ],
      en: [
        'The reader chapter-list button and chapter-number pill now toggle the list open and closed with the same tap, including the L shortcut.',
        'The chapter-number pill stays visible in the reader, so opening the list no longer needs one tap to reveal the tools and a second to open it.',
        'The Latest library tab is now a real library view: it shows every work marked Watching or Reading even when it has no new episode or chapter.',
        'Works without a MAL id are no longer excluded from the library tab, and the correct work id is used to open their page.',
      ],
    },
  },
  {
    version: '2.12.7',
    date: '2026-12-20',
    status: 'published',
    summary: {
      ar: 'تغيير حالة العمل في المكتبة أصبح فورياً في كل الصفحات، وعلامات المشاهدة والقراءة أصبحت مرتبطة بالحساب نفسه.',
      en: 'Library status changes are now instant everywhere, and watched/read marks belong to the account itself.',
    },
    features: {
      ar: [
        'تغيير حالة العمل في المكتبة أصبح فورياً في كل الأماكن: المكتبة، صفحة العمل، بطاقات Latest، المتابعة، والإحصائيات، بدون إعادة تحميل.',
        'الحالة الجديدة تُحفظ في حسابك أولاً وتُرسل للسحابة في الخلفية، وإذا وصل تحديث قديم أثناء الكتابة لا يستطيع إرجاع الحالة السابقة.',
        'مزامنة لحظية لتغييرات المكتبة بين الأجهزة عند توفر Realtime، ومزامنة تلقائية عند العودة إلى التطبيق أو عودة الاتصال.',
        'علامة «تمت المشاهدة» وعلامة «تمت القراءة» تُحفظ الآن في حسابك، فتظهر على أي جهاز تسجّل الدخول منه بدل أن تبقى محلية على هذا المتصفح فقط.',
        'عند تسجيل الدخول يتم دمج علامات هذا الجهاز مع علامات الحساب بدون فقدان تقدم أي منهما، ثم تُرفع العلامات المحلية القديمة إلى الحساب.',
        'مزامنة تلقائية بعد كل تعديل، مع الاحتفاظ بنسخة محلية فورية حتى تعمل العلامات بدون إنترنت ثم تُرفع عند عودة الاتصال.',
      ],
      en: [
        'Changing a work\'s library status is now instant everywhere: Library, work page, Latest cards, Following and statistics, with no reload.',
        'The new status is saved to your account first and written to the cloud in the background; a slower old read can no longer restore the previous status.',
        'Library changes sync live between devices when Realtime is available, and automatically when the app regains focus or the connection returns.',
        'The watched and read marks are now saved to your account, so they appear on any device you sign in from instead of staying only in this browser.',
        'Signing in merges this device\'s marks with the account marks without losing either side, then uploads any older local marks to the account.',
        'Marks sync automatically after every change, while an immediate local copy keeps them working offline and uploads when the connection returns.',
      ],
    },
    fixes: {
      ar: [
        'اختصارات بطاقات Latest أصبحت EP وCH بالإنجليزية دائماً بدل «ح» و«ف» في الواجهة العربية.',
        'كل الأرقام في الواجهة العربية تُعرض الآن بالأرقام الإنجليزية (0-9) في التواريخ والوقت النسبي والإحصائيات، مع بقاء الكلمات عربية.',
        'شارة رقم الفصل/الحلقة على الغلاف تُعرض باتجاه LTR حتى لا ينقلب ترتيب EP/CH مع الرقم داخل الصفحة العربية.',
      ],
      en: [
        'Latest card labels now always read EP and CH in English instead of switching to Arabic abbreviations.',
        'Every number in the Arabic interface now uses Western digits (0-9) in dates, relative time and statistics, while the surrounding words stay Arabic.',
        'The chapter/episode badge on covers is rendered LTR so EP/CH and the number never reorder inside an RTL page.',
      ],
    },
  },
  {
    version: '2.12.6',
    date: '2026-12-20',
    status: 'published',
    summary: {
      ar: 'تحسين تحميل أغلفة بطاقات Latest عند ضغط طلبات الصور على خادم MangaDex.',
      en: 'Improved Latest card cover loading when MangaDex rate-limits a burst of image requests.',
    },
    fixes: {
      ar: [
        'إعادة محاولة تحميل غلاف MangaDex مرة واحدة بعد انتهاء دفعة الطلبات قبل الانتقال إلى مصدر آخر.',
        'تجربة حجم غلاف أصغر أو الملف الأصلي عند غياب نسخة 512 بكسل.',
      ],
      en: [
        'MangaDex covers are retried once after the request burst finishes before falling back to another source.',
        'A smaller cover size or the original file is tried when the 512px version is missing.',
      ],
    },
  },
  {
    version: '2.12.5',
    date: '2026-12-20',
    status: 'published',
    summary: {
      ar: 'قوائم الفصول والحلقات أصبحت كاملة لكل الأعمال، وتتحدث تلقائياً عند نزول فصل أو حلقة جديدة.',
      en: 'Chapter and episode lists are now complete for every work and refresh automatically when a new release appears.',
    },
    improvements: {
      ar: [
        'صفحات الأعمال غير المدرجة في MAL تعرض الآن كل أرقام الفصول حتى العدد الرسمي للعمل، مع تمييز الفصول غير المتوفرة بدل إخفائها.',
        'تحديث تلقائي للفصول كل دقيقتين وعند الرجوع إلى التطبيق، بدون إظهار شاشة تحميل أو حذف القائمة الحالية.',
        'تحديث تلقائي لعدد الحلقات والفصول وحالة العمل من AniList كل خمس دقائق وعند العودة للتطبيق.',
        'تقليل مدة الاحتفاظ المؤقت لبيانات AniList إلى 10 دقائق وعدد الفصول الأخير إلى 30 دقيقة، حتى تظهر الإضافات الجديدة بسرعة.',
        'قائمة حلقات الأنمي تجلب عناوين الحلقات لعدد أكبر من الصفحات، بما يشمل الأعمال الطويلة مثل One Piece.',
        'تحسين غلاف بطاقات Latest: عند فشل صورة MangaDex يتم تجربة أحجام أخرى قبل الانتقال إلى مصدر بديل.',
      ],
      en: [
        'Works with no MAL page now show every chapter number up to the official total, with unavailable chapters marked instead of hidden.',
        'Chapters refresh automatically every two minutes and whenever the app becomes visible again, without a loading screen or clearing the current list.',
        'AniList episode/chapter counts and status refresh every five minutes and when the app becomes visible again.',
        'AniList data is cached for 10 minutes instead of 6 hours, and the latest chapter number for 30 minutes, so new releases appear faster.',
        'The anime episode list loads titles for more pages, including long-running works such as One Piece.',
        'Latest card covers now try other MangaDex sizes before falling back to another source when an image fails.',
      ],
    },
  },
  {
    version: '2.12.4',
    date: '2026-12-20',
    status: 'published',
    summary: {
      ar: 'صفحات الأعمال غير المدرجة في MAL أصبحت بنفس تصميم وقواعد الصفحات الأصلية.',
      en: 'Works with no MAL page now follow the same design and rules as the original work pages.',
    },
    improvements: {
      ar: [
        'نفس الغلاف والغلاف الخلفي الضبابي، ونفس مكان الملصق والعنوان والشارات.',
        'نفس صف الأزرار: متابعة القراءة/المشاهدة، المفضلة، الإشعارات، ثم زر المكتبة بالعرض الكامل.',
        'نفس التبويبات: نظرة عامة، الفصول/الحلقات، الشخصيات، الإحصائيات.',
        'نظرة عامة بنفس بطاقة القصة وبطاقات المعلومات والشعارات وروابط التصنيفات.',
        'نفس قواعد المحتوى للبالغين، ونفس تخزين التقدم والعلامات، ونفس صفحة القارئ.',
        'صفحات الحلقات تستخدم نفس قائمة الحلقات الأصلية، وصفحات الفصول تستخدم نفس لوحة الفصول.',
        'الصفحة تفتح بملء الشاشة بدون شريط التنقل العام، مثل الصفحات الأصلية تماماً.',
        'تبويب الإحصائيات يعرض حالة فارغة واضحة بدل رسالة خطأ للأعمال غير المدرجة في MAL.',
      ],
      en: [
        'The same poster, blurred backdrop, title placement and badges.',
        'The same action row: continue reading/watching, favorite, notifications, then the full-width library button.',
        'The same tabs: Overview, Chapters/Episodes, Characters, Statistics.',
        'An overview with the same synopsis card, information cards, genre chips and source card.',
        'The same adult-content rules, progress/read-mark storage and reader page.',
        'Episode pages use the original episode list, and chapter pages use the original chapter panel.',
        'The page opens fullscreen without the global header, exactly like the original pages.',
        'The Statistics tab shows a clear empty state instead of an error for works with no MAL id.',
      ],
    },
  },
  {
    version: '2.12.3',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'إصلاح صفحات الأعمال غير المدرجة في MyAnimeList، بما فيها ترتيب الفصول وتكرارها وعرض القصة.',
      en: 'Fixes for works that have no MyAnimeList page, including chapter ordering, duplicate chapters, and synopsis layout.',
    },
    fixes: {
      ar: [
        'ترتيب الفصول أصبح صحيحاً دائماً: زر «الأحدث» يعرض آخر فصل في الأعلى مهما كان ترتيب المصدر.',
        'إزالة تكرار الفصل نفسه عند توفره بأكثر من لغة أو من أكثر من فريق ترجمة.',
        'إصلاح عرض القصة: لا فراغات كبيرة بين الأسطر، واتجاه النص الإنجليزي صحيح.',
        'زر السابق/التالي داخل قارئ الأعمال غير المدرجة في MAL أصبح بالاتجاه الصحيح.',
        'عند عدم توفر فصول على MangaDex تظهر رسالة واضحة مع زر للبحث في MangaDex بدل صفحة فارغة.',
        'مطابقة أدق بين عمل AniList وفصول MangaDex باستخدام معرّف AniList وليس الاسم فقط.',
      ],
      en: [
        'Chapter order is always correct: the Newest button shows the latest chapter at the top regardless of the source order.',
        'Removed duplicate chapters when the same chapter exists in multiple languages or from multiple scanlation groups.',
        'Fixed synopsis layout: no huge gaps between lines, and English text now renders in the correct direction.',
        'Previous/Next inside the reader for works with no MAL page now go in the correct direction.',
        'When MangaDex has no chapters, a clear message and a MangaDex search button appear instead of an empty page.',
        'More accurate AniList-to-MangaDex matching using the AniList id, not only the title.',
      ],
    },
  },
  {
    version: '2.12.2',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'إصلاح خطأ فتح المشغل بعد التحديث، وإصلاح تعذر الاتصال بالخادم عند تسجيل الدخول.',
      en: 'Fixed the player failing after an update and the login connection error.',
    },
    improvements: {
      ar: [
        'الاحتفاظ بملفات البناء السابقة على الموقع، حتى تعمل الصفحات المفتوحة قبل التحديث دون أخطاء.',
        'عند فشل تحميل أي جزء من التطبيق بعد تحديث، يتم تحديث الصفحة تلقائياً مرة واحدة بدل إظهار رسالة الخطأ.',
        'البناء الإنتاجي أصبح متصلاً بخادم الإنتاج الصحيح بدل رابط التطوير المحلي، لذلك تسجيل الدخول يعمل مرة أخرى.',
      ],
      en: [
        'Previous build chunks are kept on the site so tabs opened before a deploy keep working.',
        'If any app chunk fails to load after a deploy, the page reloads once automatically instead of showing an error.',
        'Production builds now use the real production backend instead of the local dev proxy, so login works again.',
      ],
    },
  },
  {
    version: '2.12.1',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'صفحة Latest مكتملة للمانجا، أسماء بديلة قابلة للفتح لكل عمل، تسميات تلقائية للمقدمة ونهاية الموسم/العمل، وقائمة حلقات للأعمال غير المدرجة في MAL.',
      en: 'A complete manga Latest feed, expandable alternate titles for every work, automatic prologue/season-finale/series-finale labels, and episode lists for works with no MAL page.',
    },
    features: {
      ar: [
        'كل عمل أصبح له اسم رئيسي واسم ثانوي صغير تحته؛ الضغط عليه يعرض كل أسماء العمل (الإنجليزية، الروماجي، الأصلية، المرادفات) مع دمجها كلها في البحث.',
        'تسميات ذكية على الفصل/الحلقة: Prologue أو Trailer للفصل 0، Season 3 finale لنهاية الموسم، Series finale لنهاية العمل، بالإضافة إلى Recap وExtra وEpilogue عند توفر الدلائل.',
        'صفحة Latest تعرض فصول المانجا فعلياً، مع رقم آخر فصل على الغلاف وتاريخ نزوله والوقت المنقضي منذ نزوله.',
        'صفحة الحلقات أصبحت بعرضين: شبكة أرقام مضغوطة وقائمة تفصيلية، مع الحلقة الحالية وأزرار السابق/التالي والبحث والفلاتر.',
        'الأعمال الموجودة في AniList فقط أصبح لها قائمة حلقات كاملة، وروابط الحلقات الرسمية عند توفرها.',
        'تحسين تخطيط صفحة Latest وتبويباتها وتوحيد شكلها مع بقية التطبيق.',
      ],
      en: [
        'Every work now has a primary title with a smaller alternate title beneath it; tapping it opens the full list of names (English, romaji, native, synonyms), all merged into search.',
        'Automatic chapter/episode labels: Prologue or Trailer for chapter 0, Season 3 finale for a season ending, Series finale for a work ending, plus Recap, Extra and Epilogue when the data supports it.',
        'The Latest page now actually shows manga chapters, with the newest chapter number stamped on the cover plus its release date and relative age.',
        'The episode page has two views: a compact number grid and a detailed list, with the current episode, previous/next controls, search and filters.',
        'AniList-only works now get a full episode list and official episode links when available.',
        'Polish for the Latest page layout, tabs and overall consistency with the rest of the app.',
      ],
    },
    improvements: {
      ar: [
        'التمرير أصبح محفوظاً عند التنقل بين الصفحات، وعند تحديث الصفحة، وعند الرجوع إلى الموقع بعد الخروج منه.',
        'البحث في Discover أصبح أدق: لا يظهر إجمالي وهمي، ولا زر Retry أو مؤشر تحميل لا نهائي بعد نتيجة بحث مطابقة.',
      ],
      en: [
        'Scroll position is now kept across page navigation, page refreshes and returning to the site after leaving it.',
        'Discover search is more accurate: no false result totals and no stray Retry button or endless spinner after an exact search result.',
      ],
    },
    fixes: {
      ar: [
        'أغلفة المانجا الفاشلة من MangaDex تنتقل تلقائياً إلى MAL ثم AniList بدل بقاء بطاقة فارغة.',
        'إصلاح اتجاه صفوف الصفحة الرئيسية في الواجهة الإنجليزية، ودعم فتح الأعمال غير المدرجة في MAL من تلك الصفوف.',
        'إزالة تكرار بطاقات Latest ومنع ظهور أرقام/تواريخ خاطئة للأعمال بدون MAL.',
      ],
      en: [
        'Failed MangaDex manga covers now fall back to MAL and then AniList instead of leaving an empty card.',
        'Fixed Home row direction in the English UI and enabled opening no-MAL works from those rows.',
        'Removed duplicate Latest cards and prevented incorrect numbers/dates for works without a MAL id.',
      ],
    },
  },
  {
    version: '2.12.0',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'إكمال دعم أعمال AniList غير المدرجة في MAL: إضافة للمكتبة، مفضلة، إشعارات حلقات/فصول جديدة، وتتبّع تقدّم القراءة — بالإضافة لإصلاح فلتر التقييم في اكتشف.',
      en: 'Completed support for AniList-only (no-MAL) works: library add, favorites, new-episode/chapter notifications, and reading-progress tracking -- plus a fix for the rating filter on Discover.',
    },
    features: {
      ar: [
        'عمل مثل "Magic Emperor" الموجود في AniList بلا صفحة MAL يمكن الآن إضافته للمكتبة، تفضيله، وتفعيل إشعاراته من صفحة تفاصيله مباشرة، تماماً كأي عمل آخر.',
        'التطبيق يفحص هذه الأعمال في الخلفية تلقائياً ويرسل إشعاراً عند صدور حلقة أو فصل جديد، بنفس آلية الأعمال المدرجة في MAL.',
        'قراءة فصول المانجا لهذه الأعمال تُحفظ الآن في "متابعة القراءة" مثل أي عمل آخر.',
      ],
      en: [
        'A work like "Magic Emperor" that exists on AniList with no MAL page can now be added to the library, favorited, and have its notifications toggled directly from its detail page, exactly like any other work.',
        'The app now automatically checks these works in the background and sends a notification when a new episode or chapter is released, the same as MAL-listed works.',
        'Manga reading progress for these works is now saved to Continue Reading like any other work.',
      ],
    },
    improvements: {
      ar: [],
      en: [],
    },
    fixes: {
      ar: [
        'فلتر الحد الأدنى للتقييم (★6+/7+/8+/9+) لم يكن يعمل إطلاقاً في صفحة اكتشف تحديداً رغم ظهوره في بقية الصفحات -- تم إصلاحه وأصبح يعمل هناك أيضاً.',
        'إصلاح روابط التفاصيل المبنية يدوياً في أكثر من 10 أماكن بالتطبيق (المكتبة، المفضلة، الإشعارات، متابعة المشاهدة...) بحيث لا تنكسر عند التعامل مع أعمال AniList غير المدرجة في MAL.',
      ],
      en: [
        'The minimum-rating filter (★6+/7+/8+/9+) was silently dead specifically on the Discover page, even though every other page already had it -- fixed, now works there too.',
        'Fixed hand-built detail-page links in over 10 places across the app (Library, Favorites, notifications, Continue Watching...) so they no longer break for AniList-only (no-MAL) works.',
      ],
    },
  },
  {
    version: '2.11.11',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'إعادة بناء البحث: الآن يشمل أعمالاً موجودة في AniList وغير مدرجة إطلاقاً في MyAnimeList، مع صفحة تفاصيل وقراءة فصول لها.',
      en: 'Rebuilt search: now surfaces works AniList knows about that were never listed on MyAnimeList at all, with a detail page and chapter reading for them.',
    },
    features: {
      ar: [
        'عمل مثل "Magic Emperor" (Mo Huang Da Guanjia) موجود في AniList لكن بلا صفحة MAL إطلاقاً — سابقاً كان يختفي تماماً من نتائج البحث (في البحث السريع وصفحة Discover) لأن كل مصدر كان يشترط وجود ربط MAL. الآن يظهر في النتائج، وله صفحة تفاصيل مستقلة (غلاف، قصة، نوع)، وللمانجا منها قائمة فصول حقيقية من MangaDex يمكن قراءتها داخل التطبيق.',
        'هذا الحل إضافي بالكامل: كل عمل موجود أصلاً على MAL يعمل تماماً كما كان (نفس الروابط، نفس بيانات المكتبة) — لا توجد مخاطرة على البيانات الحالية. إضافة هذه الأعمال للمكتبة والإشعارات لم تُفعّل بعد (مرحلة لاحقة).',
      ],
      en: [
        'A work like "Magic Emperor" (Mo Huang Da Guanjia) exists on AniList but has no MAL page at all -- previously it vanished completely from search (both quick search and the Discover page) because every source required a MAL cross-reference. It now appears in results, gets its own detail page (cover, synopsis, format), and for manga gets a real MangaDex chapter list readable inside the app.',
        'This is a fully additive fix: every work that already has a MAL page behaves exactly as before (same links, same library data) -- no risk to existing data. Adding these works to the library or notifications isn\'t enabled yet (a later stage).',
      ],
    },
    improvements: {
      ar: [
        'البحث الموحد الجديد يستعلم من Jikan وAniList بالتوازي ويدمج النتائج، ولا يعتبر البحث فاشلاً إلا إذا تعطّل المصدران معاً -- إصلاح لمشكلة ظهور "لا نتائج" أحياناً رغم وجود نتائج من أحد المصدرين.',
      ],
      en: [
        'The new unified search queries Jikan and AniList in parallel and merges the results, only treating the search as failed if BOTH sources are unreachable -- fixes an issue where search sometimes falsely showed no results even though one source had them.',
      ],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.11.10',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'إصلاح جذري لتفتت السلاسل في المكتبة: التجميع الآن يعتمد على بيانات العلاقات الحقيقية من AniList بدل مطابقة النص.',
      en: 'Root-cause fix for library series fragmentation: grouping now relies on real AniList relation data instead of text matching.',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: [
        'صفحتا الأنمي والمانجا المنفصلتان كانتا تجمّعان أجزاء السلسلة بمطابقة نصية هشة لعنوان العمل فقط (وليس بمعرّف السلسلة الحقيقي كما في المكتبة الموحدة) — الآن تستخدمان نفس معرّف السلسلة (franchiseId) المبني على علاقات AniList الفعلية (تتابع/جزء سابق/قصة جانبية)، فيجتمع الجزء الأول والموسم الأخير مثلاً في بطاقة واحدة حتى لو اختلفت صياغة العنوانين تمامًا.',
        'نافذة "إضافة باقي السلسلة" التي تظهر عند إضافة عمل جديد كانت تضع معرّف السلسلة فقط عند الموافقة الصريحة على إضافة بقية الأجزاء — أما عند التجاهل أو الإغلاق أو اختيار "لاحقاً" فكان العمل يبقى بلا معرّف سلسلة، معتمدًا على مطابقة النص إلى الأبد. الآن يتم وسم العمل (وأي أجزاء أخرى موجودة أصلاً في المكتبة) بمعرّف السلسلة الصحيح فورًا بغض النظر عن قرار المستخدم بإضافة البقية أو تجاهلها.',
      ],
      en: [
        'The separate Anime and Manga pages were grouping a series\' parts by a fragile text match on the title only (not the real franchise id used by the unified Library) — they now share the same franchiseId built from AniList\'s actual relation graph (sequel/prequel/side-story), so a first season and a final season group into one card even when their titles look nothing alike.',
        'The "add the rest of the series" popup shown after adding a new work previously only tagged the franchise id on explicit approval -- dismissing it, closing it, or choosing "later" left the work with no franchise id, relying on text matching forever. It now tags the work (and any siblings already in the library) with the correct franchise id immediately, regardless of whether the user chooses to add the rest right now.',
      ],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.11.9',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'إضافة زر تبديل اللغة أثناء مشاهدة حلقة أو قراءة فصل من مصدر خارجي، مع البقاء عند نفس الموضع.',
      en: 'Added a language-switch button while watching an episode or reading an externally-sourced chapter, resuming at the same spot.',
    },
    features: {
      ar: [
        'زر تبديل اللغة/المصدر أصبح متاحًا الآن أثناء مشاهدة حلقة أنمي (وليس فقط لفصول المانجا من MangaDex كما كان سابقًا) — يبدّل المصدر فورًا للغة الأخرى ويحاول استئناف الفيديو من نفس اللحظة تقريبًا بدلاً من البدء من الصفر.',
        'الفصول المقروءة من مصادر خارجية (غير MangaDex) أصبحت تستخدم نفس قائمة لغة القارئ وزر التبديل الموجودين في قارئ المانجا، بدلاً من عدم وجود أي خيار تبديل لغة إطلاقًا.',
      ],
      en: [
        'The language/source-switch button is now available while watching an anime episode too (previously only MangaDex-hosted manga chapters had it) — it swaps to the other language\'s source right away and tries to resume the video near the same moment instead of restarting from zero.',
        'Chapters read from external (non-MangaDex) sources now use the same reader language menu and switch button as MangaDex chapters, instead of having no language-switch option at all.',
      ],
    },
    improvements: { ar: [], en: [] },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.11.8',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'ترتيب المصادر حسب لغة القراءة المفضلة أثناء جلبها.',
      en: 'Sources are sorted by your preferred reading language while they load.',
    },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: {
      ar: [
        'رتّبت قائمة المصادر أثناء جلبها الحي حسب لغة القراءة المفضلة للحساب (العربية أولاً), مثل باقي أجزاء صفحة العمل، بدلاً من ترتيبها بأولوية المصدر وحدها.',
      ],
      en: [
        'The source list shown while it is still being fetched live now sorts by the account\'s preferred reading language (Arabic first), matching the rest of the work page, instead of by raw source priority alone.',
      ],
    },
  },
  {
    version: '2.11.7',
    date: '2026-12-19',
    status: 'published',
    summary: {
      ar: 'ترجمة خيارات المظهر في الإعدادات — كانت تظهر بالعربية دائمًا بغض النظر عن لغة الحساب.',
      en: 'Translated the Appearance options in Settings — they always showed in Arabic regardless of the account language.',
    },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: {
      ar: [
        'أسماء اللون الرئيسي، الخلفية، حجم البطاقات، حجم الخط، شكل الزوايا، لغة أسماء الأعمال، وصفحة البداية في الإعدادات كانت نصوصًا عربية ثابتة لا تتغير أبدًا مهما كانت لغة الحساب — أصبحت الآن تُترجم مثل باقي الإعدادات.',
      ],
      en: [
        'The names shown for accent color, background, card size, font size, corner shape, title language, and start page in Settings were hardcoded Arabic text that never changed regardless of the account language — they now translate like the rest of Settings.',
      ],
    },
  },
  {
    version: '2.11.6',
    date: '2026-12-18',
    status: 'published',
    summary: {
      ar: 'إصلاح فلتر السنة الذي كان يطابق سنوات خاطئة اعتمادًا على ملاحظاتك الشخصية أو العناصر بلا تاريخ معروف.',
      en: "Fixed the year filter, which could match the wrong year based on your personal notes or items with no known date.",
    },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: {
      ar: [
        'فلتر السنة في المكتبة كان يبحث احتياطيًا داخل حقل "ملاحظاتك" الحر عندما لا يتوفر تاريخ إصدار، فأي رقم مشابه لسنة داخل ملاحظة شخصية (مثل تاريخ مشاهدتك أو عدد حلقة) كان يمكن أن يُطابق فلتر سنة خاطئ. لم يعد الفلتر يلمس الملاحظات إطلاقًا.',
        'في صفحات أخرى (مثل "الأحدث")، كانت العناصر التي لا تحمل تاريخ إصدار معروف تُحسب تلقائيًا كأنها من سنة 1970 بدل أن تُستبعد من فلتر السنة بشكل صحيح.',
      ],
      en: [
        'The library\'s year filter fell back to searching your freeform personal notes when no release date was available, so any year-like number in a note (a watch date, an episode count) could falsely match a year filter. The filter no longer touches notes at all.',
        'On other pages (like Latest), items with no known release date were silently treated as if they were from 1970 instead of correctly being excluded from a year filter.',
      ],
    },
  },
  {
    version: '2.11.5',
    date: '2026-12-18',
    status: 'published',
    summary: {
      ar: 'إصلاح بحث 3asq الذي كان يُرجع دائمًا "لا توجد نتائج"، وتحسين موثوقية قراءة الفصول/الحلقات من مصادر خارجية مثل witanime.',
      en: 'Fixed 3asq search always returning "no results", and improved the reliability of fetching chapters/episodes from external sources like witanime.',
    },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: {
      ar: [
        'بحث موقع 3asq.online كان يفتقد معامل post_type=wp-manga الذي يتطلبه الموقع، فكان يُرجع "لا توجد نتائج" حتى لأعمال موجودة فعلاً (مثل ون بيس) — تمت إضافته.',
        'نظام جلب صفحات المصادر الخارجية (مثل witanime) كان يستخدم مؤقّتًا واحدًا مشتركًا لكل محاولات الاتصال الثلاث (مباشر ثم بروكسي ثم قارئ)، فإذا فشلت أول محاولتين بسرعة كان الوقت المتبقي غير كافٍ للمحاولة الثالثة الناجحة فعليًا، فينتهي الاتصال بالفشل رغم أن المصدر يعمل. أصبح لكل محاولة مهلتها الخاصة.',
        'موقع witanime يستخدم تحققًا أمنيًا (Cloudflare) يمنع طريقة البروكسي المباشرة من الوصول إليه؛ أصبح النظام يتخطى هذه المحاولة غير المجدية وينتقل مباشرة للطريقة التي تنجح فعلاً، مما يوفر وقتًا ثمينًا ضمن المهلة المتاحة.',
      ],
      en: [
        "3asq.online's search was missing the post_type=wp-manga parameter the site requires, so it returned \"no results\" even for titles that definitely exist (e.g. One Piece) — this is now added.",
        'The external-source page-fetching system shared a single timeout across all three connection attempts (direct, then proxy, then reader), so if the first two failed quickly there often wasn\'t enough time left for the third attempt to actually succeed, and the whole request failed even though the source was working. Each attempt now gets its own timeout window.',
        "witanime sits behind a Cloudflare security check that the plain proxy method can never get past; the system now skips that doomed attempt and goes straight to the method that actually works, saving valuable time within the overall budget.",
      ],
    },
  },
  {
    version: '2.11.4',
    date: '2026-12-18',
    status: 'published',
    summary: {
      ar: 'نافذة التحديثات وقسم "ما الجديد" في الإعدادات يتبعان لغة حسابك الآن بدل أن يكونا عربياً دائماً.',
      en: 'The update popup and the "What\'s new" section in Settings now follow your account language instead of always showing Arabic.',
    },
    features: { ar: [], en: [] },
    improvements: {
      ar: [
        'كل تحديث قادم سيُكتب بالعربية والإنجليزية معاً، فتظهر نافذة التحديث وقسم "ما الجديد" في الإعدادات دائماً بنفس لغة حسابك الحالية.',
      ],
      en: [
        "Every future update is now written in both Arabic and English, so the update popup and the \"What's new\" section in Settings always match your current account language.",
      ],
    },
    fixes: { ar: [], en: [] },
  },
  {
    version: '2.11.3',
    date: '2026-12-18',
    status: 'published',
    summary: {
      ar: 'إصلاح صفحة العمل والفصول التي لا تظهر أبداً لبعض أعمال المانجا (خصوصاً المانها الصينية) عند فتحها من البحث.',
      en: "Fixed the work page and chapters never showing for some manga (especially Chinese manhua) opened from search.",
    },
    features: { ar: [], en: [] },
    improvements: { ar: [], en: [] },
    fixes: {
      ar: [
        'عند فتح عمل من نتائج البحث، لم تكن بياناته الأساسية (العنوان والغلاف) تُحفظ مسبقاً كما يحدث في كل صفحات التطبيق الأخرى (المكتبة، الرئيسية، المواسم...). هذا كان يعني أنه لو تأخر أو فشل رد MyAnimeList لحظياً، ولم يكن لدى AniList ربط مباشر بمعرّف العمل (وهذا شائع تحديداً مع أعمال المانها الصينية التي لا ترتبط دائماً بصفحة MAL على AniList)، كانت صفحة العمل بأكملها — والفصول معها — تبقى فارغة بلا أي بديل، حتى بعد إعادة المحاولة. الآن تُحفظ بيانات البطاقة فور الضغط عليها من البحث، تماماً كبقية الصفحات، فتظهر صفحة العمل فوراً (ثم تُستكمل الفصول من المصادر المباشرة) حتى في حال تعذّر الاتصال بـ MyAnimeList أو AniList معاً.',
        'إضافة "مانها" (Manhua) إلى قائمة ترتيب الأنواع في المكتبة — كانت مفقودة رغم وجود "مانها" و"Manhwa"، ما كان قد يضعها في ترتيب غير متوقع ضمن بطاقات السلاسل المختلطة.',
      ],
      en: [
        "When a work was opened from search results, its basic info (title, cover) wasn't pre-saved the way every other page in the app already does (Library, Home, Seasons...). So if MyAnimeList's live reply was briefly slow or failed, and AniList had no direct cross-reference for that work's id (common specifically for Chinese manhua, which aren't always linked to a MAL page on AniList), the whole work page — and its chapters with it — stayed blank with no fallback at all, even after retrying. The card's info is now saved the instant it's tapped from search, exactly like every other page, so the work page now shows instantly (with chapters then filling in from direct sources) even if both MyAnimeList and AniList are unreachable.",
        'Added the missing "Manhua" to the library\'s type-ordering list — "Manhwa" was already there but "Manhua" wasn\'t, which could place it out of order inside mixed-type franchise cards.',
      ],
    },
  },
  {
    version: '2.11.2',
    date: '2026-12-18',
    status: 'published',
    summary: 'زر رجوع فوري، وإصلاح غلاف وترتيب بطاقات السلاسل في المكتبة.',
    features: [],
    improvements: [
      'زر الرجوع أصبح فورياً دون أي تأخير بصري عند العودة لصفحة سابقة.',
    ],
    fixes: [
      'غلاف بطاقة السلسلة في المكتبة أصبح يعرض أحدث عمل من خط السلسلة الرئيسي فقط (أحدث فلم لسلسلة الأفلام، وأحدث عمل تلفزيوني لسلسلة التلفاز) بدلاً من أي عمل أحدث حتى لو كان جانبياً (أوفا أو خاصة).',
      'الأعمال المُضافة تلقائياً عبر "إضافة السلسلة كاملة" أصبحت تحمل تاريخ إصدارها الحقيقي، فيترتب جزء السلسلة بالتاريخ الصحيح بدلاً من ترتيب عشوائي.',
    ],
  },
  {
    version: '2.11.1',
    date: '2026-12-18',
    status: 'published',
    summary: 'إصلاح عطل برمجي خطير كان يوقف تحميل قائمة الحلقات ولوحة Nova.',
    features: [],
    improvements: [],
    fixes: [
      'إصلاح عطل كان يوقف قائمة الحلقات (عرض قائمة وعرض شبكي) كلما كان للحلقة عنوان رسمي، بسبب متغيّر برمجي داخلي كان يتعارض مع دالة الترجمة.',
      'إصلاح عطل مشابه كان يوقف لوحة Nova عند حدوث أي خطأ في الاتصال أو الرد (مثل انقطاع الشبكة أو عدم تسجيل الدخول).',
      'إصلاح عطل مشابه كان قد يوقف قسم "آخر الإصدارات" عند انتهاء مهلة تحميل البيانات دون نتائج.',
    ],
  },
  {
    version: '2.11.0',
    date: '2026-12-18',
    status: 'published',
    summary: 'لغة التطبيق أصبحت مرتبطة بالحساب وتتبع لغة الجهاز تلقائياً.',
    features: [
      'عند أول استخدام للتطبيق على أي جهاز، تُختار اللغة تلقائياً حسب لغة الجهاز (عربي أو إنجليزي) بدلاً من العربية دائماً.',
      'اختيار اللغة أصبح محفوظاً في حسابك: إذا غيّرت اللغة من جهاز، ستجدها نفسها عند الدخول من جهاز آخر لنفس الحساب.',
      'لغة الترجمة الافتراضية للحلقات والفصول ("تلقائي") كانت وما زالت تتبع لغة التطبيق المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.46',
    date: '2026-12-18',
    status: 'published',
    summary: 'إصلاح عطل في "تابع من حيث توقفت"، عرض صور الأخبار كاملة، ومرحلة خامسة وعشرون من الترجمة.',
    features: [
      'عشرات المكونات الصغيرة (بطاقة خبر العمل، قائمة سياق المكتبة، تغيير كلمة المرور، صفحتا الأنمي والمانجا، تقدّم الرتبة، شاشة الخطأ، عارض الصور، شبكة الحلقات، لوحة الإدارة، تحديث الإصدار، شريط الإجراءات المتعددة، وغيرها) أصبحت تتبع اللغة المختارة بالكامل.',
    ],
    improvements: [
      'صور الأخبار (في القائمة وصفحة التفاصيل) تُعرض الآن كاملة دون قص بدلاً من اقتصاص جزء منها.',
    ],
    fixes: [
      'إصلاح عطل كان يوقف تحميل الصفحة الرئيسية بسبب خطأ برمجي في شريط "تابع من حيث توقفت".',
    ],
  },
  {
    version: '2.10.45',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة رابعة وعشرون من الترجمة: الأخبار والإجراءات السريعة.',
    features: [
      'صفحة الأخبار: التصنيفات، أوقات النشر، وحالات التحميل/الفشل أصبحت تتبع اللغة المختارة.',
      'الإجراءات السريعة وقفل PIN والأقسام ذات الصلة أصبحت تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [
      'إصلاح عرض وقت النشر في صفحة تفاصيل الخبر ليتبع اللغة المختارة بدلاً من البقاء بالعربية دائماً.',
    ],
  },
  {
    version: '2.10.44',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة ثالثة وعشرون من الترجمة: الإعدادات والمكتبة.',
    features: [
      'صفحة الإعدادات: كل الأقسام والخيارات والتنبيهات أصبحت تتبع اللغة المختارة.',
      'صفحة المكتبة: تبويبات الحالة، شريط الإجراءات الجماعية، مجلد الفرنشايز، وزر إضافة للمكتبة أصبحت تتبع اللغة المختارة.',
      'لوحة نوفا ومشاهدة المصادر الرسمية أصبحتا تتبعان اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.43',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة ثانية وعشرون من الترجمة: تبويبات العمل، آخر الإصدارات، المجتمع، والإدارة.',
    features: [
      'تبويبات صفحة تفاصيل العمل: الشخصيات، قائمة الحلقات، الفرنشايز، والإحصائيات أصبحت تتبع اللغة المختارة.',
      'صفحة آخر الإصدارات: المتابَعة، آخر الحلقات، البث المباشر، والأعمال الجديدة أصبحت تتبع اللغة المختارة.',
      'لوحات المجتمع في الإعدادات (الإعلانات، مسح واتساب، روابط المجتمع) أصبحت تتبع اللغة المختارة.',
      'لوحة الإدارة: سجل التدقيق، النظرة العامة، الطلبات، المستخدمون، ونافذة طلب الصلاحية أصبحت تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.42',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة حادية وعشرون من الترجمة: مشغل الفيديو، قارئ المانجا، واختيار المصدر.',
    features: [
      'مشغل الفيديو: شريط التحكم العلوي والسفلي، قائمة الجودة والترجمة والصوت، تخطي المقدمة/الخاتمة، المتابعة التلقائية، وشريط الحلقات أصبحت تتبع اللغة المختارة.',
      'قارئ المانجا: شريط الأدوات، التحكم بالتكبير، شريط الصفحات، نهاية الفصل، ونوافذ الفصول والإعدادات والمساعدة أصبحت تتبع اللغة المختارة.',
      'اختيار المصدر: شاشات التحميل والخطأ وإعادة المحاولة والرابط اليدوي أصبحت تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.41',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة عشرون من الترجمة: معلومات التطبيق، تفاصيل الشخصية، والأخبار.',
    features: [
      'صفحة معلومات التطبيق (عن التطبيق، شروط الاستخدام، الخصوصية، الأسئلة الشائعة، المصادر والحقوق): العناوين وروابط التنقل والأقسام كاملة أصبحت تُعرض بالعربية أو الإنجليزية بحسب اللغة المختارة.',
      'صفحة تفاصيل الشخصية: الأدوار، الارتباط بالعمل، مؤدي الصوت، النبذة التعريفية وزر إظهار/إخفاء الحرق أصبحت تتبع اللغة المختارة.',
      'صفحة الخبر: شريط العنوان، رسائل عدم التوفر، وأهم النقاط أصبحت تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.40',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة تاسعة عشرة من الترجمة: صفحة تفاصيل العمل.',
    features: [
      'صفحة تفاصيل العمل (الأنمي والمانجا): التبويبات، قسم المعلومات، الملخص، قائمة الفصول والبحث والفرز، رسائل القارئ وMangaDex، المشاركة، زر المتابعة/القراءة الرئيسي، وتنبيهات الإشعار أصبحت كلها تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.39',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة ثامنة عشرة من الترجمة: صفحة سجل النشاط.',
    features: [
      'صفحة سجل النشاط: العنوان، عداد الأعمال، تبويبا الأنمي/المانجا، زر مسح الكل، رسالة عدم وجود سجل، وزر الاستكمال أصبحت تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.38',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة سابعة عشرة من الترجمة: صفحة إعدادات الإشعارات.',
    features: [
      'صفحة إعدادات الإشعارات: تنبيهات الحلقات الجديدة، إشعارات الجهاز، التذكير قبل العرض، الملخص الأسبوعي، ساعات الهدوء، وسجل الأخطاء أصبحت تتبع اللغة المختارة بالكامل.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.37',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة سادسة عشرة من الترجمة: تبويب الملف الشخصي/الإحصائيات.',
    features: [
      'تسميات التبويبين «الملف الشخصي» و«الإحصائيات» في أعلى الصفحة المشتركة أصبحت تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.36',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة خامسة عشرة من الترجمة: الملف الشخصي وإدارة الحسابات.',
    features: [
      'صفحة الملف الشخصي: رسائل تعديل الاسم والصورة، بطاقة الحسابات، أرفف «أتابع الآن»/المفضلة/آخر النشاط واختصاراتها أصبحت تتبع اللغة المختارة.',
      'لوحة إدارة الحسابات على الجهاز (التبديل بين الحسابات): العناوين، حالة كل حساب، وأزرار الإضافة وتسجيل الخروج أصبحت تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.35',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة رابعة عشرة من الترجمة: صفحة Chrono Drop.',
    features: [
      'صفحة Chrono Drop: العنوان الفرعي، شارة «مباشر»، تبويبات أنمي/مانجا، عناوين مجموعات التاريخ (اليوم/أمس/هذا الأسبوع...)، تسميات الحالة والنوع على البطاقات، وتنسيق التاريخ أصبحت كلها تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.34',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة ثالثة عشرة من الترجمة: صفحة الإحصائيات.',
    features: [
      'صفحة الإحصائيات: العنوان، بطاقة ساعات المشاهدة، بطاقات المؤشرات، نسبة الإنجاز، مقارنة الحالات، أكثر التصنيفات، ورسالة عدم وجود بيانات أصبحت تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.33',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة ثانية عشرة من الترجمة: التقييم والمفضلة.',
    features: [
      'صفحة التقييم: العنوان، عدد العناوين، خانة البحث، تسميات مستويات التقييم العشرة (تحفة فنية، رائع، ممتاز...)، ورسالة عدم وجود تقييمات أصبحت تتبع اللغة المختارة.',
      'صفحة المفضلة: العنوان، عدد العناصر، تبويبات الكل/أنمي/مانجا، ورسالة عدم وجود مفضلات أصبحت تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.32',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة حادية عشرة من الترجمة: صفحات الدخول والتسجيل واستعادة كلمة المرور.',
    features: [
      'صفحات تسجيل الدخول وإنشاء الحساب (بما فيها تأكيد البريد برمز) ونسيت كلمة المرور وتعيين كلمة مرور جديدة أصبحت تتبع اللغة المختارة بالكامل: العناوين، تسميات الحقول، رسائل الأخطاء، وأزرار الإرسال.',
    ],
    improvements: [],
    fixes: [
      'زر «العودة لتسجيل الدخول» في صفحة نسيت كلمة المرور كان ظاهراً بالإنجليزية دائماً؛ أصبح يتبع اللغة المختارة الآن.',
    ],
  },
  {
    version: '2.10.31',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة عاشرة من الترجمة: نافذة إشعار التحديث الجديد.',
    features: [
      'نافذة «تحديث جديد متاح» التي تظهر بعد كل تحديث: العنوان والوصف، تسمية «الإصدار»، عناوين الأقسام (ميزات جديدة، تحسينات، إصلاحات، تغييرات أخرى)، وزر «تم» أصبحت تتبع اللغة المختارة — نص كل تحديث نفسه (الميزات والإصلاحات) يبقى كما كُتب بالعربية، كمحتوى سجل إصدارات ثابت.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.30',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة تاسعة من الترجمة: شاشة البدء.',
    features: [
      'شاشة البدء (الظهور عند فتح التطبيق): مراحل التحميل (تجهيز الواجهة، مزامنة مكتبتك، تحميل البيانات، جاهز) وتسمية «جديد» قبل ملاحظة الإصدار أصبحت تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.29',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة ثامنة من الترجمة: صندوق البحث الشامل.',
    features: [
      'صندوق البحث الشامل (الذي يفتح من الهيدر): خانة البحث، زر «اكتشف»، تسمية «بحث ذكي»، عناوين أقسام النتائج (أنمي، مانجا/مانهوا/مانها، شخصيات)، أزرار «عرض كل النتائج»، رسائل الخطأ وعدم وجود نتائج، وشبكة التصنيفات الافتراضية (أكشن، مغامرات، كوميديا...) أصبحت كلها تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.28',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة سابعة من الترجمة: الهيدر، الإشعارات، والقائمة الجانبية.',
    features: [
      'قائمة الإشعارات: العنوان، أزرار «مسح الكل» و«مقروء»، نص «لا توجد إشعارات»، ونصوص الوقت النسبي (الآن، منذ كذا دقيقة/ساعة، أمس...) أصبحت مترجمة.',
      'القائمة الجانبية (النظام): عناوين الملف الشخصي والإعدادات وآخر النشاطات وعن التطبيق مع أوصافها، تبديل الحساب، الإدارة، وتسجيل الخروج أصبحت تتبع اللغة المختارة.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.27',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة سادسة من الترجمة: صفحة المواسم.',
    features: [
      'صفحة المواسم أصبحت تتبع اللغة المختارة بالكامل: أزرار الموسم السابق/التالي، منتقي السنة والموسم، خانة البحث وخيارات الفرز الأربعة، زر التحديث، شارة «الحالي»، ورسائل عدم وجود نتائج أو عدم وجود أعمال في الموسم.',
    ],
    improvements: [],
    fixes: [
      'بطاقات أعمال المواسم الجارية كانت تعرض شارة «مستمر» بالعربية دائماً حتى عند اختيار الإنجليزية؛ أصبحت تتبع اللغة المختارة الآن.',
    ],
  },
  {
    version: '2.10.26',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة خامسة من الترجمة: الجدول، أحدث الإصدارات، والأخبار.',
    features: [
      'صفحة الجدول: عنوان الصفحة، أسماء أيام الأسبوع المختصرة، شارة «اليوم»، ونص «لا يوجد بث هذا اليوم» أصبحت تتبع اللغة المختارة.',
      'صفحة أحدث الإصدارات: أسماء التبويبات الثلاثة، وصف كل قسم، تبديل أنمي/مانجا، وأنواع الأعمال في الفلتر أصبحت مترجمة.',
      'صفحة الأخبار: نصوص «منذ كذا» (الآن، قبل ساعة، أمس...)، ورسائل الخطأ وعدم وجود نتائج أصبحت مترجمة — عناوين الأخبار نفسها تبقى كما وردت من المصدر، لأنها محتوى خارجي لا يُترجم.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.25',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة رابعة من الترجمة: صفحة استكشف بالكامل.',
    features: [
      'صفحة استكشف أصبحت تتبع اللغة المختارة بالكامل: العنوان والوصف، تبديل أنمي/مانجا، خانة البحث ورسالة «بحث ذكي»، أنواع الأنمي والمانجا (مسلسل، فلم، مانهوا...)، حالات العرض (مستمر، مكتمل، قادم قريباً...)، خيارات الفرز الستة، كل الاقتراحات الجاهزة (مثل «يُعرض الآن»، «إيسيكاي»، «مانهوا شائعة»)، ورسائل عدم وجود نتائج.',
      'أسماء التصنيفات في ملخص الفلتر النشط أصبحت تُترجم أيضاً بفضل أن كل تصنيف محفوظ أصلاً باسمه العربي والإنجليزي.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.24',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة ثالثة من الترجمة: صفحة المكتبة وفلتر الفرز والتصنيفات المشترك.',
    features: [
      'صفحة المكتبة بالكامل أصبحت تتبع اللغة المختارة: تبويبا الأنمي/المانجا، خانة البحث، خيارات الفرز، عدّاد النتائج، رسائل «لا نتائج»/«مكتبتك فارغة»، وزر «عرض المزيد».',
      'نافذة الفلتر المشتركة (تظهر في المكتبة واستكشف وصفحات العمل) أصبحت مترجمة بالكامل: الفرز، النوع، الحالة، السنة، الموسم، العمر، التقييم الأدنى، وكل أسماء التصنيفات والمواضيع والفئة المستهدفة — بما أن كل تصنيف كان محفوظاً أصلاً باسمه العربي والإنجليزي معاً.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.23',
    date: '2026-12-18',
    status: 'published',
    summary: 'مرحلة ثانية من الترجمة: الصفحة الرئيسية ومكونات العرض المشتركة في كل التطبيق.',
    features: [
      'الصفحة الرئيسية (البطل المميّز وشريط الأقسام مثل «الرائج الآن»، «إصدارات جديدة»، «قريباً»...) وقسم «تابع من حيث توقفت» أصبحت تُترجم بالكامل عند اختيار الإنجليزية.',
      'المكونات المشتركة التي تظهر في كل صفحات التصفح — بطاقة العمل (شارة «جديد»، نوع العمل)، حالات التحميل والخطأ والفراغ، أزرار التمرير، شارة «في مكتبتك» — أصبحت جميعها تتبع اللغة المختارة، فهذا يُترجم تلقائياً في أي صفحة تستخدمها.',
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: '2.10.22',
    date: '2026-12-18',
    status: 'published',
    summary: 'إصلاح: عناوين أقسام الإعدادات لم تكن كلها تتغيّر عند اختيار اللغة.',
    features: [],
    improvements: [],
    fixes: [
      'في صفحة الإعدادات، كان شريط الانتقال السريع في الأعلى يتغيّر للإنجليزية عند اختيارها، لكن عناوين الأقسام الفعلية تحتها (التصفح والمحتوى، المشغل والقارئ، البيانات والنسخ الاحتياطي، الأمان والخصوصية، الحساب، حول التطبيق) كانت تبقى بالعربية — وهذا ما جعل التبديل يبدو وكأنه لم يطبَّق على كل النصوص. تمت ترجمة هذه العناوين الستة أيضاً، وكذلك الجملة التعريفية أسفل عنوان الصفحة، لتبقى متطابقة مع الشريط.',
    ],
  },
  {
    version: '2.10.21',
    date: '2026-12-18',
    status: 'published',
    summary: 'بداية نظام لغة التطبيق الثنائي (عربي/إنجليزي) — المرحلة الأولى: شريط التنقل وصفحة الإعدادات.',
    features: [
      'قسم «اللغة» جديد في الإعدادات لاختيار لغة التطبيق (عربي/إنجليزي)، يُطبَّق فوراً على كل شاشة مفتوحة دون الحاجة لإعادة تحميل.',
    ],
    improvements: [
      'عند اختيار الإنجليزية، يتحول اتجاه كامل التطبيق من اليمين-لليسار إلى اليسار-لليمين تلقائياً (بما يشمل شريط التنقل السفلي وصفحة الإعدادات في هذه المرحلة).',
      'هذه هي المرحلة الأولى من نظام متعدد المراحل: شريط التنقل وعناوين أقسام الإعدادات أصبحت قابلة للترجمة؛ بقية شاشات التطبيق (الرئيسية، التفاصيل، القارئ، المشغل...) لا تزال تُعرض بالعربية بغض النظر عن اللغة المختارة، وستُنقل تدريجياً في تحديثات لاحقة. عناوين الأعمال وملخصاتها القادمة من المصادر الخارجية (AniList/MAL) تبقى دائماً بلغتها الأصلية ولا تُترجم.',
    ],
    fixes: [],
  },
  {
    version: '2.10.20',
    date: '2026-12-18',
    status: 'published',
    summary: 'إزالة تعتيم الفصول في قائمة فصول المانجا داخل صفحة تفاصيل العمل.',
    features: [],
    improvements: [
      'كانت الفصول التي لا يوجد لها مصدر مطابق مسبقاً (من فهرسة مسبقة) تظهر معتّمة/باهتة في القائمة كأنها غير متاحة — رغم أن الضغط عليها كان غالباً ما يعثر على مصدر فعلي عبر البحث المباشر عند الفتح. هذا التعتيم كان مضللاً أكثر مما يفيد، فتمت إزالته: كل فصل يظهر الآن بنفس الوضوح، وآلية البحث التلقائي عن المصدر عند الضغط باقية كما هي.',
    ],
    fixes: [],
  },
  {
    version: '2.10.19',
    date: '2026-12-18',
    status: 'published',
    summary: 'إصلاح مطابقة فصول MangaDex الخاطئة، واستبعاد روابط Character/Other من قائمة «متعلق».',
    features: [],
    improvements: [
      'قائمة «متعلق» في صفحة تفاصيل العمل كانت تضم أعمالاً من نوع علاقة Character أو Other في بيانات MAL، وهذه الأنواع غالباً ما تربط أعمالاً غير مرتبطة فعلياً (ظهور شخصية مشتركة، إعلان من نفس الاستوديو...). تم استبعادها لتبقى القائمة لأعمال مرتبطة فعلياً فقط.',
    ],
    fixes: [
      'عند عدم وجود رابط MAL مسجّل على MangaDex لعمل معيّن، كان النظام يعتمد على أول نتيجة بحث بعنوان العمل كحل أخير، دون أي تأكد من تطابق العنوان — ما تسبب أحياناً في عرض فصول عمل مختلف تماماً (خصوصاً مع العناوين القصيرة أو الشائعة). الآن يُشترط تطابق عنوان فعلي (أو احتواء واضح) قبل قبول أي نتيجة لا تحمل رابط MAL مطابقاً، وإلا يُعرض أن العمل غير موجود على MangaDex بدلاً من فصول خاطئة.',
    ],
  },
  {
    version: '2.10.18',
    date: '2026-12-18',
    status: 'published',
    summary: 'حذف قسم «شاهد الآن» المكرر من صفحة تفاصيل العمل، وتحسين قوائم المواسم الأخرى/المتعلق/المقترحات.',
    features: [],
    improvements: [
      'قسم «شاهد الآن» (زر الاختيار التلقائي للمصدر + منصات رسمية) كان مكرراً مع الزر الأحمر الرئيسي في أعلى الصفحة، الذي يفتح نفس آلية الاختيار التلقائي للمصدر عند تشغيله — فتم حذف القسم المكرر، مع بقاء ميزة الاختيار التلقائي تعمل كما هي من الزر الرئيسي.',
      'قوائم «المواسم الأخرى»، «متعلق»، و«قد يعجبك أيضاً» في صفحة تفاصيل العمل أصبحت تستخدم نفس بطاقة العمل المستخدمة في باقي التطبيق — فتظهر عليها الآن شارة «في مكتبتك» إن كان العمل مضافاً، ويمكن فتح الإجراءات السريعة بالضغط المطوّل، بدلاً من البطاقة المبسّطة السابقة.',
    ],
    fixes: [],
  },
  {
    version: '2.10.17',
    date: '2026-12-18',
    status: 'published',
    summary: 'زر الحالة في صفحة تفاصيل العمل لم يكن يتغيّر فورياً — الآن يتحدّث لحظياً عند اختيار حالة جديدة.',
    features: [],
    improvements: [],
    fixes: [
      'في صفحة تفاصيل العمل تحديداً، اختيار حالة جديدة (يشاهد حالياً، مكتمل...) من القائمة لم يكن ينعكس على الزر نفسه إلا بإعادة تحميل الصفحة بالكامل — رغم أن إصلاح 2.10.16 كان يعالج فقط التزامن بين الصفحات، لا هذه الحالة بالذات. السبب كان أن الزر يعتمد على حالة داخلية منفصلة قد تتضارب مع البيانات الفعلية؛ الآن يقرأ الزر حالة العمل مباشرة من المكتبة في كل مرة، فلا يمكن أن تتأخر أو تتعطل.',
    ],
  },
  {
    version: '2.10.16',
    date: '2026-12-18',
    status: 'published',
    summary: 'تعديل حالة/فئة أي عمل (مشاهدة الآن، مكتمل، معلّق...) ينعكس فوراً في كل الصفحات، لا في المكتبة فقط.',
    features: [],
    improvements: [],
    fixes: [
      'عدة صفحات (الرئيسية، لوحة المتابعة Dashboard، صفحة السلسلة، والتقييمات) كانت تقرأ بيانات المكتبة مرة واحدة فقط عند فتح الصفحة، أو حتى مرة واحدة فقط عند أول تحميل للتطبيق (الرئيسية ولوحة المتابعة تحديداً) — فأي تعديل على حالة عمل من مكان آخر (مثلاً نافذة إجراءات سريعة) لا يظهر أثره إلا بعد إعادة تحميل كاملة للصفحة. الآن كل هذه الصفحات تتحدّث تلقائياً فور أي تعديل، بنفس الآلية المستخدمة أصلاً في صفحة المكتبة.',
    ],
  },
  {
    version: '2.10.15',
    date: '2026-12-18',
    status: 'published',
    summary: 'عداد الصفحات في قارئ المانجا صار شريط سحب تفاعلي بأسفل الشاشة بدل زر يفتح نافذة منفصلة.',
    features: [
      'شريط سحب واحد بعرض الشاشة تقريباً: اسحب أو اضغط في أي مكان عليه للانتقال مباشرة لتلك الصفحة، مع فقاعة صغيرة تظهر رقم الصفحة أثناء السحب فقط. الشريط يعكس موضع القراءة الحالي طول الوقت حتى بدون لمسه، ويتجه تلقائياً حسب اتجاه القراءة (يمين لليسار / يسار لليمين).',
    ],
    improvements: [
      'هذا أبسط وأسرع من الطريقة القديمة (ضغطة على العداد تفتح نافذة منبثقة فيها شريط تمرير منفصل) — صار كل شيء بحركة واحدة مباشرة، بأسلوب أقرب لتطبيقات قراءة الكومكس المعروفة لكن بدون الحاجة لفتح نافذة.',
    ],
    fixes: [],
  },
  {
    version: '2.10.14',
    date: '2026-12-18',
    status: 'published',
    summary: 'إصلاح تخطّي الصفحات الدعائية في الفصول التي تُستضاف صورها على مواقع لا تسمح بفحص محتوى الصورة مباشرة.',
    features: [],
    improvements: [],
    fixes: [
      'بعض مواقع المصادر (غير مجلة مانجا ديكس) ترفض السماح للمتصفح بفحص بيانات صورها مباشرة لأسباب أمنية في الموقع نفسه. في هذه الحالة كانت ميزة تخطّي الصفحات الدعائية تتجاهل الصفحة بصمت بدل أن تفحصها بأي طريقة بديلة، فتفشل في اكتشاف حتى صفحة دعائية بشكل غريب جداً عن باقي الصفحات — كما حصل في فصل 80. الآن عند تعذّر فحص محتوى الصورة، يُستخدم أبعاد الصورة نفسها (التي يمكن معرفتها دائماً) للكشف عن الصفحات غريبة الشكل، وهذا يحل المشكلة في تلك الفصول. وبما أن عداد الصفحات يعتمد على عدد الصفحات بعد التخطّي، فإن إصلاح التخطّي يصحح أيضاً العداد في هذه الحالة تلقائياً.',
    ],
  },
  {
    version: '2.10.13',
    date: '2026-12-18',
    status: 'published',
    summary: 'تخطّي تلقائي لصفحات الدعاية/اللور الطويلة (قصة لعبة، لقطات شاشة، تبرعات) التي لا تشبه صفحات الفصل أبداً في الشكل.',
    features: [],
    improvements: [
      'الكشف التلقائي كان يعتمد فقط على "الصفحة فاضية" أو "لون واحد مسيطر"، فيفوت صفحات دعاية طويلة ومزدحمة بالمحتوى (صور سماء، لقطات لعبة، نص قصة، ميم بالنهاية) لمجرد أنها ليست فاضية. الآن أي صفحة يختلف شكلها (طولاً/عرضاً) عن شكل صفحات الفصل الحقيقية بفارق كبير جداً تُعتبر غير قصصية تلقائياً، بغض النظر عن مدى ازدحامها بالمحتوى — لأنه ما فيه صفحة فصل حقيقية بهذا الاختلاف الشديد بالشكل.',
      'مرجع "شكل صفحة الفصل الطبيعي" صار يُحسب من 3 صفحات متفرقة بدل صفحة واحدة، لتفادي أن تُضلّل صفحة غير معتادة بمنتصف الفصل عملية المقارنة.',
    ],
    fixes: [],
  },
  {
    version: '2.10.12',
    date: '2026-12-18',
    status: 'published',
    summary: 'تحسين تخطّي صفحات فرق الترجمة/الإعلانات تلقائياً في قارئ المانجا.',
    features: [],
    improvements: [
      'الكشف التلقائي عن صفحات "غير قصصية" (شكر فريق الترجمة، إعلانات، روابط تواصل) صار يفحص حتى 3 صفحات من بداية ونهاية كل فصل بدل صفحتين، ويتعرف أيضاً على بطاقات بخلفية لون واحد ثابت مع نص/شعار بسيط فوقها — وهو الشكل الشائع لهذه الصفحات حتى لو لم تكن بيضاء فارغة.',
      'عند تخطّي صفحات تلقائياً، يظهر إشعار صغير قابل للإخفاء بعدد الصفحات المتخطّاة، بدل إخفائها بصمت.',
    ],
    fixes: [],
  },
  {
    version: '2.10.11',
    date: '2026-12-17',
    status: 'published',
    summary: 'إصلاح السبب الفعلي لشاشة "تعذر عرض هذه الصفحة" عند قراءة فصل متاح فقط بلغة غير مفضّلة.',
    features: [],
    improvements: [],
    fixes: [
      'خطأ برمجي في قارئ المانجا كان يقرأ تنبيه "لا توجد نسخة بلغتك" قبل حسابه فعلياً، فيسبب شاشة خطأ عامة بدل عرض الفصل. ظهر فقط عند فتح فصل متاح بلغة مختلفة عن لغتك المفضّلة — وهو بالضبط ما كشفه إصلاح 2.10.8/2.10.9. تم الإصلاح.',
    ],
  },
  {
    version: '2.10.10',
    date: '2026-12-17',
    status: 'published',
    summary: 'شاشة "تعذر عرض هذه الصفحة" الآن تعرض تفاصيل الخطأ الفعلي بدل رسالة عامة.',
    features: [],
    improvements: [
      'إضافة زر "التفاصيل" في شاشة الخطأ يعرض نص الخطأ الحقيقي ويتيح نسخه، حتى يمكن تشخيص أي عطل مشابه بدقة من أول مرة بدل التخمين.',
    ],
    fixes: [],
  },
  {
    version: '2.10.9',
    date: '2026-12-17',
    status: 'published',
    summary: 'إصلاح شاشة "تعذر عرض هذه الصفحة" التي ظهرت بعد إصلاح الفصول/الحلقات أحادية اللغة في 2.10.8.',
    features: [],
    improvements: [],
    fixes: [
      'إصلاح 2.10.8 سمح لفصل متاح فقط بلغة غير مفضّلة بفتح مصدر احتياطي بنفس اللغة غير المفضّلة ظناً أنه بديل أفضل، فتسبب أحياناً بشاشة خطأ عامة بدل فتح الفصل من MangaDex مباشرة. الآن لا يُفضَّل المصدر الاحتياطي على فصل MangaDex القابل للقراءة إلا إذا كان المصدر الاحتياطي فعلاً بلغتك المفضّلة.',
    ],
  },
  {
    version: '2.10.8',
    date: '2026-12-17',
    status: 'published',
    summary: 'إصلاح فصول ومانجا وحلقات أنمي كانت تظهر "غير متاحة" رغم وجودها فعلياً عبر مصدر احتياطي بلغة أخرى.',
    features: [],
    improvements: [],
    fixes: [
      'خريطة المصادر الاحتياطية (للفصول والحلقات) كانت تستبعد تماماً أي مصدر بلغة غير لغتك المفضّلة، حتى لو كان هو المصدر الوحيد الذي يملك ذلك الفصل أو تلك الحلقة بالذات. فصل أو حلقة تتوفر بالإنجليزية فقط (بدون أي نسخة عربية) كانت تظهر وكأنها "غير متاحة بالمرة" بدل فتحها بالإنجليزية تلقائياً. الآن تُفضَّل لغتك دائماً، وإذا لم تتوفر لرقم معيّن تُفتح اللغة الأخرى تلقائياً بدل اعتباره غير متاح — لكل من المانجا والأنمي.',
    ],
  },
  {
    version: '2.10.7',
    date: '2026-12-17',
    status: 'published',
    summary: 'إصلاح زر الرجوع العام (المتصفح/الجوال) الذي كان يحتاج لعدة ضغطات لمغادرة صفحة العمل بعد فتح عدة فصول أو حلقات.',
    features: [],
    improvements: [],
    fixes: [
      'كل مرة يُفتح فيها فصل أو حلقة من قائمة المصادر الإضافية ثم يُغلق، كانت تبقى خطوة زائدة في سجلّ المتصفح لا يزيلها شيء — فتتراكم مع كل فصل تقرأه، ويحتاج زر الرجوع العام إلى عدة ضغطات لمغادرة صفحة العمل فعلياً. تم إصلاح ذلك بحيث لا تبقى أي خطوة زائدة بعد إغلاق الفصل أو الحلقة.',
    ],
  },
  {
    version: '2.10.6',
    date: '2026-12-17',
    status: 'published',
    summary: 'حلقات بعض المصادر الإضافية (Anime4up وما شابهه) تبقى الآن داخل مشغل التطبيق بدل فتحها في المتصفح.',
    features: [],
    improvements: [],
    fixes: [
      'بعض مواقع المصادر الإضافية (مثل Anime4up) تبني مشغّلها بطريقة لا يمكن قراءتها مباشرة، فكان التطبيق يضطر لفتح الحلقة في المتصفح رغم أن مشغّل الموقع نفسه معروف وآمن لعرضه داخل التطبيق. الآن تبقى هذه الحلقات داخل مشغّل My Zord بإطار مقتصّ بدل الخروج من التطبيق.',
    ],
  },
  {
    version: '2.10.5',
    date: '2026-12-17',
    status: 'published',
    summary: 'إصلاح فصول مانجا كانت تفتح خارج التطبيق فقط بعد أن غيّر موقع Mgeko خادم صور الفصول.',
    features: [],
    improvements: [],
    fixes: [
      'موقع Mgeko (أحد مصادر المانجا الإضافية) نقل صور صفحات الفصول إلى خادم صور جديد (imgsrv5.com)، فتوقف التطبيق عن التعرف على صفحات فصوله وصار يعرضها كرابط خارجي فقط بدل القارئ الداخلي. تم تحديث التطبيق للتعرف على خادم الصور الجديد، فصارت فصول Mgeko تُقرأ من جديد داخل قارئ My Zord مباشرة.',
    ],
  },
  {
    version: '2.10.4',
    date: '2026-12-17',
    status: 'published',
    summary: 'إصلاح شاشة سوداء كانت تظهر عند فتح الموقع، وتحسينات في الأداء والواجهة وميزة جديدة في قارئ المانجا.',
    features: [
      'قارئ المانجا: الضغط على عداد الصفحات (مثلاً 3 / 20) يفتح شريط تمرير سريع للانتقال إلى أي صفحة مباشرة — خاصة بالهواتف التي لا يظهر فيها شريط الصفحات الجانبي.',
    ],
    improvements: [
      'قارئ المانجا: الصفحات التي تُضاف تلقائياً عند التمرير المتواصل لفصل جديد أصبحت الآن محدودة العدد في الذاكرة مثل صفحات الفصل المفتوح، بدل أن تبقى كل الصور محمّلة إلى الأبد — يقلل استهلاك الذاكرة في جلسات القراءة الطويلة.',
      'قارئ المانجا: إضافة انتقال بصري سلس عند تغيير الصفحة في وضع الصفحة الواحدة/المزدوجة.',
    ],
    fixes: [
      'إصلاح مشكلة ظهور شاشة سوداء بالكامل (بدون الشعار) عند الدخول للموقع لبعض المستخدمين.',
    ],
  },
  {
    version: '2.10.3',
    date: '2026-12-17',
    status: 'published',
    summary: 'القارئ والمشغل يتبعان لغة الحساب، وترجمة آلية للمانجا على مصدر إضافي، وإزالة موسيقى القارئ.',
    features: [],
    improvements: [
      'ترجمة الحلقات في المشغل (الترجمة الخارجية وترجمة الفيديو الداخلية) تتبع الآن لغة الحساب تلقائياً بدل الافتراض الثابت على العربية.',
      'لغة الترجمة في المشاهدة الرسمية (OfficialWatch) تتبع لغة الحساب تلقائياً أيضاً.',
      'الترجمة الآلية لصفحات المانجا (الذكاء الاصطناعي) تعمل الآن على فصول Mgeko أيضاً، وليس MangaDex فقط.',
      'عند فتح فصل لا توجد له نسخة بلغة الحساب، يظهر إشعار واضح في القارئ يوضح ذلك — ويذكر إن كانت الترجمة الآلية متاحة لهذا المصدر أم لا.',
      'إزالة نظام الموسيقى الخلفية بالكامل من قارئ المانجا.',
    ],
    fixes: [],
  },
  {
    version: '2.10.2',
    date: '2026-12-17',
    status: 'published',
    summary: 'إصلاحات في القارئ والمشغل: منع تسريب بيانات بين الحسابات وتصفح أخف في المانجا.',
    features: [],
    improvements: [
      'في وضع القراءة الرأسي، تتبّع الفصل الحالي أثناء السحب لم يعد يفحص الصفحة باستمرار كل 400 مللي ثانية طوال فتح القارئ، بل فقط أثناء السحب الفعلي — تصفح أخف خصوصاً على الأجهزة الأضعف.',
      'ترجمة ملخص القصة للعربية لا تُطلب أو تُخزَّن إطلاقاً إذا كانت لغة التطبيق إنجليزي.',
    ],
    fixes: [
      'إصلاح احتمال انتقال «متابعة المشاهدة» الخاصة بحساب إلى حساب آخر عند التبديل السريع بين الحسابات أثناء الحفظ السحابي.',
      'إصلاح احتمال إنشاء سجلّين مكرّرين لسجل المشاهدة عند تبديل الحلقات بسرعة مع اتصال بطيء.',
      'إصلاح تسريب مستمع لم يُزَل عند تشغيل/إيقاف الموسيقى الخلفية في قارئ المانجا.',
    ],
  },
  {
    version: '2.10.1',
    date: '2026-12-17',
    status: 'published',
    summary: 'تشغيل أسرع وصفحات أخف وتصفح أنعم بدون تعليق.',
    features: [],
    improvements: [
      'صفحة العمل أخف بنحو 84% (من 867 إلى 136 كيلوبايت): المشغل والقارئ ومكتبة البث تُحمّل عند الحاجة فقط، وتُجهَّز في الخلفية لتفتح فوراً.',
      'حزمة التشغيل الرئيسية أصغر بنحو 25%: لوحة Nova وسجل التحديثات وFirebase لم تعد تُحمّل مع فتح التطبيق.',
      'تحديث المكتبة يحفظ كل التغييرات مرة واحدة بدل حفظ المكتبة كاملة وإعادة رسم الصفحات لكل عمل على حدة.',
      'تغيير حالة عدة أعمال دفعة واحدة في المكتبة يتم بحفظ واحد.',
      'فك ترميز صور الأغلفة خارج الخيط الرئيسي لتمرير أنعم في القوائم.',
    ],
    fixes: [
      'إصلاح تعليق قصير قد يحدث بعد فتح التطبيق عند تحديث مكتبة كبيرة.',
    ],
  },
  {
    version: '2.10.0',
    date: '2026-12-17',
    status: 'published',
    summary: 'تذكير قبل عرض الحلقة، ملخص أسبوعي، ساعات هدوء، وبطاقة صورة عند مشاركة العمل.',
    features: [
      'تذكير قبل بدء الحلقة القادمة للأعمال التي تشاهدها (5 أو 15 أو 30 أو 60 دقيقة)، أثناء فتح التطبيق.',
      'ملخص أسبوعي كل جمعة بعد 6 مساءً: كم عملاً تشاهد وتقرأ، وأي حلقات من قائمتك تُعرض هذا الأسبوع ومتى.',
      'ساعات الهدوء: تصل الإشعارات بلا صوت خلال الفترة التي تختارها، ويتوقف التذكير والملخص فيها.',
      'زر المشاركة في صفحة العمل يرفق بطاقة صورة (الغلاف والعنوان والتقييم والتصنيفات) مع الرابط، فتظهر كصورة في واتساب وتيليجرام وديسكورد.',
    ],
    improvements: [
      'تحديث المكتبة يجلب حتى 50 عملاً في طلب واحد بدلاً من طلب لكل عمل، فيصبح أسرع ويغطي مكتبة أكبر في كل مرة.',
      'نص أوضح لإشعار الحلقة/الفصل الجديد: الرقم في العنوان واسم العمل في النص.',
    ],
    fixes: [
      'تصحيح صيغة «الفصل N متاح الآن» في إشعارات الفصول.',
    ],
  },
  {
    version: '2.9.16',
    date: '2026-12-17',
    status: 'published',
    summary: 'اختيار تلقائي للمصدر حسب العمل والجزء واللغة، وإزالة قوائم تصفية المصادر.',
    features: [
      'عند فتح حلقة أو فصل، يبحث التطبيق تلقائياً عن نسخة متاحة للعمل والجزء باللغة المختارة ثم يفتحها.',
      'أُزيل شريط مصادر الفصول وقائمة اختيار المصدر من الواجهة؛ لا تظهر أسماء المصادر أثناء التصفح.',
      'تعمل المصادر المتاحة في الخلفية دون إظهار أسمائها أو قوائمها في الواجهة.',
    ],
    improvements: [
      'إصلاح مسار البحث في المصادر العربية ليعمل عبر HTML بدل Markdown، فتظهر النتائج أسرع.',
      'بدء تجهيز قائمة المصادر عند فتح صفحة العمل لتقليل وقت فتح الحلقة أو الفصل.',
    ],
    fixes: [
      'إخفاء أسماء المصادر من حالات الانتظار والقارئ.',
      'تقليل فرصة ظهور شاشة سوداء عند فتح المشغل عبر حالة انتظار واضحة وحماية التنقل.',
    ],
  },
  {
    version: '2.9.14',
    date: '2026-12-17',
    status: 'published',
    summary: 'إصلاح فتح الفصول المترجمة، وظهور «تابع»، ومنع المصدر من استبدال صفحة التطبيق.',
    features: [
      'بطاقة «تابع» تُضاف فور فتح الحلقة أو الفصل، حتى لو كان المشغل خارجياً ولا يرسل تقدم الفيديو.',
      'الضغط على بطاقة «تابع» يفتح صفحة العمل أولاً بدلاً من القفز مباشرة إلى الحلقة أو الفصل.',
      'الفصول تفتح نسخة MangaDex المترجمة عند توفر صفحاتها، وتنتقل إلى المصدر فقط عند غياب الصفحات أو اختلاف اللغة.',
      'زر إغلاق مباشر داخل المشغل/القارئ يعيدك إلى صفحة العمل بدلاً من التنقل بين خطوات المصدر.',
    ],
    improvements: [
      'حماية المشغل من محاولة المصدر فتح صفحته فوق My Zord بعد لمس الشاشة.',
      'اختيار المصدر أصبح يعطي الأولوية للنسخة القابلة للقراءة بدلاً من مصدر قد لا يفتح.',
    ],
    fixes: [
      'إصلاح عدم ظهور صف «أكمل المشاهدة/القراءة» بعد تشغيل حلقة عبر iframe.',
      'إصلاح الانتقال المباشر من بطاقة «تابع» إلى الفصل دون صفحة العمل.',
      'إصلاح فتح الفصول المترجمة في بعض الأعمال.',
      'إصلاح استبدال صفحة التطبيق بصفحة المصدر عند لمس المشغل.',
    ],
  },
  {
    version: '2.9.13',
    date: '2026-12-17',
    status: 'published',
    summary: 'إصلاح تشغيل الحلقات، وإزالة أسماء مصادر الحلقات، وتفضيل المصادر العربية.',
    features: [
      'صفحة الحلقات لا تكتب اسم مصدر الحلقة داخل الصفوف؛ الاختيار يتم في الخلفية.',
      'المصادر العربية تُفضّل أولاً لكل فصل وحلقة، ولا يُنتقل إلى الإنجليزية إلا إذا لم يوجد المصدر العربي للرقم المطلوب.',
      'بقية الحسابات تستخدم لغة الترجمة المختارة (أو لغة التطبيق) كمصدر واحد افتراضي، مع fallback عند غياب المصدر.',
    ],
    improvements: [
      'إزالة sandbox من إطارات مشغلات المصادر لأن بعض المشغلات ترفض العمل داخله؛ الحلقات تعمل الآن من جديد.',
      'الحفاظ على حماية الرجوع داخل المشغل/القارئ بعد إزالة sandbox.',
    ],
    fixes: [
      'إصلاح توقف تشغيل الحلقات بعد إضافة sandbox.',
      'إصلاح ظهور أسماء المصادر بجانب الحلقات.',
    ],
  },
  {
    version: '2.9.12',
    date: '2026-12-17',
    status: 'published',
    summary: 'إكمال الحلقة أو الفصل عند النهاية، متابعة منفصلة للأنمي والمانجا مرتبطة بالحساب، وشخصيات أغنى.',
    features: [
      'الحلقة تُحتسب مكتملة عند الوصول إلى نهاية الحلقة/الخاتمة (آخر 90 ثانية أو 92% من مدة الفيديو)، والفصل يُحتسب مكتملاً عند الوصول إلى آخر صفحة.',
      'حفظ تلقائي لتقدم الحلقة أو الفصل في «تابع من حيث توقفت»، مع تحديث الصفحة والوقت أثناء المشاهدة أو القراءة.',
      '«تابع من حيث توقفت» أصبح صفين منفصلين: تابع مشاهدة الأنمي وتابع قراءة المانجا.',
      'قائمة المتابعة تُحفظ في حسابك (UserPreferences) مع نسخة محلية، فتظهر نفس الأعمال بنفس الترتيب على أي جهاز.',
      'بيانات الشخصيات تُدمج من Jikan وAniList وتُخزَّن مؤقتاً، فتظهر شخصيات وطاقم عمل أكثر لكل عمل.',
    ],
    improvements: [
      'زر الرجوع داخل مشغل/قارئ المصادر يعود خطوة داخل المشغل بدل طردك من الحلقة أو الفصل بالكامل.',
      'إطارات مشغلات المصادر محمية من فتح صفحات خارجية أو نوافذ جديدة عند لمس الشاشة.',
      'أُزيل زر «من الأول» وزر «متابعة» بجانب «تحديد القراءة»، وأُزيل قسم «اقرأ الآن» من صفحة تفاصيل المانجا.',
    ],
    fixes: [
      'إصلاح خروجك من الحلقة عند الرجوع بعد لمس شاشة مشغل المصدر.',
      'إصلاح عدم احتساب فصول وحلقات المصادر كمكتملة وعدم ظهورها في قائمة المتابعة.',
    ],
  },
  {
    version: '2.9.11',
    date: '2026-12-17',
    status: 'published',
    summary: 'بحث أكمل، وعلامة ملوّنة على بطاقات المكتبة، وفتح أسرع لفصول 3asq العربية.',
    features: [
      'علامة صغيرة على بطاقة كل أنمي أو مانجا موجود في مكتبتك، ولونها يحدد القائمة: أشاهد/أقرأ (أخضر)، مكتمل (أحمر)، لاحقاً (أزرق)، معلّق (برتقالي)، متروك (رمادي).',
      'مفتاح ألوان مختصر داخل البحث والاستكشاف يوضح معنى كل لون.',
    ],
    improvements: [
      'البحث يعيد محاولة الصفحات الفارغة بدل التوقف عند أول صفحة يفشل فيها أحد المصادر، مع مهلة أطول لـ Jikan.',
      'فتح فصل 3asq يوقف تحميل المصادر الخلفي أولاً، ثم يقرأ الصفحة عبر الجسر بسرعة بدل الانتظار في طابور الطلبات.',
      'إصلاح قراءة فصول 3asq: استخراج صفحات الفصل من صفحة المانجا وعرضها داخل القارئ.',
    ],
  },
  {
    version: '2.9.10',
    date: '2026-12-16',
    status: 'published',
    summary: 'صفحة الفصول بلا أسماء مصادر داخل الصفوف، واختيار المصدر تلقائياً حسب لغة القراءة الافتراضية.',
    features: [
      'إزالة شارة اسم المصدر من كل فصل؛ الفصل يفتح المصدر الأنسب تلقائياً.',
      'اختيار المصدر وترتيبه حسب لغة المستخدم: العربية أولاً أو الإنجليزية حسب إعداد الترجمة الافتراضية.',
    ],
    improvements: [
      'كل المصادر المتاحة تُجرّب للفصل نفسه، مع الانتقال للمصدر التالي تلقائياً إذا تعذّر فتح المصدر الأول.',
      'شريط المصادر يرتب نفسه حسب لغة المستخدم بدل ترتيب ثابت.',
    ],
    fixes: [],
  },
  {
    version: '2.9.9',
    date: '2026-12-16',
    status: 'published',
    summary: 'قوائم الحلقات والفصول أصبحت أسهل: عرض قائمة أوضح للحلقات، وزر متابعة سريع، ووصول أبسط للفصل أو الحلقة.',
    features: [
      'قائمة الحلقات أصبحت صفوفاً واضحة بصورة مصغرة ورقم الحلقة والعنوان وشارة المصدر، مع زر لتبديل العرض بين القائمة والشبكة.',
      'زر «متابعة» في الحلقات والفصول يفتح الحلقة أو الفصل التالي مباشرة من أعلى القائمة.',
    ],
    improvements: [
      'صفوف الفصول والحلقات أكبر وأسهل في اللمس، والمصدر مدمج داخل الصف بدل أزرار منفصلة.',
      'ترتيب أدوات القائمة أوضح: بحث، ترتيب، تبديل العرض، ثم متابعة وتحديد المشاهدة/القراءة.',
    ],
    fixes: [],
  },
  {
    version: '2.9.8',
    date: '2026-12-16',
    status: 'published',
    summary: 'فصل واحد لكل زر، ومصادر القراءة مدمجة في الصف نفسه، وشريط مصادر أقصر وأكثر ترتيباً.',
    features: [
      'صفحة الفصول تعرض زراً واحداً لكل رقم فصل، مع شارة المصدر داخل الزر نفسه وعدد المصادر الإضافية إن وجدت.',
      'لا تُنشأ أزرار فصول منفصلة لكل مصدر؛ الضغط على الفصل يفتح أفضل مصدر متاح تلقائياً.',
    ],
    improvements: [
      'مصادر القراءة في شريط أفقي واحد مرتب: العربي أولاً ثم حسب أولوية المصدر، بدل بطاقات متعددة.',
      'تقليل ارتفاع قسم المصادر وتوضيح أن الفصول تُفتح مباشرة من القائمة الرئيسية.',
    ],
    fixes: [],
  },
  {
    version: '2.9.7',
    date: '2026-12-16',
    status: 'published',
    summary: 'حلقة واحدة تفتح مباشرة، قارئ أوضح، فصول متاحة فعلاً، وعلامة مكتبة ملوّنة.',
    features: [
      'كل حلقة في قائمة الأنمي أصبحت زراً واحداً: يفتح الحلقة نفسها مباشرة في مشغل My Zord أو قارئه، مع شارة المصدر على البطاقة.',
      'قائمة الفصول دُمجت مع المصادر: لا قائمة مكررة، والفصول المعروضة هي المتاحة فعلاً فقط.',
      'زر «تحديد المشاهدة/القراءة»: أدخل رقم الحلقة أو الفصل ليُعلَّم كل ما قبله، مع خيار الكل والمسح.',
      'علامة المكتبة الملوّنة تظهر على بطاقات الأنمي والمانجا وتحدد القائمة: أشاهد/أقرأ (أخضر)، مكتمل (أحمر)، لاحقاً (أزرق)، معلّق (برتقالي)، متروك (رمادي).',
    ],
    improvements: [
      'قائمة إعدادات القارئ أعيد تنظيمها: ملخص الوضع الحالي، إعادة الضبط، أقسام القراءة واللغة والصوت، وتلميح للافتراضي العربي ثم الإنجليزي.',
      'فتح الحلقة أو الفصل من إشعار أو رابط مباشر يفتح الجزء المحدد فوراً (?ep= / ?chapter=).',
      'الروابط الخارجية تُفتح على الحلقة المحددة وتُوسم بأنها مثبتة، مع محاولة المصدر التالي تلقائياً إذا فشل المشغل.',
      'الرسائل إلى القنوات (تيليجرام/ديسكورد/واتساب عند ربطه) أصبحت موحّدة ومنسّقة مع معاينة قبل الإرسال.',
    ],
    fixes: [
      'التنبيهات لا تُرسل عند إضافة عمل منتهٍ أو عند عمل مكتمل؛ فقط الأعمال التي تُعرض حالياً.',
      'إصلاح الانتقال من قائمة الحلقات إلى المصدر بدل الاكتفاء بمشغل فارغ.',
    ],
  },
  {
    version: '2.9.6',
    date: '2026-12-16',
    status: 'published',
    summary: 'شاشة التحميل تبقى متحركة عند بطء الشبكة ولا تتجمد عند 92%.',
    improvements: [
      'شاشة التحميل تستمر في الدوران وتغيير النسبة بعد 2.6 ثانية إذا لم تكتمل الصفحة، بدل التوقف عند 92%.',
      'الحد الأقصى للانتظار 9 ثوانٍ، ثم تفتح الواجهة تلقائياً حتى لا تعلق الشاشة.',
    ],
  },
  {
    version: '2.9.5',
    date: '2026-12-14',
    status: 'published',
    summary: 'تحميل أسرع وأنعم، وواجهة مشغل وقارئ أنظف، وفصول مصادر مكتملة بدون تكرار.',
    features: [
      'شاشة التحميل تكتمل خلال 0.65–2.6 ثانية، مع تحديث ناعم للنسبة واحترام إعداد تقليل الحركة.',
      'أدوات القارئ تختفي تلقائياً بعد 3.2 ثانية وتعود بلمسة، وشريط الصفحات الجانبي مخفي على الهاتف.',
      'قائمة فصول المصدر تنتقل إلى القارئ، فيعمل الفصل السابق والتالي داخل القارئ نفسه.',
    ],
    improvements: [
      'تقليل عناصر الواجهة غير الضرورية في المشغل على الهاتف وإخفاء زر Nova هناك.',
      'تقليل مهل المصادر غير المتاحة حتى لا تنتظر قائمة الفصول طويلاً.',
      'إزالة روابط الفصول الوهمية والتكرار من قائمة المصادر، وعرض العدد الحقيقي للفصول.',
    ],
    fixes: [
      'إصلاح عدم تطابق عدد الفصول المعروض مع عدد الفصول القابل للفتح في Mgeko.',
      'إصلاح انتقال القارئ للفصل التالي عند فتح فصل من قائمة المصادر.',
    ],
  },
  {
    version: '2.9.4',
    date: '2026-12-14',
    status: 'published',
    summary: 'فصول المصادر تظهر بسرعة، وفتح الفصل يتوقف عند أول مصدر يعمل.',
    features: [
      'قائمة الفصول من Mgeko وProChan وElftoon وComix تُجلب عبر وسيط سريع يدعم CORS، فتظهر حتى عندما يمنع الموقع طلبات المتصفح المباشرة.',
      'البحث في Mgeko يستخدم صيغة البحث الحقيقية ويجرّب أقصر اسم مميز، فيجد العمل بدل الاعتماد على اسم واحد.',
      'فتح الفصل تلقائياً يجرب كل المصادر بالتوازي ويتوقف عند أول مصدر يملك العمل والفصل وصفحات قابلة للقراءة.',
    ],
    improvements: [
      'قائمة المصادر تظهر أول مجموعة فصول خلال ثانية أو ثانيتين بدل انتظار كل المصادر.',
      'ترتيب نتائج المصادر يستخدم كل الأسماء البديلة والجذور، فلا يُختار عمل مشابه بدل العمل المطلوب.',
      'فصول Mgeko تُقرأ كصور داخل قارئ My Zord، بما فيها الفصول القديمة والجديدة.',
    ],
    fixes: [
      'إصلاح عدم ظهور فصول المصادر عندما تمنع المواقع طلبات fetch المباشرة.',
      'إصلاح اختيار عمل مشابه في Mgeko بسبب اسم بحث طويل أو اختلاف صيغة الكلمة.',
    ],
  },
  {
    version: '2.9.3',
    date: '2026-12-14',
    status: 'published',
    summary: 'إصلاح خطأ كان يمنع فتح صفحة أي عمل من بطاقاته.',
    fixes: [
      'إصلاح شاشة «تعذّر عرض هذه الصفحة» التي ظهرت عند الضغط على بطاقة عمل.',
      'صفحة العمل تفتح الآن حتى قبل وصول بيانات العمل، ثم تكتمل بالبيانات والفصول.',
    ],
  },
  {
    version: '2.9.2',
    date: '2026-12-14',
    status: 'published',
    summary: 'الفصول الناقصة في MangaDex تُفتح تلقائياً من المصادر بدل ظهور شاشة الخطأ.',
    features: [
      'عندما لا توجد صفحات لفصل في MangaDex، يفتح My Zord الفصل نفسه من قائمة المصادر المتاحة تلقائياً.',
      'البحث في المصادر يستخدم أسماء العمل البديلة، فيجد الأعمال التي تعرف باسم مختلف على كل موقع.',
    ],
    improvements: [
      'فتح الفصل من المصادر لا يتطلب الرجوع للصفحة الرئيسية أو البحث اليدوي.',
      'الانتقال للفصل التالي من القارئ يواصل العمل حتى لو كان الفصل التالي غير متوفر في MangaDex.',
    ],
    fixes: [
      'إصلاح شاشة «هذا الفصل غير متاح للقراءة حالياً» عند فتح فصل موجود في قائمة الفصول لكن بلا صفحات MangaDex.',
      'الفصل 97 وما شابهه من الفصول الناقصة أصبح يُقرأ من المصدر بدل التوقف عند الخطأ.',
    ],
  },
  {
    version: '2.9.1',
    date: '2026-12-14',
    status: 'published',
    summary: 'حلقة التحميل تدور باستمرار، وصفحة العمل تعرض الفصول والحلقات الحقيقية من مواقع المصادر.',
    features: [
      'حلقة شاشة التحميل تدور باستمرار وبسلاسة طوال ظهور الشاشة، ولا تتوقف عند اكتمال النسبة.',
      'صفحة بيانات المانجا تعرض قائمة الفصول الفعلية من ProChan وElftoon وMgeko وComix، إضافة إلى MangaDex.',
      'صفحة بيانات الأنمي تعرض قائمة الحلقات الفعلية من WitAnime و9anime وAnime4up، إضافة إلى قائمة الحلقات الأساسية.',
      'كل فصل أو حلقة في قائمة المصادر يفتح صفحته الحقيقية في المصدر نفسه عبر مشغل أو قارئ My Zord.',
    ],
    improvements: [
      'تحميل جميع صفحات قائمة الفصول أو الحلقات من المصدر بدل الاكتفاء بأول صفحة.',
      'حفظ قائمة المصادر مؤقتاً لمدة 10 دقائق حتى لا يعاد جلبها عند كل فتح للتبويب.',
      'قوائم المصادر تظهر حتى لو فشل MangaDex، فلا تبقى صفحة الفصول فارغة.',
    ],
    fixes: [
      'إصلاح اختفاء الفصول عندما لا يجد MangaDex العمل أو عندما تنتهي صفحاته.',
    ],
  },
  {
    version: '2.9.0',
    date: '2026-12-14',
    status: 'published',
    summary: 'بحث يكمل كل الصفحات، وعلامة مكتبة ملوّنة على البطاقات، وشاشة تحميل بحلقة مضيئة دوّارة.',
    features: [
      'البحث الكامل يجمع صفحات Jikan وAniList وKitsu ويكمل التحميل حتى نهاية النتائج.',
      'علامة صغيرة على بطاقة كل عمل موجود في المكتبة، ولونها يحدد القائمة: أشاهد/أقرأ (أخضر)، مكتمل (أحمر)، لاحقاً (أزرق)، معلّق (برتقالي)، متروك (رمادي).',
      'شاشة التحميل تعرض حلقة مضيئة تدور باستمرار مع نسبة التحميل وتكتمل عند 100%.',
    ],
    improvements: [
      'إعادة المحاولة التلقائية لصفحات البحث عند فشل مؤقت، ثم متابعة الصفحات التالية بدل التوقف عند أول خطأ.',
      'زر إعادة المحاولة يختفي بعد نجاح الصفحة، فيستمر التمرير بلا توقف.',
      'مفتاح ألوان المكتبة يظهر داخل البحث لتوضيح معنى كل لون.',
      'في مسار المصادر لا يظهر مشغل My Zord؛ نستخدم مشغل الموقع نفسه، ولا نعرضه إلا بعد العثور على مشغل فعلي في صفحة الحلقة، وإلا تظهر لوحة فتح المصدر بدل شاشة فارغة.',
    ],
    fixes: [
      'إصلاح توقف البحث عند أول فشل مؤقت في أحد المصادر؛ الصفحة التالية تُحمّل بعد إعادة المحاولة وتُستكمل بقية النتائج.',
    ],
  },
  {
    version: '2.8.9',
    date: '2026-12-14',
    status: 'published',
    summary: 'شاشة تحميل أوضح: حلقة مضيئة تدور باستمرار وتتحرك مع نسبة التحميل وتكتمل عند 100%.',
    features: [
      'حلقة التحميل تضيء تدريجياً حول الشعار، ورأس الضوء الأبيض يدور مع النسبة من أعلى الدائرة حتى اكتمالها.',
      'شرائح ضوئية على الحلقة تدور باستمرار حول الشعار، فتبقى الدائرة متحركة طوال شاشة التحميل.',
      'شاشة التحميل تعمل على الجوال دون قص المحتوى، وتعرض المرحلة الحالية ونسبة التحميل وملاحظة الإصدار.',
    ],
    improvements: [
      'حركة الضوء مرتبطة فعلياً بنسبة التحميل، وليست حركة ثابتة منفصلة عنها.',
      'دوران شرائح الحلقة مستقل عن النسبة ويستمر بسلاسة حتى اكتمال التحميل.',
      'توهج الحلقة يزداد مع التقدم، ثم تكتمل الدائرة وتظهر حالة «جاهز» قبل الانتقال للتطبيق.',
    ],
  },
  {
    version: '2.8.8',
    date: '2026-12-14',
    status: 'published',
    summary: 'مصادر جديدة تفتح العمل تلقائياً، واختيار أدق للعمل الصحيح، وعلامة مكتبة أوضح على البطاقات.',
    features: [
      'إضافة 9anime وProChan كمصدرين تلقائيين: يبحثان عن العمل، ثم يحددان الحلقة أو الفصل، ثم يشغّلان الجزء المطلوب داخل My Zord.',
      'ProChan يقرأ الفصول المجانية كصور داخل قارئ My Zord، وComix يقرأ الفصل المطلوب حتى لو كان في صفحة متأخرة من قائمة الفصول.',
      'Anime4up يعمل على نطاقه الحالي ويحدد الحلقة تلقائياً ويفتحها في المتصفح عند منع التضمين، وMgeko يعرض صفحات الفصل كصور متتابعة داخل القارئ.',
      'WitAnime يبحث عن الحلقة العربية ويحددها تلقائياً؛ وإذا منع الموقع التضمين يظهر زر فتح الحلقة في المتصفح بدل شاشة فارغة.',
    ],
    improvements: [
      'البحث في المصادر يفضّل العمل المطابق تماماً للاسم، فلا يختار نسخة أخرى أو فيلماً عندما يوجد العمل الأصلي.',
      'علامة المكتبة تظهر على بطاقة العمل في البحث والاستكشاف والرئيسية، ولونها يحدد القائمة: أشاهد/أقرأ (أخضر)، مكتمل (أحمر)، لاحقاً (أزرق)، معلّق (برتقالي)، متروك (رمادي).',
      'قوائم الفصول الطويلة في Comix تُقرأ على صفحات متعددة حتى الوصول إلى الفصل المطلوب بدل الاكتفاء بأحدث الفصول.',
    ],
    fixes: [
      'استبعاد روابط التوصيات والقوائم من قائمة الفصول حتى لا يُختار رقم خاطئ.',
      'تحسين فتح ProChan بعد انتقال موقعه، واستخدام بحثه الرسمي بدل صفحة تعرض كل السلاسل.',
    ],
  },
  {
    version: '2.8.7',
    date: '2026-12-14',
    status: 'published',
    features: [
      'فتح تلقائي ذكي: يجرب أفضل مصدر للعمل والفصل بالترتيب، ويقرأ صفحات Mgeko وElftoon داخل قارئ My Zord، ويتجاوز الفصول الجانبية عند طلب الفصل الرئيسي.',
    ],
    improvements: [
      'قوائم الفصول الطويلة تُكمّل صفحاتها وتُرتّب تصاعدياً عند الحاجة، مثل Mgeko وAnime4up، بدل التوقف عند أول صفحة.',
      'علامة المكتبة الملوّنة تظهر فوراً على بطاقة العمل بعد إضافته، واللون يحدد القائمة (أشاهد/أقرأ، مكتمل، لاحقاً، معلّق، متروك).',
    ],
    fixes: [
      'البحث الكامل يجمع صفحات Jikan وAniList وKitsu بدل التوقف عند أول دفعة نتائج.',
      'إصلاح حلقة تسجيل الدخول: حفظ الجلسة حتى لو كانت مساحة التخزين ممتلئة، وعدم إعادة التوجيه لصفحة الدخول عند فشل قراءة الملف الشخصي.',
    ],
  },
  {
    version: '2.8.6',
    date: '2026-12-14',
    status: 'published',
    features: [
      'فتح ذكي للمصادر: يبحث التطبيق عن العمل داخل الموقع، ثم يعرض قائمة الحلقات أو الفصول، ثم يشغّل الجزء المطلوب فقط داخل مشغل أو قارئ My Zord.',
      'قارئ المانجا يستخرج صفحات الفصل من Mgeko ويعرضها كاملة داخل التطبيق، ويجلب قائمة الفصول الكاملة حتى لا تتوقف عند أول صفحة.',
    ],
    improvements: [
      'المصادر الطويلة تُحمّل حلقاتها على دفعات بدل إغراق الصفحة بآلاف الروابط.',
      'المواقع التي تبني المشغل بعد طلب محمي تُعرض في وضع تركيز قابل للضبط، مع إمكانية فتح الموقع الأصلي في أي وقت.',
      'زر المصدر يوضح الآن أنه يفتح كمشغل أو قارئ فقط، مع إمكانية لصق رابط حلقة أو فصل مباشرة.',
    ],
    fixes: [
      'المواقع التي تمنع التضمين تعرض تنبيهاً وخيار فتح المصدر بدل شاشة فارغة.',
      'صفحات فصل Mgeko تُعرض كصور متتابعة داخل قارئ My Zord بدل روابط موقع كامل.',
    ],
  },
  {
    version: '2.8.5',
    date: '2026-12-14',
    status: 'published',
    features: [
      'البحث يجلب كل صفحات النتائج بدل التوقف عند أول صفحة، مع إعادة المحاولة إذا تعطّل Jikan.',
      'المحتوى المقيّد يختفي تلقائياً من بطاقات المكتبة وأرقامها ومن الملف الشخصي في الوضع العادي، ويعود عند تفعيل المود.',
    ],
    improvements: [
      'علامة ملوّنة على بطاقة كل عمل موجود في المكتبة، واللون يحدد القائمة (أشاهد/أقرأ، مكتمل، لاحقاً، معلّق، متروك) مع مفتاح ألوان داخل البحث.',
      'المكتبة تتعامل مع 5000 عمل بسلاسة: عدّادات التبويبات تُحسب بمرور واحد بدل تكرار البحث في المفضلة لكل عمل.',
      'إخفاء تصنيفات Boys Love وGirls Love وAdult وMature وSmut من المكتبة والملف الشخصي أيضاً.',
    ],
    fixes: [
    ],
  },
  {
    version: '2.8.4',
    date: '2026-12-14',
    status: 'published',
    features: [
    ],
    improvements: [
      'تُحفظ هوية الأعمال المقيّدة أثناء التصفح حتى لا تعود للظهور في المكتبة أو الملف الشخصي بعد إخفاء المود.',
    ],
    fixes: [
    ],
  },
  {
    version: '2.8.3',
    date: '2026-12-14',
    status: 'published',
    features: [
      'إخفاء المحتوى المقيّد من كل الصفحات، بما فيها البحث وقوائم التحديث والإشعارات وسجل النشاط.',
      'البحث الكامل يجمع نتائج Jikan وAniList ويتابع تحميل الصفحات حتى نهاية النتائج.',
    ],
    improvements: [
      'المكتبة تتعامل مع آلاف الأعمال بتحميل تدريجي وأداء أفضل.',
      'بطاقات البحث والاستكشاف تُظهر شارة ملوّنة صغيرة تحدد قائمة العمل داخل مكتبتك.',
    ],
    fixes: [
      'إزالة أي مصطلحات للمحتوى المقيّد من قائمة التحديثات.',
    ],
  },
  {
    version: '2.8.2',
    date: '2026-12-14',
    status: 'published',
    features: [
      'المحتوى المقيّد مخفي افتراضياً عن الجميع، ويظهر فقط للحساب المصرّح بعد ضغطة مطوّلة على شعار My Zord، ويبقى لهذه الجلسة فقط ثم يختفي بعد إغلاق التطبيق.',
    ],
    improvements: [
      'تحميل أكثر ثباتاً: إعادة المحاولة تلقائياً عند ضغط AniList وتنظيم الطلبات لمنع ظهور «تعذّر تحميل البيانات».',
      'إخفاء الأعمال المقيّدة من البحث والاستكشاف والمواسم والجدول والمكتبة والبطاقات حتى يتم تفعيلها.',
    ],
    fixes: [
      'إصلاح أخطاء التحميل المتقطعة في الرئيسية والأقسام عند تزامن عدة طلبات.',
    ],
  },
  {
    version: '2.8.1',
    date: '2026-12-14',
    status: 'published',
    features: [],
    improvements: [
      'شاشة التشغيل تظهر عند كل فتح كامل للتطبيق، ولا تظهر عند العودة لصفحة مفتوحة بالفعل أو عند إعادة تحميلها.',
    ],
    fixes: [],
  },
  {
    version: '2.8.0',
    date: '2026-12-14',
    status: 'published',
    features: [
      'شاشة تشغيل جديدة بشعار My Zord الحلقي والنسبة المئوية الحية بين خطّين أحمرين، مع «LOADING...» أسفلها.',
      'علامة صغيرة ملوّنة على كل بطاقة عمل موجود في مكتبتك توضح القائمة: أشاهد/أقرأ (أخضر)، مكتمل (أحمر)، لاحقاً (أزرق)، معلّق (برتقالي)، متروك (رمادي).',
      'البحث السريع يعرض حتى 20 نتيجة لكل قسم مع زر «عرض كل نتائج الأنمي» و«عرض كل نتائج المانجا» للوصول إلى القائمة الكاملة.',
      'صفحة الاستكشاف تعرض العدد الكلي للنتائج أثناء التمرير، وتكمل تحميل الصفحات حتى النهاية.',
    ],
    improvements: [
      'التبديل بين الأنمي والمانجا في الاستكشاف يحافظ على كلمة البحث بدل مسحها.',
      'شرح سريع لألوان علامة المكتبة داخل صفحة الاستكشاف.',
      'البحث بالكلمات القصيرة مثل one أو the أو my لم يعد يُحوَّل إلى عنوان آخر، لذلك تظهر كل النتائج المطابقة.',
    ],
    fixes: [
      'إصلاح عدم ظهور كل نتائج البحث بسبب تحويل الكلمات القصيرة إلى أسماء بديلة.',
      'إصلاح توقف نتائج البحث عند أول 8 عناصر في نافذة البحث السريع.',
    ],
  },
  {
    version: '2.7.1',
    date: '2026-12-11',
    status: 'published',
    features: [
      'زر واحد أساسي «تابع القراءة/المشاهدة» مع شريط التقدم داخله (يظهر «اقرأ الآن» فقط عند عدم وجود تقدم)، وأُزيلت بطاقة المتابعة المنفصلة.',
      'الأخبار: بطاقة «عن العمل» بأسلوب كوناي (القصة، تاريخ البدء، الأستوديو/المؤلف، النوع، تكملة لـ…) وبطاقة «أهم النقاط» لأخبار الألعاب والأفلام وغيرها، وخطوط أصغر وأرتب.',
      'نافذة «أضف السلسلة كاملة» تظهر الآن عند أي إضافة للمكتبة من أي مكان، مع فحص لمرة واحدة يكمّل السلاسل الناقصة (أنمي إلى الأنمي ومانجا إلى المانجا).',
      'فلاتر المكتبة والأنمي والمانجا تعرض فقط التصنيفات الموجودة فعلاً في كل قسم على حدة.',
    ],
    improvements: [
      'المانهوا والمانها تُعرض دائماً باسمها الإنجليزي.',
      'الإحصائيات انتقلت من الملف الشخصي إلى صفحة الإحصائيات وحُذفت المتشابهة، والقائمة الجانبية فيها «الملف الشخصي» فقط.',
      'تحديث المكتبة عند كل فتح للتطبيق بعد الإغلاق الكامل، وبطاقة السلسلة أخف وأسرع.',
      'إرجاع صفوف الفصول غير المتاحة (باهتة) دون أي نص «قيد التجهيز».',
    ],
    fixes: [
      'التحديد المتعدد يعمل الآن في صفحة المواسم.',
      'حُذفت أيقونة النجمة من سجل النشاط.',
    ],
  },
  {
    version: '2.7.0',
    date: '2026-12-11',
    status: 'published',
    features: [
      'فلتر واحد موحّد بتصميم واحد في كل التطبيق (الاستكشاف، المكتبة، الأنمي، المانجا، الأحدث) بكل التصنيفات والوسوم وبحث داخلي وإخفاء تصنيفات.',
      'ضغطة مطوّلة تفتح نافذة الحالة، وإن استمررت ثانية إضافية يبدأ التحديد المتعدد في كل التطبيق، وأُزيل زر «تحديد» من المكتبة.',
      'الأخبار: صورة إلزامية لكل خبر، ورابط باسم العمل يفتح صفحته، ومصادر أكثر، وإعلانات الأجزاء والاقتباسات الجديدة، وإشعار لأخبار أعمال مكتبتك.',
      'القنوات الرسمية تنشر أخبار الأنمي والمانجا فقط مع الصورة ورابط العمل.',
      'صفحة «الأعمال الجديدة» تعرض الآن الأجزاء والأعمال المعلن عنها حديثاً (مثل اقتباسات المانهوا).',
      'القارئ: ملء الشاشة تلقائي، والعودة لنفس الفصل والصفحة بعد مغادرة التطبيق، وشريط التقدم يتناسب مع عدد الصفحات.',
      'صفحة العمل: زر «اقرأ الآن/شاهد الآن» ثم «أكمل» بعد أول تقدم، وإحصائيات مستخدمي My Zord، وقائمة الحالة صارت نافذة سفلية كاملة.',
      'القائمة الجانبية: «ملفي» و«الإعدادات» صفحتان مستقلتان بدل «حسابي»، وإضافة أسئلة شائعة منفصلة لكل سؤال في صفحة «عن التطبيق».',
      'Nova: واجهة محسّنة (تبويبات، اقتراحات سريعة، نسخ الردود، حقل كتابة متعدد الأسطر).',
    ],
    improvements: [
      'العناوين تُعرض بالروماجي أو الإنجليزية فقط، وتُخفى الفصول غير المتاحة بدل عرض «قيد التجهيز».',
      'البريد الرسمي للتواصل: myzord.team@gmail.com',
    ],
    fixes: [],
  },
  {
    version: '2.6.0',
    date: '2026-12-11',
    status: 'published',
    features: [
      'صفحة العمل: تبويب «الإحصائيات» (توزيع التقييمات وقوائم المستخدمين والمفضلة) وتبويب شخصيات جديد بكل الشخصيات وطاقم العمل.',
      'السلسلة كاملة: عند إضافة عمل تظهر نافذة بكل أجزائه (أنمي، مانجا، أفلام) لإضافتها دفعة واحدة، وتُجمع في بطاقة واحدة في المكتبة.',
      'علامة «مقروء/مشاهَد» بجانب كل فصل وحلقة، وشريط تقدم تحت «تابع من حيث توقفت».',
      'صفحة أخبار جديدة ببطاقات صور كبيرة، وكل خبر يُفتح داخل التطبيق.',
      'معرض صور رسمية للعمل وللشخصيات مع حفظ الصورة مباشرة.',
      'القارئ: تخطي تلقائي لصفحات المقدمات والنهايات، وقص الهوامش الفارغة في وضع ويبتون (يمكن إيقافهما من الإعدادات).',
      'القارئ: موسيقى هادئة تتغير حسب أجواء العمل وسطوع الصفحة، بمستوى صوت مستقل.',
      'قسم السلسلة: عرض حسب النوع أو «الترتيب الزمني» من اليمين إلى اليسار.',
      'وضع توفير تلقائي عند انخفاض البطارية عن 20% أو ارتفاع حرارة الجهاز.',
    ],
    improvements: [
      'قائمة الفصول كاملة دائماً؛ الفصل غير المتوفر يعرض «قيد التجهيز» داخل التطبيق بدل تحويلك لموقع آخر.',
      'قائمة حلقات جديدة بعناوين وصور وبحث وتمرير لا نهائي، وإعلان رسمي للحلقات غير المتاحة.',
      'القارئ: أدوات القائمة على اليمين، وأزرار التكبير تعمل مع التكبير بإصبعين.',
      'تغيير لغة الفصل يحافظ على نفس موضع القراءة.',
      'البحث يجد العمل بأي اسم رسمي: إنجليزي، روماجي، ياباني أو اسم بديل.',
      'صفحة واحدة لـ عن التطبيق والمساعدة والسياسات والتواصل، وصفحة واحدة للملف الشخصي والإحصائيات والإعدادات.',
      'الإشعارات تعرض أيقونة التطبيق وصورة العمل معاً.',
      'شاشة تشغيل أوضح، ولا تظهر عند الرجوع السريع للتطبيق.',
    ],
    fixes: [
      'زر حالة العمل يظهر كاملاً.',
      'إزالة الوميض عند الخروج من التطبيق والعودة إليه.',
    ],
    other: [],
  },
  {
    version: '2.5.0',
    date: '2026-12-10',
    status: 'published',
    features: [
      'شاشة تشغيل جديدة: دائرة تحميل من 1% إلى 100% مع ضوء يدور حولها.',
      'قارئ مانجا بتصميم جديد: شريط الفصل العائم، شريط أدوات جانبي، قائمة فصول مع بحث، تحكم بالتكبير، شريط صفحات جانبي، وتمرير تلقائي.',
      'الفصل التالي يُجهَّز في الخلفية فيُفتح فوراً، ويُحذف كل فصل تلقائياً بعد إنهائه.',
    ],
    improvements: [
      'قائمة الفصول تعرض رقم الفصل وعنوانه فقط، وبلغة واحدة تختارها من القارئ أو الإعدادات (التلقائي = لغة التطبيق).',
      'قائمة الفصول كاملة من الفصل الأول إلى الأخير؛ الفصول غير المتوفرة تفتح المنصات الرسمية.',
      'نبذة الشخصيات تُترجم الآن إلى العربية.',
    ],
    fixes: [
      'إصلاح الشاشة السوداء التي كانت تظهر عند التنقل السريع بين الصفحات.',
      'جلب الفصول أصبح أكثر ثباتاً مع الأعمال الطويلة جداً.',
    ],
    other: [],
  },
  {
    version: '2.4.0',
    date: '2026-12-10',
    status: 'published',
    features: [
      'صفحة «الأخبار» داخل التطبيق: أخبار الأنمي والمانغا والأفلام والألعاب بالعربية، مع تصنيفات وبحث، وتحل محل «استكشف» في الشريط السفلي.',
      '«ملفاتي» داخل صفحة كل عمل: اربط مجلد حلقاتك أو فصولك من جهازك أو من Google Drive أو بروابط مباشرة، ويرتّبها التطبيق تلقائياً (01، 02، 03…).',
      'الحفظ دون اتصال تلقائياً: الحلقة أو الفصل الحالي والتالي فقط للأعمال في «يشاهد حالياً» و«يقرأ حالياً»، ويُحذف كل جزء فور إنهائه.',
      'مشغل جديد: تقديم وترجيع 10 و30 ثانية، سرعات من 0.5x إلى 2x، صورة داخل صورة، وضع المسرح، تخطي المقدمة والنهاية، والحلقة التالية تلقائياً بعد 5 ثوانٍ.',
      'ترجمات بصيغ SRT و VTT و ASS مع التحكم بالحجم واللون وشفافية الخلفية والارتفاع ومزامنة التوقيت، وتبديل المسارات الصوتية.',
      'إيماءات المشغل: نقرتان للتقديم أو الترجيع، والسحب عمودياً للسطوع (يسار) والصوت (يمين).',
      'قارئ مانجا جديد: من اليمين لليسار أو العكس بصفحة أو صفحتين، وضع ويبتون بمسافة قابلة للتعديل، ملاءمة العرض أو الارتفاع، تكبير بالإصبعين، وفلتر السطوع والدفء.',
      'شريط صور مصغّرة للصفحات، وبطاقة نهاية الفصل للانتقال للفصل التالي.',
      'قسم «التخزين دون اتصال» في الإعدادات: حجم الملفات المحفوظة وزر مسحها كلها.',
    ],
    improvements: [
      'فيديو الافتتاحية يُعرض مرة واحدة فقط عند أول تشغيل للتطبيق، بلا أزرار فوقه.',
      'قناة تيليجرام واحدة «My Zord» للحلقات والفصول والأخبار، وكل منشور يوضح نوعه: أنمي أو مانجا أو مانهوا أو مانها أو خبر.',
    ],
    fixes: [
      'صفحة تفاصيل المانجا تعرض معلوماتها الخاصة (المؤلف، الفصول، المجلدات، سنوات النشر، المجلة) وحالتها بالعربية بدلاً من حقول الأنمي.',
    ],
    other: [],
  },
  {
    version: '2.3.1',
    date: '2026-12-09',
    status: 'published',
    features: [],
    improvements: [
      'تحديث تصميم صفحة العمل بالكامل: واجهة علوية وبطاقات معلومات وشخصيات أوضح، وتبويبات بمؤشر متحرك.',
      'شاشة الحلقة عند عدم توفر مصدر تشغيل أصبحت أوضح، مع زر مباشر للمشاهدة على المنصات الرسمية.',
      'إزالة «ملفاتي» من القائمة الجانبية.',
    ],
    fixes: [],
    other: [],
  },
  {
    version: '2.3.0',
    date: '2026-12-05',
    status: 'published',
    features: [
      'قارئ مانجا جديد: وضع تمرير طولي (ويبتون) ووضع صفحة بصفحة، مع اتجاه القراءة من اليمين لليسار.',
      'فصول MangaDex بالعربية والإنجليزية مع شارة AR / EN، اسم فريق الترجمة، وفلتر اللغة.',
      '«تابع القراءة» و«تابع المشاهدة»: يحفظ التطبيق مكانك ويظهر في صف جديد بالرئيسية.',
      '«ملفاتي»: افتح مانجا .cbz / .zip أو فيديو مع ترجمة .srt / .vtt من جهازك مباشرة.',
      'تحميل ملف ترجمة من جهازك داخل المشغل لأي حلقة.',
      'Nova تبحث الآن في بيانات حية لآخر الفصول والحلقات بدلاً من الاعتماد على الذاكرة.',
    ],
    improvements: [
      'أيقونة التطبيق بحجم مناسب على الشاشة الرئيسية للهاتف.',
      'الترجمة العربية في المشغل تُعرض باتجاه صحيح وبخط أوضح.',
      'النسخة الاحتياطية تشمل الآن «تابع من حيث توقفت» وإعدادات المظهر والقارئ.',
    ],
    fixes: [],
    other: [],
  },
  {
    version: '2.2.0',
    date: '2026-12-05',
    status: 'published',
    features: [
      'مشغل حلقات جديد بالكامل: تقديم وإرجاع 10 ثوانٍ، نقرتان على الشاشة للتقديم، شريط تقدم قابل للسحب، إعدادات السرعة والترجمة والجودة، والعرض على التلفاز.',
      'ملخصات القصص بالعربية في صفحة العمل والصفحة الرئيسية وChrono Drop.',
      'الفلتر الذكي في الاستكشاف: زر واحد يفتح فلتراً كبيراً مع اقتراحات جاهزة بضغطة.',
      'Chrono Drop بتصميم جديد: خط زمني حسب تاريخ الصدور مع بطاقات أكبر.',
      'روابط القنوات الرسمية داخل التطبيق.',
    ],
    improvements: [
      'تصميم موحّد للبطاقات في كل الصفحات.',
      'الضغط المطوّل يعمل في الرئيسية والاستكشاف والمواسم وكل الصفحات.',
      'فيديو الافتتاحية بنسخة طولية تملأ شاشة الهاتف بالكامل.',
    ],
    fixes: [
      'إصلاح الشاشة السوداء التي كانت تظهر عند الضغط المطوّل على أي بطاقة.',
      'شارة «جديد» لم تعد تظهر على أعمال لم تصدر بعد.',
    ],
    other: [],
  },
  {
    version: '2.1.0',
    date: '2026-12-05',
    status: 'published',
    features: [
      'شعار My Zord الجديد في كل مكان، مع فيديو افتتاحي جديد مبني عليه.',
      'تخصيص المظهر: 7 ألوان رئيسية، وخلفية أسود أو رمادي أو كحلي، وحجم البطاقات والخط وشكل الزوايا.',
      'إعدادات جديدة: لغة أسماء الأعمال، وصفحة البداية، وإظهار أو إخفاء التقييم والأسماء، وإيقاف الحركات.',
      'قسم «حول التطبيق» في الإعدادات مع رقم الإصدار وما الجديد.',
      'زر «استكشف» في الشريط السفلي.',
      'الملف الشخصي: أعمالك الحالية ومفضلتك وآخر نشاطك واختصارات سريعة.',
    ],
    improvements: [
      'صفحة الاستكشاف أصبحت للبحث والتصفح فقط، بتصميم جديد وبحث فوري أثناء الكتابة واختصارات للترتيب والتصنيفات.',
      'صفحة العمل تفتح فوراً عند الضغط على أي بطاقة، والمصدر الاحتياطي يعمل مباشرة إذا تعطل المصدر الأساسي.',
      'إشعارات أبسط وواضحة بدون رموز تعبيرية، مع شعار My Zord في أعلى الإشعار.',
      'زر مشاركة العمل انتقل لأعلى الصفحة بجانب زر الرجوع.',
    ],
    fixes: [
      'زر «أضف للمكتبة» يظهر كاملاً على الشاشات الصغيرة.',
    ],
    other: [],
  },
  {
    version: '2.0.0',
    date: '2026-12-05',
    status: 'published',
    features: [
      'My Zord أصبح يعمل على خوادمه الخاصة بالكامل بعد الانتقال من Base44.',
      'واجهة Nova الجديدة: شاشة موافقة، واختيار ما يراه من مكتبتك، وإخفاء الحرق، وصفحة تحليل لذوقك.',
      'شعار جديد وفيديو افتتاحي متحرك مع صوت يظهر عند كل تشغيل بملء الشاشة (يمكن إيقافه من الإعدادات).',
      'تحديث إلزامي تلقائي: عند صدور نسخة جديدة تظهر شاشة توضح الخطوات والوقت المتوقع ثم يُعاد التشغيل تلقائياً.',
      'قسم «أين تشاهده / تقرأه رسمياً» وزر مشاركة رابط العمل في صفحة كل عمل.',
      'فلتر النوع في الاستكشاف: مانجا / مانهوا / مانها / ون شوت.',
      'تغيير كلمة المرور من الإعدادات، وخلفية أسود أو رمادي.',
      'ترتيب صفحة المواسم حسب الشعبية أو التقييم أو الأعضاء أو الاسم.',
    ],
    improvements: [
      'صفحة بيانات العمل تفتح أسرع وتنتقل للمصدر الاحتياطي خلال ثانيتين ونصف بدل 12 ثانية.',
      'تمييز المانجا والمانهوا والمانها بالاسم واللون في صفحة العمل والبطاقات.',
      'صفحة المواسم: التنقل السريع بين المواسم يلغي الطلبات القديمة ويعرض الموسم الجديد فوراً.',
      'التمرير اللانهائي يحمّل مبكراً، مع زر إعادة المحاولة عند فشل التحميل.',
      'تحميل مسبق ذكي: بيانات العمل تبدأ بالتحميل لحظة لمس البطاقة، وصفحات التطبيق تُجهَّز في الخلفية.',
      'إشعارات الهاتف بنص واضح بدون رموز تعبيرية مع شعار التطبيق.',
      'صفحتا الأنمي والمانجا في المكتبة بشبكة واحدة مرتبة، وتجميع المواسم في مجلد واحد بشكل أدق.',
      'صفحات الدخول والتسجيل واستعادة كلمة المرور أصبحت بالعربية.',
    ],
    fixes: [
      'أزرار الشريط العلوي (البحث، الإشعارات، Nova، القائمة) تستجيب للمس من أي جزء منها.',
      'الشخصيات والأعمال المرتبطة والمقترحات تظهر حتى عند تعطل المصدر الأساسي، وصفحة الشخصية تعمل.',
      'زر المفضلة يحفظ حالته ولا يحذف العمل عند إعادة فتحه.',
      'فلاتر التصنيف والسنة تعمل، وأسماء التصنيفات مصححة.',
      'قائمة الإجراءات السريعة بالضغط المطوّل لم تعد تختفي عند رفع الإصبع.',
      'تبديل الحسابات وقفل الرمز السري والإعدادات تعمل فوراً.',
      'تعطل صفحة بيانات العمل عند استخدام المصدر الاحتياطي.',
      'إيقاف نافذة Google التي كانت تظهر عند الضغط المطوّل.',
    ],
    other: [
      'تحسينات أمان: حماية الروابط من التوجيه الخارجي، وحماية خادم الإشعارات، وحدود للصور المرفوعة.',
      'إزالة مصادر البث غير المرخّصة من مشغّل الحلقات.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-10-01',
    status: 'published',
    features: [
      'نظام إشعارات التحديثات: نافذة منبثقة تعرض رقم الإصدار وتاريخه والتغييرات المؤكدة عند أول فتح بعد تحديث جديد، مع حفظ الإصدار المُشاهد.',
      'بحث وفرز وتحديث في صفحة المواسم مع منع تكرار الأعمال وإخفاء البطاقات الناقصة.',
      'موجز «أحدث الحلقات» يعتمد بيانات مؤكدة من الجدول الزمني للبث مع رقم حلقة محقّق وبطاقة واحدة لكل عمل وترتيب حسب وقت البث.',
    ],
    improvements: [
      'صفحة معلومات العمل تستعيد البيانات تلقائياً من مصدر احتياطي عند تعذّر المصدر الأساسي، مع زر إعادة محاولة وعرض التصنيف العمري والعناوين البديلة.',
    ],
    fixes: [],
    other: [],
  },
];

const SEEN_KEY = 'zord_seen_version';

export function getSeenVersion() {
  try { return localStorage.getItem(SEEN_KEY) || ''; } catch { return ''; }
}

export function markVersionSeen(v) {
  try { localStorage.setItem(SEEN_KEY, v); } catch {}
}

// A field is either the legacy shape (a plain string/array, authored Arabic
// only) or the bilingual shape ({ ar, en }) used from v2.11.3 on. This reads
// either one in the requested language, falling back to Arabic.
function pickLang(value, lang) {
  if (value == null) return value;
  if (Array.isArray(value) || typeof value === 'string') return value; // legacy shape
  return value[lang] ?? value.ar ?? value.en ?? (Array.isArray(value.ar) ? [] : '');
}

/** A release-history entry with summary/features/improvements/fixes/other
 * resolved to the given app language (falls back to Arabic for older,
 * Arabic-only entries and for a missing translation). */
export function localizeEntry(entry, lang = 'ar') {
  if (!entry) return entry;
  return {
    ...entry,
    summary: pickLang(entry.summary, lang),
    features: pickLang(entry.features, lang) || [],
    improvements: pickLang(entry.improvements, lang) || [],
    fixes: pickLang(entry.fixes, lang) || [],
    other: pickLang(entry.other, lang) || [],
  };
}

// Latest release the user hasn't acknowledged yet, or null.
export function getPendingUpdate(lang = 'ar') {
  const seen = getSeenVersion();
  const latest = RELEASE_HISTORY[0];
  if (!latest) return null;
  if (latest.version === seen) return null;
  const localized = localizeEntry(latest, lang);
  // Only show if there's at least one confirmed change to display.
  const hasContent =
    (localized.features?.length || 0) + (localized.improvements?.length || 0) +
    (localized.fixes?.length || 0) + (localized.other?.length || 0) > 0;
  return hasContent ? localized : null;
}