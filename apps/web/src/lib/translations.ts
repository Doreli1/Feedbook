export type Lang = 'he' | 'en';

const translations = {
  he: {
    // Shared
    loading: 'טוען…',
    signOut: 'יציאה',
    saving: 'שומר…',
    back: 'חזרה',
    unsavedChangesTitle: 'לפני שאתם עוזבים',
    unsavedChangesDescription: 'ביצעתם כמה שינויים בעמוד זה. אם תעזבו כעת, השינויים הללו לא יישמרו.',
    leaveStepConfirm: 'יציאה',
    confirmSignOutTitle: 'התנתקות מהמערכת',
    confirmSignOutDescription: 'לחיצה על \'יציאה\' תנתק אתכם מהחשבון ותחזיר אתכם למסך ההתחברות.',

    // SignInUp
    restaurantManagement: 'ניהול מסעדה',
    tabSignIn: 'התחברות',
    tabSignUp: 'יצירת חשבון',
    email: 'אימייל',
    password: 'סיסמה',
    showPassword: 'הצג סיסמה',
    hidePassword: 'הסתר סיסמה',
    forgotPassword: 'שכחתי סיסמה',
    signInBusy: 'רגע…',
    accountCreatedInfo: 'החשבון נוצר. אם נדרש אימות מייל, בדוק/י את תיבת הדואר לפני ההתחברות.',
    forgotPasswordTitle: 'שחזור סיסמה',
    forgotPasswordSubtitle: 'הזן/י את כתובת המייל שלך ונשלח קישור לבחירת סיסמה חדשה.',
    sendResetLink: 'שליחת קישור לאיפוס',
    sendingReset: 'שולח…',
    backToSignIn: 'חזרה להתחברות',
    resetLinkSentInfo: 'אם קיים חשבון עם כתובת המייל הזו, נשלח אליו קישור לאיפוס הסיסמה.',
    resetLinkExpiredError: 'קישור האיפוס הזה כבר נוצל או שפג תוקפו. כל קישור תקף לשימוש חד-פעמי בלבד — יש לבקש קישור חדש ולהשתמש רק בו.',
    genericLinkError: 'הקישור הזה אינו תקין. יש לבקש קישור חדש.',

    // MfaEnroll
    mfaEnrollTitle: 'הגדרת אימות דו-שלבי',
    mfaEnrollSubtitle:
      'נדרש לכל חשבון צוות. סרוק/י את הקוד עם אפליקציית אימות (Google Authenticator, Authy וכו׳) — לא ניתן להתחבר בלעדיו.',
    manualEntryKey: 'מפתח להזנה ידנית',
    sixDigitCode: 'קוד בן 6 ספרות',
    verifyAndContinue: 'אימות והמשך',
    verifying: 'מאמת…',
    signOutAndStartOver: 'יציאה והתחלה מחדש',

    // MfaChallenge
    mfaChallengeTitle: 'הזן/י את קוד האימות',
    mfaChallengeSubtitle: 'פתח/י את אפליקציית האימות והזן/י את הקוד הנוכחי בן 6 הספרות.',
    verify: 'אימות',

    // RestaurantDetailsForm
    restaurantDetailsTitle: 'פרטי המסעדה',
    restaurantDetailsSubtitle:
      'תודה שהצטרפת! נשמח להכיר את המסעדה שלך — הפרטים נשמרים אוטומטית תוך כדי מילוי.',
    restaurantDetailsSubTabDetails: 'פרטי מסעדה',
    restaurantDetailsSubTabOverhead: 'הוצאות עקיפות',
    restaurantName: 'שם המסעדה',
    restaurantLogo: 'לוגו המסעדה',
    logoUpload: 'העלאת לוגו',
    logoReplace: 'החלפת לוגו',
    logoHelp: 'יוצג לסועדים במסך פרטי המסעדה מיד לאחר סריקת קוד ה-QR.',
    restaurantDescription: 'תיאור המסעדה',
    restaurantDescriptionPlaceholder: 'כמה משפטים על המסעדה שלכם — הקונספט, האווירה, מה מייחד אתכם',
    cuisineTags: 'סגנון מטבח',
    cuisineDairy: 'חלבי',
    cuisineMeat: 'בשרי',
    cuisineFish: 'דגים',
    cuisineAsian: 'אסייתי',
    cuisineKosherExclusiveHint: 'מסעדה מאושרת כשרות יכולה לבחור רק אחד מבין חלבי או בשרי.',
    hoursKosherClosedSaturdayHint: 'מסעדה מאושרת כשרות סגורה אוטומטית בשבת. אם המסעדה פותחת במוצאי שבת, אפשר להגדיר שעת פתיחה מוקדמת ביותר למעלה, ואז להוסיף טווח שעות לשבת.',
    hoursKosherSaturdayEveningHint: 'ניתן להגדיר שעות פעילות בשבת רק החל מהשעה {time} ואילך — כל טווח שעות שמתחיל לפני כן יוסר אוטומטית בשמירה.',
    hoursKosherSaturdayEarliestOpenLabel: 'שעת הפתיחה המוקדמת ביותר בשבת (מוצאי שבת)',
    hoursKosherSaturdayNoFloorError: 'לא ניתן לשמור את טווח השעות {range} בשבת לפני שמגדירים שעת פתיחה מוקדמת ביותר בשבת (למעלה).',
    hoursKosherSaturdayTooEarlyError: 'טווח השעות {range} בשבת מתחיל לפני שעת הפתיחה המוקדמת ביותר שהוגדרה ({time}) — יש לתקן את שעת הפתיחה בטווח, או את השעה המוקדמת ביותר למעלה.',
    cancellationWindow: 'מדיניות ביטול הזמנה',
    cancellationWindowUnit: 'דקות מרגע ביצוע ההזמנה',
    cancellationWindowHelp: 'סועד יוכל לבטל מנה שהזמין כל עוד לא חלף פרק הזמן הזה מרגע ביצוע ההזמנה.',
    vatRateLabel: 'שיעור מע"מ',
    vatRateHelp: 'משמש לחישוב מחיר הבסיס (לפני מע"מ) של כל מנה במסך הרווחיות. מחיר המנה בתפריט תמיד כולל מע"מ, כנדרש בחוק.',
    address: 'כתובת',
    phone: 'טלפון נייד',
    phonePrefixPlaceholder: 'קידומת',
    phoneNumberPlaceholder: '1234567',
    phoneInvalid: 'יש להזין קידומת ומספר בן 7 ספרות',
    hours: 'שעות פעילות',
    hoursDaysFrom: 'מ-',
    hoursDaysTo: 'עד',
    hoursAddRange: '+ הוספת טווח שעות',
    hoursRemoveRange: 'הסרה',
    // Bar's own schedule (2026-11-02) — independent of the restaurant's
    // general hours above, reusing the exact same hoursDaysFrom/
    // hoursDaysTo/hoursAddRange/hoursRemoveRange/day* editor. Only shown
    // once an existing restaurant is being edited (same gating as the
    // kosher section), regardless of whether a bar table currently exists —
    // harmless to configure in advance, and avoids threading `tables` into
    // this form just for a visibility gate.
    // Kitchen closing cutoff (2026-11-02) — common restaurant practice:
    // the kitchen stops taking food orders some minutes before the
    // restaurant's own closing time; drinks stay orderable regardless.
    kitchenCutoffLabel: 'סגירת מטבח לפני סגירת המסעדה',
    kitchenCutoffUnit: 'דקות',
    kitchenCutoffHelp: 'כמה דקות לפני שעת הסגירה הכללית המטבח מפסיק לקבל הזמנות מנות. 0 או ריק = המטבח פתוח עד שעת הסגירה עצמה. הזמנות שתייה אינן מושפעות.',
    barHoursArchivedNotice: 'הבר הועבר לארכיון, ולכן שעות הפעילות שלו אינן ניתנות לעריכה כרגע. ניתן לשחזר אותו במסך ניהול השולחנות.',
    barHoursSectionHeading: 'שעות פעילות בר',
    // Updated 2026-11-02 (reversed decision) — the bar is no longer an
    // independent schedule; it must always fit inside the restaurant's own
    // general hours (see findUncontainedBarRule in hoursContainment.ts).
    barHoursSectionHint: 'חייבות להיות בתוך שעות הפעילות הכלליות של המסעדה. ללא טווח מוגדר, הבר פעיל כל עוד המסעדה עצמה פעילה (אלא אם הופעל מתג ידני).',
    barHoursOutsideGeneralHours: 'טווח שעות הבר "{range}" חורג משעות הפעילות הכלליות של המסעדה. יש להתאים את אחד מהם לפני השמירה.',
    daySun: "א'",
    dayMon: "ב'",
    dayTue: "ג'",
    dayWed: "ד'",
    dayThu: "ה'",
    dayFri: "ו'",
    daySat: "ש'",
    fillRequiredFields: 'יש למלא שם, כתובת וטלפון כדי לשמור',
    savedAsDraft: 'נשמר כטיוטה ✓',
    continue: 'המשך',
    cancel: 'ביטול',

    // KosherStatusForm
    kosherStepTitle: 'סטטוס כשרות',
    kosherStepSubtitle: 'אופציונלי — ניתן לדלג ולהוסיף מאוחר יותר.',
    kosherQuestion: 'האם המסעדה מאושרת כשרות?',
    // Neutral upload-field wording (2026-10-18) — this button is now shared
    // with the post-approval Restaurant Details screen too, where there's
    // no yes/no question above it for "כן, יש לי תעודה" to answer.
    kosherYesUpload: 'העלאת קובץ / סריקה',
    kosherSkip: 'דלג/י בינתיים',
    kosherUploadLabel: 'קובץ תעודת הכשרות (JPG, PNG או PDF, עד 10MB)',
    kosherUploading: 'מעלה…',
    kosherCertified: 'המסעדה מאושרת כשרות ✓',
    // Same text without the trailing "✓" — used next to a separate CheckIcon
    // in KosherCertificateUpload.tsx, where the Unicode mark would duplicate
    // the icon right beside it (2026-10-18, per explicit request). The
    // ReviewSubmitForm.tsx usage of kosherCertified above has no icon of its
    // own, so it keeps the "✓" baked into the text.
    kosherCertifiedLabel: 'המסעדה מאושרת כשרות',
    kosherExpiryLabel: 'תוקף התעודה עד',
    kosherExpiredWarning: 'תוקף התעודה פג — יש לחדש ולהעלות תעודה מעודכנת.',
    kosherExpiringSoonWarning: 'תוקף התעודה יפוג בעוד {days} ימים — מומלץ לחדש בקרוב.',
    kosherRemove: 'הסרת תעודה',
    kosherSectionHeading: 'כשרות',
    kosherRequiredHint: 'שדה חובה — יש להעלות תעודת כשרות כדי שהמסעדה תסומן כמאושרת.',
    kosherFileTooLarge: 'הקובץ גדול מ-10MB',
    kosherUnsupportedType: 'פורמט קובץ לא נתמך (JPG, PNG או PDF בלבד)',
    // Fixed disclaimer, Content Guidelines §7.2א — not restaurant-editable,
    // do not reword.
    kosherDisclaimer:
      'המידע מבוסס על הצהרה עצמית של המסעדה ואינו מאומת על ידי Feedbook; לבירור נוסף יש לפנות ישירות לצוות המסעדה או לגורם המפקח.',

    // MenuBuilderForm + TableManagerForm (sub-steps of the "הגדרת המסעדה" parent step)
    menuSetupTitle: 'הגדרת תפריט',
    menuStepSubtitle: 'הוסיפו קטגוריה אחת לפחות ומנה אחת לפחות כדי להמשיך — אפשר להרחיב את התפריט בכל שלב מאוחר יותר.',
    categoryNamePlaceholder: 'שם קטגוריה (למשל: מנות עיקריות)',
    addCategory: 'הוספת קטגוריה',
    editCategory: 'עריכת שם הקטגוריה',
    deleteCategory: 'מחיקת קטגוריה',
    // Dashboard's own "תפריטים" module header (2026-10-29, per explicit
    // request) — distinct from menuSetupTitle above, which is the
    // registration wizard's own step framing, not this ongoing-management
    // screen's. Same warm, second-person tone as accountsTitle/Subtitle.
    menuManagerTitle: 'תפריטים',
    menuManagerSubtitle:
      'כאן בונים ומנהלים את התפריט המלא של המסעדה - קטגוריות, מנות, מחירים, תוספות וזמינות. כל עדכון שתשמרו כאן מתעדכן אצל הסועדים באפליקציה מיידית, כך שהתפריט שהם רואים תמיד משקף בדיוק את מה שבאמת מוגש היום.',
    addDish: '+ הוספת מנה',
    editDish: 'עריכת מנה',
    deleteDish: 'מחיקת מנה',
    saveDish: 'שמירת מנה',
    addDishDrink: '+ הוספת שתייה',
    editDishDrink: 'עריכת שתייה',
    deleteDishDrink: 'מחיקת שתייה',
    saveDishDrink: 'שמירת שתייה',
    menuMinimumNotMet: 'נדרשת לפחות קטגוריה אחת עם מנה אחת כדי להמשיך.',
    dishNamePlaceholder: 'שם המנה',
    dishNamePlaceholderDrink: 'שם השתייה',
    dishPricePlaceholder: 'מחיר',
    dishPriceRequiredError: 'שדה חובה — יש להזין מחיר גדול מ-0.',
    dishDescriptionLabel: 'תיאור',
    dishDescriptionPlaceholder: 'תיאור קצר (עד 400 תווים)',
    dishPhotoUpload: 'העלאת תמונה',
    dishPhotoReplace: 'החלפת תמונה',
    dishPhotoAdd: 'הוספת תמונות',
    dishPhotoPrimaryBadge: 'ראשית',
    dishPhotoMakePrimary: 'הפוך לראשית',
    dishPhotoRemove: 'הסרת תמונה',
    dishPriceFrom: 'החל מ-',
    dishSizeOptionsLabel: 'אפשרויות הגשה (גדלים/משקלים שונים, כל אחת עם מחיר משלה)',
    dishSizeOptionsHint: 'לדוגמה: "350 גרם" ב-₪90, "מוכפל" ב-₪130. אם מוגדרת לפחות אפשרות אחת, מחיר המנה בתצוגה יוצג כ"החל מ-" המחיר הזול ביותר. הסימון "ברירת מחדל" קובע גם איזו אפשרות תיבחר מראש לסועד במסך ההזמנה, וגם משמש כמחיר הבסיסי של המנה בכל מקום שלא מציג את מלוא רשימת האפשרויות.',
    dishSizeOptionsLabelDrink: 'אפשרויות הגשה (כוסית / בקבוק, גדלים שונים וכד׳), כל אחת עם מחיר משלה',
    dishSizeOptionsHintDrink: 'לדוגמה: "כוסית" ב-₪28, "בקבוק" ב-₪120, או "חצי ליטר מהחבית" ב-₪32. אם מוגדרת לפחות אפשרות אחת, המחיר בתצוגה יוצג כ"החל מ-" הזול ביותר.',
    dishSizeOptionNamePlaceholder: 'סוג הגשה',
    dishSizeOptionPricePlaceholder: 'מחיר',
    dishSizeOptionNameColumnLabel: 'סוג הגשה',
    dishSizeOptionPriceColumnLabel: 'מחיר',
    dishSizeOptionDiscountColumnLabel: 'מחיר מוזל (לא חובה)',
    dishSizeOptionDiscountPlaceholder: 'ללא הנחה',
    dishSizeOptionDiscountHint: 'מחיר סופי מוזל לגודל הזה בלבד. אם ריק, חלה על הגודל הזה ההנחה הכללית של המנה (אם מוגדרת).',
    dishSizeOptionDiscountRangeError: 'המחיר המוזל חייב להיות גדול מ-0 ונמוך מהמחיר המקורי, עבור: {sizes}',
    dishSizeOptionAdd: '+ הוספת אפשרות הגשה',
    dishSizeOptionRemove: 'הסרת אפשרות',
    dishModifierGroupInUseError: 'לא ניתן לבטל קבוצה זו — לפחות אחת מהאפשרויות בה כבר משויכת להזמנות קיימות.',
    dishModifierOptionInUseError: 'לא ניתן להסיר אפשרות זו — היא כבר משויכת להזמנות קיימות.',
    dishAddonsLabel: 'תוספות למנה',
    dishAddonsHint: 'הוסיפו תוספות שהסועד יכול לבחור בעת ההזמנה — בתשלום נוסף או בחינם, עם אפשרות לצרף תמונה לכל תוספת (במידת הצורך).',
    dishAddonSelectionModeLabel: 'סוג בחירה',
    dishAddonSelectionSingle: 'בחירה אחת בלבד',
    dishAddonSelectionMultiple: 'בחירה מרובה',
    dishAddonIngredientsHint: 'קשרו לחומרי גלם כדי שהמלאי ינוכה אוטומטית כשסועד בוחר בתוספת הזו.',
    dishOptionPhotoMissingWarning: 'מומלץ להוסיף תמונה — עוזר לסועד להבדיל בין האפשרויות.',
    dishAddonNamePlaceholder: 'שם התוספת',
    dishAddonPricePlaceholder: 'מחיר',
    dishAddonAdd: '+ הוספת תוספת',
    dishAddonRemove: 'הסרת תוספת',
    dishDrinkAddonsLabel: 'תוספות שתייה',
    dishDrinkAddonsHint: 'הוסיפו תוספות שתייה שהסועד יכול לבחור בעת ההזמנה — בתשלום נוסף או בחינם, עם אפשרות לצרף תמונה לכל תוספת (במידת הצורך).',
    dishDrinkAddonNamePlaceholder: 'שם תוספת השתייה',
    dishDrinkAddonPricePlaceholder: 'מחיר',
    dishDrinkAddonAdd: '+ הוספת תוספת שתייה',
    dishDrinkAddonRemove: 'הסרת תוספת שתייה',
    dishServingVariantsToggleLabel: 'בחירת הגשה (בקבוק/חבית)',
    dishServingVariantBottleLabel: 'בקבוק',
    dishServingVariantDraftLabel: 'חבית',
    dishServingVariantNamePlaceholder: 'שם הפורמט (לדוגמה: בקבוק, חבית - חצי ליטר)',
    dishServingVariantPricePlaceholder: 'מחיר',
    dishServingVariantAdd: '+ הוספת פורמט הגשה',
    dishServingVariantRemove: 'הסרת פורמט הגשה',
    dishServingVariantAllOption: 'כל הפורמטים',
    dishDonenessLabel: 'מידות עשייה',
    dishDonenessHint: 'לדוגמה: נא, מדיום, וול-דאן. ברגע שמוגדרת אפשרות אחת לפחות, הסועד יידרש לבחור אחת מהן כדי להזמין את המנה. ניתן לצרף תמונה לכל מידת עשייה (במידת הצורך).',
    dishDonenessNamePlaceholder: 'מידת עשייה',
    dishDonenessAdd: '+ הוספת מידת עשייה',
    dishDonenessRemove: 'הסרת מידת עשייה',
    dishOptionPhotoAdd: 'הוספת תמונה',
    dishOptionPhotoRemove: 'הסרת תמונה',
    dishFeedstarsEligibleLabel: 'המנה משתתפת בתוכנית ההטבות Feedstars',
    dishFeedstarsEligibleLabelDrink: 'השתייה משתתפת בתוכנית ההטבות Feedstars',
    dishFeedstarsBadge: 'Feedstars',
    // bar_orderable (2026-10-15) — מוצג רק למסעדה עם שורת בר פעילה
    // (Implementation Plan §10, תנאי ההפעלה).
    dishBarOrderableLabel: 'ניתן להזמין גם מהבר',
    // Moved from a two-button bulk action inside the category's open
    // accordion to a single flag toggle beside the edit icon, on the
    // card's own collapsed header (2026-10-29, per explicit request).
    categoryBarOrderableTooltip: 'זמין גם מהבר (לכל הקטגוריה)',
    // Safety-net confirmation shown only when switching the toggle OFF
    // (2026-10-29, per explicit request) — this is a bulk action that
    // overwrites every dish's own bar_orderable value, including dishes a
    // manager may have set individually, so turning it off deserves a
    // second look; turning it back on doesn't need the same friction.
    categoryBarOrderableOffConfirmTitle: 'כיבוי זמינות מהבר לכל הקטגוריה',
    categoryBarOrderableOffConfirmDescription:
      'הפעולה תסמן את כל המנות בקטגוריה הזו כלא זמינות להזמנה מהבר - כולל מנות שסומנו בעבר כזמינות מהבר בנפרד, באופן ידני. ניתן להדליק את המתג שוב בכל שלב, אך אז תצטרכו לסמן מחדש כל מנה שתרצו להחריג.',
    categoryBarOrderableOffConfirmLabel: 'המשך',
    dishDiscountLabel: 'הנחה (לא חובה)',
    dishDiscountHint: 'אם מוגדר, באפליקציה יוצג המחיר המקורי עם קו חוצה לצידו המחיר המוזל ואחוז ההנחה.',
    dishDiscountModePercent: 'לפי אחוז',
    dishDiscountModeFixedPrice: 'מחיר קבוע',
    dishDiscountFixedPriceHint: 'המחיר הסופי המוזל שהסועד ישלם. אחוז ההנחה יחושב ויוצג באפליקציה אוטומטית. זמין רק למנה ללא גדלי הגשה.',
    dishDiscountFixedPriceBlockedBySizesError: 'לא ניתן להגדיר מחיר קבוע ברמת המנה כשיש גדלי הגשה. הגדר מחיר מוזל לכל גודל בנפרד בטבלת גדלי ההגשה למטה, או עבור למצב "לפי אחוז" שיחול אחיד על כל הגדלים.',
    dishDiscountFixedPriceRangeError: 'המחיר המוזל חייב להיות גדול מ-0 ונמוך מהמחיר המקורי של המנה.',
    dishDiscountBadgeLabel: 'הנחה של {percent}%',
    dishPrepTimeLabel: 'זמן הכנה משוער (לא חובה)',
    dishPrepTimeUnit: 'דק׳',
    dishPrepTimeHint: 'אם מוגדר, מסך המטבח יציג חיווי צבע רמזור לפי חריגה מזמן ההכנה של המנה בציר ההזמנות הפעילות.',
    categorySectionFood: 'מנות',
    categorySectionDrink: 'שתייה',
    categorySectionLabel: 'סוג קטגוריה',

    // TableStatusBoard (2026-10-15) — PRD §5.1.3 "ניהול סטטוס שולחן", לא היה
    // מוצג בשום מקום עד עכשיו. שלושה סטטוסים: פנוי/תפוס/ממתין לניקיון (לא
    // "ממתין לחשבון" כפי שה-PRD המקורי ניסח — אין שלב כזה אצלנו, הסועד
    // משלם מהנייד בלי מלצר).
    tableStatusBoardTitle: 'מצב שולחנות',
    tableStatusBoardSubtitle: 'תצוגה חיה — מתעדכן אוטומטית כשסועד מצטרף לשולחן או שהחשבון נסגר.',
    tableStatusAvailable: 'פנוי',
    tableStatusOccupied: 'תפוס',
    tableStatusAwaitingCleaning: 'ממתין לניקיון',
    // 2026-11-02 — display-only status an 'available' table shows once
    // restaurant_is_active says the restaurant is closed (see
    // TableStatusBoard.tsx's DisplayStatus comment).
    tableStatusClosed: 'סגור',
    // Bar's own status pill in TableStatusBoard (2026-11-03, user request) —
    // just "פעיל"/"סגור" on its own, like every other table card's
    // single-word status, not the fuller "הבר פעיל כעת" sentence
    // BarOrdersScreen's own status card still uses elsewhere.
    tableStatusBarActive: 'פעיל',
    tableStatusBoardClosedBanner: 'המסעדה סגורה כעת לפי שעות הפעילות — שולחנות פנויים מוצגים כ"סגור" ולא ניתן לפתוח בהם חשבון חדש.',
    tableMarkCleanAction: 'נוקה — סימון כפנוי',

    // TableManagerForm
    tableSetupTitle: 'הגדרת הושבות',
    tableStepSubtitle: 'הגדירו את מפת השולחנות של המסעדה — קיבולת, אזור עישון ומתחם סגור/פתוח לכל שולחן. אופציונלי, ניתן להוסיף גם מאוחר יותר.',
    addTable: '+ הוספת שולחן',
    editTable: 'עריכת שולחן',
    deleteTable: 'מחיקת שולחן',
    saveTable: 'שמירת שולחן',
    showQr: 'קוד QR',
    qrModalTitle: 'קודי QR להדפסה',
    qrModalSubtitle: 'הדפיסו ולמנו על השולחן הפיזי — כל קוד ייחודי לשולחן שלו',
    qrModalPrint: 'הדפסה',
    qrCardScanInstruction: 'סרקו כדי להצטרף לשולחן',
    qrCardDownloadAppNote: 'אין לכם את האפליקציה? הורידו אותה לפני הסריקה:',
    tableSkip: 'דלג/י בינתיים',
    tableNumberLabel: 'שולחן',
    tableCapacityLabel: 'קיבולת',
    tableSmokingYes: 'מעשנים',
    tableSmokingNo: 'לא מעשנים',
    tableIndoor: 'מתחם סגור',
    tableOutdoor: 'מתחם פתוח',
    tableNumberPlaceholder: 'מספר שולחן',
    tableCapacityPlaceholder: 'קיבולת',
    tableSmokingCheckbox: 'אזור מעשנים',
    tableOutdoorCheckbox: 'מתחם פתוח (מרפסת / חצר)',
    tableTypeCouple: 'זוגי',
    tableTypeFamily: 'משפחתי',
    tableTypeFamilyExtended: 'משפחתי מורחב',
    tableTypeHigh: 'גבוה (בר)',
    tableTypeBar: 'בר משותף',
    // Manually/custom-added tables (table_type null — see TableManagerForm's
    // own groupPresetTables comment) have no preset — TableStatusBoard shows
    // this label for them instead of leaving the type line blank.
    tableTypeRegular: 'מותאם אישית',
    tableBarSeatCountLabel: 'מקומות ישיבה בבר (למידע בלבד)',
    tableBarAlreadyExists: 'כבר קיים בר משותף אחד במסעדה',
    // 2026-11-02 — a bar in the archive still blocks creating a new one
    // (there's exactly one conceptual bar; restore it instead), so the
    // disabled tooltip points there specifically rather than reusing the
    // active-bar wording above.
    tableBarArchivedExists: 'יש בר בארכיון — ניתן לשחזר אותו למטה',
    archiveTable: 'העברה לארכיון',
    // The bar's own "remove" action is framed as archiving upfront, not a
    // red delete-then-surprise (2026-11-02, user request) — it carries
    // order history from day one in practice, so this is the realistic
    // outcome, not just the fallback one.
    archiveBarConfirm: 'להעביר את הבר לארכיון? ההיסטוריה שלו תישמר במלואה ותוכלו לשחזר אותו בכל עת.',
    archiveBarConfirmButton: 'העברה לארכיון',
    tableQuickAddHint: 'בחר/י סוג שולחן כדי להוסיף כמה כאלה בבת אחת',
    tableQuantityLabel: 'כמות',
    tableQuickAddSubmit: 'הוספה',
    tableGroupSeats: 'מקומות',
    tableGroupCountLabel: 'שולחנות',
    tableTypeLabel: 'סוג',
    tableGroupNumbersLabel: 'מספרי שולחן',
    tableGroupEditSave: 'שמירה',
    tableGroupDeleteConfirm: 'למחוק את כל השולחנות מהקבוצה?',
    tableGroupDeleteCancel: 'ביטול',
    tableGroupDeleteConfirmButton: 'מחיקת הקבוצה',
    // Archive-not-delete fallback (2026-11-02 — see
    // 20261102091500_table_archive.sql): a table that already has any
    // session history can never actually be deleted (foreign-key
    // violation, by design — protects real order/payment history), so the
    // delete action falls back to archiving it instead, silently and
    // automatically. This note explains that outcome to whoever clicked
    // "מחיקת הקבוצה" and the table just disappeared rather than erroring.
    tableArchivedInsteadOfDeletedNote: 'לשולחן זה כבר יש היסטוריית הזמנות, ולכן לא ניתן למחוק אותו לצמיתות — הוא הועבר לארכיון במקום. ניתן לשחזר אותו בכל עת למטה.',
    tableArchiveSectionTitle: 'שולחנות בארכיון',
    tableArchiveSectionHint: 'שולחנות אלו אינם מופיעים עוד במפת השולחנות, אך כל ההיסטוריה שלהם נשמרה במלואה.',
    tableArchiveRestoreAction: 'שחזור',
    tableCustomSectionTitle: 'שולחנות מותאמים אישית',
    addCustomTable: '+ הוספת שולחן מותאם אישית',
    tableGroupIncrement: 'הוספת שולחן נוסף לקבוצה',
    tableGroupDecrement: 'הסרת שולחן אחד מהקבוצה',
    tableGroupQuantityLabel: 'עדכון כמות',
    tableBarCapacityHint: 'ישיבת בר מוגבלת למקום אחד לכל שולחן (כל שולחן מייצג מושב בודד)',

    // ReviewSubmitForm
    reviewTitle: 'סקירה סופית והסכם הצטרפות',
    reviewSubtitle: 'בדקו שכל הפרטים נכונים, ואשרו את הסכם ההצטרפות כדי להגיש את הבקשה לבדיקה.',
    reviewDetailsHeading: 'פרטי המסעדה',
    reviewNoHours: 'לא הוגדרו שעות פעילות',
    reviewKosherHeading: 'כשרות',
    kosherNotCertifiedLabel: 'לא מאושרת כשרות',
    reviewMenuHeading: 'תפריט',
    reviewMenuSummaryPrefix: 'קטגוריות:',
    reviewMenuSummaryDishes: 'מנות:',
    reviewMenuIncomplete: 'התפריט לא הושלם — נדרשת קטגוריה אחת לפחות ומנה אחת לפחות לפני הגשה.',
    reviewGoToMenu: 'מעבר להגדרת תפריט',
    reviewTablesHeading: 'הושבה',
    reviewTablesCountSuffix: 'שולחנות',
    reviewTableTypesSuffix: 'סוגים',
    reviewNoTables: 'לא הוגדרו שולחנות (אופציונלי)',
    reviewAgreementHeading: 'הסכם הצטרפות',
    reviewAgreementPlaceholderNote:
      'טקסט ההסכם הסופי נמצא כעת בבדיקה משפטית ויעודכן בהמשך — זהו נוסח זמני (placeholder) לצורך בדיקת הזרימה בלבד.',
    reviewAgreementCheckboxLabel: 'קראתי ואני מאשר/ת את תנאי הסכם ההצטרפות (טיוטה)',
    reviewSubmit: 'הגשה לבדיקה',
    reviewSubmitting: 'שולח...',

    // SetNewPassword
    setNewPasswordTitle: 'בחירת סיסמה חדשה',
    setNewPasswordSubtitle: 'בחר/י סיסמה חדשה לחשבון שלך.',
    newPassword: 'סיסמה חדשה',
    confirmPassword: 'אימות סיסמה',
    passwordsDontMatch: 'הסיסמאות אינן תואמות',
    updatePassword: 'עדכון סיסמה',

    // Dashboard
    signedInAs: 'מחובר כ-',
    statusDraft: 'טיוטה',
    statusPendingReview: 'ממתין לאישור',
    statusApproved: 'מאושר',
    statusRejected: 'נדחה',
    dashboardComingSoon: 'ניהול תפריטים, שולחנות והזמנות עדיין בבנייה — יתווספו כאן בהמשך.',
    editRestaurantDetails: 'עריכת פרטי מסעדה',
    saveAndReturnToDashboard: 'שמירה',
    backToDashboard: 'חזרה',

    // DashboardShell (post-approval nav)
    dashboardTabOverview: 'בקרת מסעדה',
    notificationsTitle: 'ההתראות שלכם',
    notificationsEmpty: 'אין התראות חדשות.',
    envelopeMessagesTitle: 'ההודעות שלכם',
    envelopeComingSoon: 'הודעות ופניות מסועדים (בקרוב)',
    accountMenuTitle: 'תפריט חשבון',
    dashboardTabAccounts: 'חשבונות',
    dashboardTabMenu: 'תפריט',
    dashboardTabInventory: 'מלאי',
    dashboardTabOrders: 'הזמנות ומטבח',
    dashboardTabBar: 'בר',
    dashboardTabService: 'אי-התאמות ושירות',
    dashboardTabReviews: 'חוות דעת',
    dashboardTabTables: 'שולחנות',
    dashboardTabTeam: 'צוות',
    lowStockAlertsHeading: 'המלאי דורש תשומת לב',

    // Accounts screen — real content (2026-10-21), per
    // 12.Feedbook_Accounts_Module_Spec v3. Payment/hold itself is still not
    // built (Stage 6) — accountsComingSoonTitle/Message kept for reference
    // but no longer rendered by AccountsScreen.tsx.
    accountsTitle: 'חשבונות',
    accountsSubtitle: 'כאן תמצאו תמונה חיה ומלאה של כל חשבון במסעדה - שולחנות רגילים בעמדת הבר יחד, מתעדכנת בזמן אמת. כל שורה מרכזת עבורכם את ההזמנות, ביטולי המנות, הסכום לתשלום, הטיפ ואמצעי התשלום של אותו שולחן, ובלחיצה אחת נפתח גם פירוט מדויק לפי כל סועד וסועד.',
    // Location sub-tabs (2026-11-01, per explicit request) — same pattern
    // as ServiceScreen's own "קריאות שירות"/"אי-התאמות" split: the bar's
    // whole accounts flow gets its own tab instead of being mixed into the
    // same list as regular tables.
    accountsLocationTablesTab: 'שולחנות',
    accountsLocationBarTab: 'בר',
    accountsComingSoonTitle: 'מודול חשבונות בבנייה',
    accountsComingSoonMessage: 'תשלום, תפיסת מסגרת (הולד) והיסטוריית חשבונות (billing-history) עדיין לא נבנו — שלב 6 בתוכנית היישום.',
    accountsNoSessionsYet: 'אין עדיין ביקורים לתצוגה.',
    accountsPeriodWeek: 'השבוע',
    accountsPeriodMonth: 'החודש',
    accountsPeriodLastMonth: 'חודש קודם',
    accountsPeriodFromLabel: 'מתאריך',
    accountsPeriodToLabel: 'עד תאריך',
    accountsFilterSearchLabel: 'חיפוש לפי:',
    accountsFilterGenericLabel: 'סינון לפי:',
    accountsFilterSearchPlaceholderOpen: 'מזהה חשבון או חשבון אישי',
    accountsFilterTableLabel: 'שולחן',
    accountsFilterTableAll: 'כל השולחנות',
    accountsSectionOpenNow: 'פתוחים כעת',
    // Repurposed 2026-11-05 (was briefly the bar's own tab label, reverted
    // same day) as the primary block's own header inside the "פתוחים כעת"
    // tab — see accountsBarPendingSectionLabel for the second block right
    // below it.
    accountsSectionActiveToday: 'החשבון הכללי הפעיל היום',
    accountsBarPendingSectionLabel: 'חשבונות שטרם נסגרו ושולמו — לבדיקת המסעדה',
    accountsSectionHistory: 'היסטוריה',
    accountsNoHistoryInPeriod: 'אין חשבונות סגורים בתקופה שנבחרה.',
    accountsNoOpenAccounts: 'אין כרגע חשבונות פתוחים.',
    accountsFilterPaymentMethodLabel: 'אמצעי תשלום',
    accountsFilterPaymentMethodAll: 'הכל',
    accountsBarLabel: 'בר',
    accountsAccountNumberLabel: 'חשבון כללי',
    accountsSessionOpen: 'פעיל',
    accountsSessionClosed: 'שולם',
    accountsSessionPending: 'טרם שולם',
    accountsSessionNotYetPaid: 'טרם שולם',
    // Cash verification procedure sync (2026-12-19, explicit user request) —
    // a cash payment is genuinely collected (payment_participant_shares.
    // status is 'paid') the moment confirm-cash-payment runs, but the
    // physical cash itself isn't verified against the real amount due until
    // a staff member separately completes the cash-verification modal (see
    // CashVerificationModal.tsx) — participant.cashVerified reflects exactly
    // that second step, independent of paymentStatus itself. Renders instead
    // of accountsSessionClosed ("שולם") whenever paymentStatus is 'paid' but
    // this gap still exists, so staff never reads a cash payment as fully
    // reconciled before it actually is.
    accountsSessionPaidCashUnverified: 'שולם, לא מאומת',
    accountsCancelledCountLabel: 'בוטלו',
    accountsParticipantOrdersTab: 'הזמנות',
    accountsEventJournalTab: 'יומן אירועים',
    accountsSubAccountLabel: 'חשבון אישי',
    accountsBarTicketLabel: 'כרטיס איסוף',
    // Real feature (2026-12-20, explicit user report/request) — live example:
    // Uri showed ₪469 and Shimon ₪0 in the same session, which looked to the
    // user like a calculation bug. It wasn't (session_participants.
    // billed_to_participant_id groups them, 'full' split mode folds Shimon's
    // bill into Uri's) — this badge/tooltip is the visual cue that was
    // missing, so staff never mistake a real shared-billing ₪0 for a glitch.
    accountsGroupedAccountBadge: '{count} סועדים',
    // Three variants (2026-12-20, explicit follow-up request) — the tooltip
    // must name WHY this participant's own amount is what it is, not just
    // that a group exists. {others} is a comma-joined list of names (see
    // AccountParticipant.groupOtherMembersLabel's own comment).
    accountsGroupedAccountPaidForYouTooltip: 'החשבון שולם על ידי {others}',
    accountsGroupedAccountYouPaidTooltip: 'סכום זה כולל גם את החשבון של {others} — קובצו יחד לחיוב משותף אחד.',
    accountsGroupedAccountEvenSplitTooltip: 'סכום זה מחולק שווה בשווה בחשבון משותף עם {others}.',
    accountsCancelItemTitle: 'ביטול מנה',
    accountsCancelReasonPlaceholder: 'סיבת הביטול...',
    accountsCancelItemConfirm: 'ביטול המנה',
    accountsPendingApprovalBadge: 'ממתין לאישור',
    accountsApproveAction: 'אישור',
    accountsRejectAction: 'דחייה',
    // Real feature (2026-12-02, explicit user request/concern): a diner can
    // declare a tip will be handed to staff in cash instead of through the
    // card charge (bill-summary.tsx's own tip-delivery choice) — self-
    // declared, never verified. Flagged here so it never reads as guaranteed
    // cash: a real end-of-shift mismatch between what was declared and what
    // staff actually collected could otherwise look like unreported cash or
    // theft, when the diner may simply never have left it.
    // Badge text omits "מזומן" (2026-12-19, explicit user correction) — the
    // payment-method column right next to it already says "מזומן"/"אשראי",
    // so repeating it here was redundant.
    accountsCashTipUnconfirmedBadge: 'לא מאומת',
    accountsCashTipUnconfirmedTooltip: 'הסועד הצהיר שיימסר טיפ זה במזומן בשולחן — לא אומת שהמזומן אכן ניתן.',
    accountsCashTotalUnconfirmedTooltip: 'סכום זה שולם במזומן — אין אפשרות טכנית לאמת שהמזומן אכן ניתן בפועל, מעבר לאישור איש הצוות.',
    // Cash verification procedure sync (2026-12-19) — participant.cashVerified
    // flips these badges from the "unconfirmed" ones above the moment a
    // staff member completes CashVerificationModal for this payment (coins/
    // notes breakdown matched the real amount due, under a one-time-code-
    // verified identity). Same badge label for both the total and the tip
    // column, same convention as the unconfirmed badge above.
    accountsCashVerifiedBadge: 'מאומת',
    accountsCashTotalVerifiedTooltip: 'סכום זה שולם במזומן ואומת מול הסכום לתשלום בפועל, בהליך אימות מזומן על ידי עובד מאומת.',
    accountsCashTipVerifiedTooltip: 'טיפ זה ניתן במזומן ואומת מול הסכום שהוצהר, בהליך אימות מזומן על ידי עובד מאומת.',
    // Participant-level TIP badge only (2026-12-20, explicit user request) —
    // DOES repeat "מזומן", unlike accountsCashVerifiedBadge/
    // accountsCashTipUnconfirmedBadge above. That 2026-12-19 decision to omit
    // it assumed the adjacent "אמצעי תשלום" column always already said
    // "מזומן" whenever this badge could appear — true until the cash-tip-
    // sweep feature (2026-12-20) made a cash-declared TIP possible on an
    // otherwise CREDIT-CARD-paid bill: that column now reads "כרטיס אשראי"
    // right beside this badge, so without its own "מזומן," prefix a viewer
    // can't tell the badge is about the tip's cash handoff, not the (already
    // non-cash) bill payment itself. Used only for the tip column's own
    // badge (AccountsScreen.tsx, participant.tipPaymentMethod === 'cash'
    // block) — the cash-TOTAL badge just above it, and both parent-level
    // aggregate badges, keep the un-prefixed wording above: those only ever
    // show when the thing they're attached to is itself already cash.
    accountsCashTipVerifiedBadge: 'מזומן, מאומת',
    accountsCashTipUnverifiedBadge: 'מזומן, לא מאומת',
    // Replaced the old single-sentence note with a simpler labeled
    // breakdown (2026-12-19, explicit user request) — same underlying
    // totalDeclaredCashTip/totalTip split as before, just presented as
    // "מזומן: X" / "אשראי: Y" plus a status pill (no "סטטוס:" label — removed
    // same day, explicit user request).
    accountsTipCashBreakdownLabel: 'מזומן',
    accountsTipCreditBreakdownLabel: 'אשראי',
    accountsNoEventsYet: 'עדיין לא נרשמו אירועי תשלום לביקור זה.',
    accountsEventCharge: 'חיוב',
    accountsEventRefund: 'זיכוי',
    accountsEventTipAdded: 'טיפ',
    accountsEventTipAdjusted: 'עדכון טיפ',
    accountsEventCancellationRefund: 'זיכוי בגין ביטול',
    accountsParticipantCountLabel: 'סועדים',
    accountsNoParticipantsYet: 'אין עדיין תתי חשבונות בחשבון זה.',
    accountsDurationLabel: 'משך ביקור',
    accountsDurationHoursMinutes: '{hours} שע׳ {minutes} דק׳',
    accountsDurationMinutesOnly: '{minutes} דק׳',
    accountsColumnDish: 'מנה',
    accountsColumnQuantity: 'כמות',
    accountsColumnStatus: 'סטטוס',
    accountsColumnCancellationReason: 'סיבת ביטול',
    accountsColumnAction: 'פעולה',
    accountsColumnDate: 'תאריך',
    accountsColumnEventType: 'סוג אירוע',
    accountsColumnAmount: 'סכום',
    accountsColumnReason: 'סיבה',
    accountsColumnTable: 'שולחן',
    accountsColumnAccountDate: 'תאריך',
    accountsColumnAccountId: 'מזהה חשבון',
    accountsColumnItems: 'פריטים',
    accountsColumnUnitPrice: 'מחיר ליחידה',
    accountsColumnLineTotal: 'סה"כ לפריט',
    accountsColumnSessionStatus: 'סטטוס חשבון',
    accountsColumnPaymentMethod: 'אמצעי תשלום',
    accountsColumnSummary: 'סכום כולל',
    accountsColumnPersonalAccountId: 'מזהה חשבון אישי',
    accountsColumnPaymentShare: 'סה"כ לתשלום',
    accountsColumnTip: 'טיפ',
    accountsColumnCredit: 'סה"כ אשראי',
    accountsColumnCash: 'סה"כ מזומן',
    // "Split this item with table-mates" Web Admin sync (2026-12-10) —
    // diners are identified by account/ticket number here, never by
    // personal name (this surface has no name field anywhere — confirmed
    // directly). ParticipantItemTable's own per-item row.
    // First column of the level-2 (per-diner) table (2026-12-10, explicit
    // user request) — the one place this surface reads a diner's real name
    // at all; see AccountParticipant.displayName's own comment.
    accountsColumnDinerName: 'שם הסועד',
    accountsSharedWithLabel: 'משותף עם: חשבון {numbers}',
    accountsOrderedByLabel: 'הוזמן ע"י חשבון {number}',
    accountsYourShareLabel: 'חלקך',
    accountsPaymentMethodCreditCard: 'כרטיס אשראי',
    accountsPaymentMethodCash: 'מזומן',
    accountsSummaryTimeLabel: 'שעת פתיחה',
    accountsExpandDetailsLabel: 'הצג פירוט תתי-חשבונות',
    accountsItemStatusInProgress: 'בהכנה',
    accountsItemStatusReady: 'מוכן',
    accountsItemStatusServed: 'הוגש',
    accountsItemStatusCancelled: 'בוטל',

    // Reviews screen (שלב 7 הכנה, 2026-10-13) — placeholder בלבד, תלוי בהשלמת
    // שלב 6 (הטריגר לחוות דעת הוא תשלום שהושלם, לא רק סגירת חשבון).
    reviewsTitle: 'חוות דעת',
    reviewsSubtitle: 'חוות דעת סועדים לאחר תשלום, כולל אימות ודירוג פר-מנה — Backend Schema §7.',
    reviewsComingSoonTitle: 'מודול חוות דעת בבנייה',
    reviewsComingSoonMessage: 'שלב זה תלוי בהשלמת מודול התשלום (שלב 6) — עדיין לא נבנה.',

    // Service screen (אי-התאמות ושירות, 2026-10-11)
    serviceTitle: 'אי-התאמות ושירות',
    serviceSubtitle: 'מענה לקריאות שירות של סועדים בזמן אמת, לצד תיעוד וטיפול באי-התאמות בהזמנה — מנה שהוחזרה, ביטול עסקה וכדומה.',
    serviceCallsSubTab: 'קריאות שירות',
    nonConformancesSubTab: 'אי-התאמות',
    // New sub-tab (2026-12-23, explicit user request): every cash_payment/
    // cash_tip_sweep call — open or resolved — now lives here exclusively,
    // never under serviceCallsSubTab, and its own history below is never
    // restricted to today (unlike serviceHistoryHeading's own "today only"
    // scope) — the user explicitly wants every cash declaration kept for
    // documentation, not just today's.
    cashDeclarationsSubTab: 'הצהרת מזומנים',
    // Warm subtitle text (2026-12-25, explicit user request) — replaces
    // serviceSubtitle in the shared header slot only while this sub-tab is
    // active; no separate heading/card (an earlier version had both, the
    // user asked to drop that in favor of reusing the existing subtitle line).
    cashDeclarationsIntroBody:
      'אתם יכולים לעקוב בקלות אחרי כל גבייה של כסף מזומן במסעדה — בין אם סועד משלם את מלוא החשבון במזומן ובין אם נותר רק טיפ מצטבר לאיסוף. לכל רשומה פתוחה אפשר לאמת בלחיצה את זהות העובד שגובה את הכסף ואת הסכום בפועל, ולשמור כך על בקרה נוחה ומסודרת. טיפ קטן: ברגע שעובד אימת את זהותו לחשבון מסוים, אין צורך לאמת שוב באותו חשבון בחצי השעה הקרובה — כדי לחסוך לכם זמן יקר. כל רשומה שכבר טופלה ממשיכה להישמר למטה, בטבלת ההיסטוריה, עם כל הפרטים לתיעוד מסודר.',
    cashDeclarationsOpenHeading: 'הצהרות מזומן פתוחות',
    cashDeclarationsOpenEmpty: 'אין הצהרות מזומן פתוחות.',
    cashDeclarationsHistoryHeading: 'היסטוריית הצהרות מזומן',
    cashDeclarationsHistoryEmpty: 'אין היסטוריית הצהרות מזומן.',
    serviceCallStatusOpen: 'פתוחה',
    serviceCallStatusResolved: 'טופלה',
    serviceCallResolveAction: 'סימון כטופל',
    serviceCallResolveForbidden: 'רק איש צוות בתפקיד מלצר רשאי לסמן קריאה כטופלה.',
    // Cancel/edit for an open cash declaration only (2026-12-23, explicit
    // user request — manager-only, see cancel-waiter-call/edit-waiter-
    // call-reason Edge Functions' own comments).
    serviceCallStatusCancelled: 'בוטלה',
    serviceCallCancelAction: 'ביטול',
    serviceCallCancelForbidden: 'רק איש צוות בתפקיד מלצר או מנהל פעיל רשאי לבטל הצהרת מזומן.',
    serviceCallCancelConfirmTitle: 'לבטל את ההצהרה?',
    serviceCallCancelConfirmDescription: 'הקריאה תסומן כמבוטלת ותישמר בהיסטוריה, ולא תידרש לגביה פעולה נוספת.',
    serviceCallCancelConfirmAction: 'בטל הצהרה',
    // Cash-payment call type (2026-11-08, real feature — see
    // useWaiterCalls.ts's own comment on KitchenWaiterCall.callType).
    serviceCallTypeCashPayment: 'תשלום במזומן',
    // Table-wide cash-tip sweep (2026-12-20, real feature — see
    // useWaiterCalls.ts's own comment on KitchenWaiterCall.callType).
    // Renamed from 'איסוף מזומן מצטבר' (2026-12-23, explicit user request)
    // — same feature/flow, clearer label once grouped under GroupedCashSection.
    serviceCallTypeCashTipSweep: 'טיפ מזומן מצטבר',
    serviceConfirmCashPaymentAction: 'אשר קבלת תשלום',
    serviceConfirmCashPaymentFailed: 'רק איש צוות בתפקיד מלצר רשאי לאשר תשלום במזומן.',
    serviceOpenCallsHeading: 'קריאות פתוחות',
    // Cash verification procedure, phase 1 (2026-12-19, real feature) — see
    // 20261219100000_cash_payment_declarations.sql's own comment. Opens
    // instead of confirming immediately: first identifies, via a one-time
    // email code, which specific staff member is physically counting this
    // cash, then collects a coins/notes breakdown for both the bill and the
    // tip, validated against the real server-computed amounts.
    cashVerificationModalTitle: 'אימות זהות ואישור תשלום במזומן',
    cashVerificationEmailLabel: 'אימייל העובד',
    cashVerificationEmailPlaceholder: 'you@example.com',
    cashVerificationEmailInvalid: 'יש להזין כתובת אימייל תקינה',
    cashVerificationSendCodeAction: 'שלח קוד',
    cashVerificationSendingCode: 'שולח...',
    cashVerificationCodeSentNote: 'קוד אימות בן 6 ספרות נשלח לכתובת האימייל',
    cashVerificationCodeLabel: 'קוד אימות',
    cashVerificationVerifyAction: 'אמת קוד',
    cashVerificationVerifying: 'מאמת...',
    cashVerificationResendAction: 'שלח קוד מחדש',
    // Per-account identity-verification reuse (2026-12-24, explicit user
    // request — "שכל אימות של עובד... תתבצע פעם אחת פר מספר חשבון כללי").
    // Shown only when check-cash-account-verification skipped the email/code
    // steps because the SAME staff member already verified another record
    // on this account within the last 30 minutes.
    cashVerificationCheckingNote: 'בודק אימות קיים...',
    cashVerificationReusedNote: 'זוהה אימות זהות קיים לחשבון זה — לא נדרש קוד נוסף',
    cashVerificationVerifiedStaffLabel: 'עובד מאמת',
    // Diner-identity transparency (2026-12-28, explicit user request — "איך
    // צוות המסעדה יכול לוודא שהתשלום כולל גם את החלק של אורי? זה לא מספיק
    // ברור"): lists who this specific call settles, so a waiter can verify
    // the right people are covered before confirming — not just a bare
    // count. {count} is replaced with the real number of diners covered.
    cashVerificationDinersLabel: 'סועדים המכוסים בתשלום זה ({count}):',
    cashVerificationBillAmountLabel: 'סכום חשבון',
    cashVerificationTipAmountLabel: 'סכום טיפ',
    // Table-wide cash-tip sweep (2026-12-20) — the single consolidated
    // amount CashVerificationModal.tsx shows instead of the bill+tip pair
    // above, only for a 'cash_tip_sweep' call.
    cashVerificationSweepAmountLabel: 'סכום מזומן לאיסוף',
    cashVerificationCoinsLabel: 'מטבעות',
    cashVerificationBillsLabel: 'שטרות',
    cashVerificationMismatchError: 'סכום המטבעות והשטרות חייב להיות שווה לסכום הכולל',
    // Tip (or sweep) mismatch only — unlike cashVerificationMismatchError
    // above (the bill case, still a hard block), this one does NOT block
    // confirmation (2026-12-27): the payment proceeds with the amount
    // actually entered, and the gap is recorded for a manager to review in
    // "בקרת מסעדה".
    cashVerificationTipMismatchNotice: 'הסכום שונה מהצפוי — התשלום יושלם לפי הסכום שהוזן, והפער יועבר לבדיקת מנהל',
    cashVerificationConfirmAction: 'אשר תשלום',
    cashVerificationConfirming: 'מאשר...',
    cashVerificationCancelAction: 'ביטול',
    cashVerificationStaffNotFoundError: 'לא נמצא עובד פעיל עם אימייל זה במסעדה',
    cashVerificationInvalidCodeError: 'קוד האימות שגוי או שפג תוקפו',
    cashVerificationSendCodeFailedError: 'שליחת קוד האימות נכשלה, נסו שוב',
    cashVerificationNotPendingCallError: 'קריאה זו אינה בקשת תשלום במזומן פתוחה',
    cashVerificationDeclarationExpiredError: 'תוקף האימות פג, יש לאמת שוב ולמלא את הפירוט מחדש',
    cashVerificationGenericError: 'אירעה שגיאה, נסו שוב',

    // Cash-discrepancy reports section, embedded inside the "בקרת מסעדה"
    // (overview) module (2026-12-27, explicit user request, manager/owner-
    // only — not its own dashboard tab). Report subject/details text itself
    // is generated server-side (Edge Function, not this file) and stored as
    // plain Hebrew — same "staff/system free text isn't bilingual"
    // convention as waiter_calls.reason elsewhere in this app; only the
    // section's own chrome is translated here.
    cashDiscrepancySectionTitle: 'דיווחי אי-התאמה במזומן',
    controlScreenNoAccess: 'אין לך הרשאה לצפות במסך זה',
    controlScreenSubtabOpen: 'פתוחים',
    controlScreenSubtabClosed: 'סגורים',
    controlScreenEmptyOpen: 'אין דיווחי אי-התאמה פתוחים',
    controlScreenEmptyClosed: 'אין דיווחים סגורים',
    controlScreenColGeneralAccount: "מס' חשבון כללי",
    controlScreenColPersonalAccount: 'חשבון אישי',
    controlScreenColDinerName: 'שם הסועד',
    controlScreenColSubject: 'נושא',
    controlScreenColDetails: 'פירוט',
    controlScreenColDeclared: 'חיוב',
    controlScreenColActual: 'מזומן בפועל',
    controlScreenColStaff: 'עובד מצהיר',
    controlScreenColStatus: 'סטטוס',
    controlScreenColAction: 'פעולה',
    controlScreenStatusOpen: 'פתוח',
    controlScreenStatusClosed: 'סגור',
    controlScreenMultiDinerPlaceholder: '(ריכוז כולל מהשולחן)',
    controlScreenCloseAction: 'סגירה',
    controlScreenCloseDialogTitle: 'סגירת דיווח אי-התאמה',
    controlScreenCloseDialogLabel: 'ממצאי בדיקה',
    controlScreenCloseDialogPlaceholder: 'תארו מה נמצא ואיך טופל...',
    controlScreenCloseDialogRequired: 'יש לתעד ממצאי בדיקה לפני סגירה',
    controlScreenCloseDialogCancel: 'ביטול',
    controlScreenCloseDialogSubmit: 'סגירת הדיווח',
    controlScreenCloseDialogSubmitting: 'סוגר...',
    controlScreenCloseDialogError: 'סגירת הדיווח נכשלה, נסו שוב',

    // Table columns (2026-12-15, real feature — splits the tip from the
    // general bill, including for cash, since cash tips go into a separate
    // tip box — see get-waiter-call-amounts/index.ts's own comment).
    serviceColumnTable: 'שולחן',
    // Split out of serviceColumnDetails (2026-12-23, explicit user
    // request) — the type badge (cash payment/cash tip sweep) now gets its
    // own column, leaving serviceColumnDetails for the free-text reason
    // only.
    serviceColumnTopic: 'נושא',
    // GroupedCashSection's own nested-table first column (2026-12-23,
    // explicit user request) — replaces serviceColumnTable/serviceColumnTopic
    // once a record sits inside a per-table accordion group (both already
    // shown by the group's own header), showing instead which billing
    // account (table_sessions row) that specific record belongs to.
    serviceColumnAccountNumber: 'מס\' חשבון',
    // Cash-declarations account-hierarchy parent row (2026-12-23, explicit
    // user request — "בטבלת האב תוסיף לצד החשבון הכללי גם תאריך").
    serviceColumnAccountDate: 'תאריך',
    // Parent-row "X/Y diners paid" column (2026-12-24, explicit user
    // request — "כמות הסועדים ששילמו מתוך הכלל", summed across both
    // topics). Order confirmed with the user: paid/total.
    serviceColumnDinersPaid: 'סועדים ששילמו',
    serviceColumnDetails: 'פירוט',
    serviceColumnElapsed: 'זמן',
    serviceColumnGeneralAmount: 'חשבון כללי',
    serviceColumnTipAmount: 'טיפ',
    serviceColumnTotalAmount: 'סה"כ',
    serviceColumnStatus: 'סטטוס',
    serviceColumnAction: 'פעולה',
    serviceCashAccountExpandLabel: 'הצג פירוט הצהרות לפי נושא',
    // Dedicated resolver-name column in the child table (2026-12-24,
    // explicit user request — moved out from under the status pill into its
    // own column, "פעולה" itself left untouched). Header only; the cell
    // itself just shows the name (or nothing for an open/unresolved row).
    serviceColumnVerifiedBy: 'אומת ע"י',
    // Account-level verification status column, parent row (2026-12-24,
    // explicit user request — same at-least-one-unverified-flips-the-whole-
    // thing-unverified rule as useAccounts.ts's own anyCashUnverified/
    // anyCashTipUnverified, extended to three values since an account can
    // have either or both of the two cash topics: "partial" only when BOTH
    // topics are present and they disagree).
    serviceColumnVerificationStatus: 'סטטוס',
    serviceAccountStatusVerified: 'מאומת',
    serviceAccountStatusPartial: 'מאומת חלקית',
    serviceAccountStatusUnverified: 'לא מאומת',
    // 2026-12-27, real bug, live report — a cancelled-only account used to
    // fall through to serviceAccountStatusUnverified above, reading as a
    // pending problem when it was actually voided; see
    // accountVerificationStatus's own comment in ServiceScreen.tsx.
    serviceAccountStatusCancelled: 'בוטל',
    // Disabled-button note for an open cash_tip_sweep record (2026-12-24,
    // explicit user request) — a sweep is only ever created once its whole
    // session has already closed, so this is a defensive guard (always true
    // today) rather than a state staff will actually see often; kept so the
    // rule holds even if that creation-time precondition ever changes.
    serviceCashTipSweepAwaitingSessionClose: 'ממתינים לסגירת כל החשבונות בשולחן לפני איסוף הטיפ המצטבר',
    serviceAmountNotApplicable: '—',
    serviceHistoryHeading: 'היסטוריה',
    serviceHistoryEmpty: 'אין קריאות שטופלו היום.',
    serviceHistoryTableFilterLabel: 'סינון לפי מספר שולחן',
    serviceHistoryTableFilterPlaceholder: 'מספר שולחן',
    serviceHistoryPageSizeLabel: 'רשומות בעמוד',
    serviceHistoryPrevPage: 'הקודם',
    serviceHistoryNextPage: 'הבא',
    serviceHistoryPageLabel: 'עמוד {page} מתוך {total}',
    serviceElapsedHours: 'לפני {hours} שעות',
    nonConformancesComingSoonTitle: 'ניהול אי-התאמות בקרוב',
    nonConformancesComingSoonMessage: 'מעקב וסגירה של אי-התאמות (מנה שהוחזרה, ביטול עסקה ועוד) עדיין לא נבנה.',

    // Kitchen queue (Stage 5, 2026-09-14) — API Specification §7.3, App Flow §3.2
    kitchenTitle: 'הזמנות ומטבח',
    kitchenSubtitle: 'הזמנות פעילות שמגיעות מהאפליקציה, בזמן אמת.',
    kitchenEmpty: 'אין כרגע הזמנות פעילות.',
    // Bar's own dedicated screen (BarOrdersScreen.tsx, 2026-11-01, per
    // explicit request) — the bar is physically separate and runs
    // independently, so it gets its own focused view; the kitchen screen
    // above still shows every order (bar included), so staff there never
    // lose visibility. Every column/empty-state label is shared with the
    // kitchen's own strings above (kitchenColumn*/kitchenActiveTab/etc.) —
    // only the module header is distinct.
    barOrdersTitle: 'הזמנות בר',
    barOrdersSubtitle: 'כל ההזמנות שהתקבלו בבר - משקאות ומנות שהוזמנו ישירות מעמדת הבר - במקום אחד, נפרד מתור המטבח הראשי.',
    // Bar active/inactive status (2026-11-02, hybrid schedule+override —
    // see bar_is_active/bar_close_if_inactive in
    // 20261102090000_bar_active_status.sql). The indicator+toggle live here
    // for quick daily staff access; the actual weekly schedule is edited in
    // RestaurantDetailsForm.tsx's own section further below.
    barStatusActiveLabel: 'הבר פעיל כעת',
    barStatusInactiveLabel: 'הבר סגור כעת',
    // Dynamic "follow schedule" label (2026-11-02, user request) — names
    // whichever schedule actually governs the bar right now (see
    // followScheduleLabelKey in useBarStatus.ts), instead of a generic
    // "לפי לוח זמנים" that didn't say which one.
    barOverrideFollowBarHoursLabel: 'לפי שעות פעילות הבר',
    barOverrideFollowGeneralHoursLabel: 'לפי שעות הפעילות הכלליות',
    barOverrideAlwaysActiveLabel: 'פעיל תמיד (לא הוגדרו שעות)',
    barOverrideOpenNowLabel: 'פתח עכשיו',
    barOverrideCloseNowLabel: 'סגור עכשיו',
    barOverrideHint: 'מתג ידני גובר על השעות עד שתחזרו לאפשרות הראשונה.',
    kitchenTableLabel: 'שולחן',
    // Table/Ticket column's own bar-row value (2026-11-01, real bug fix —
    // user report: that column showed "הזמנה #0011", the same wording as
    // the order-identification badge in the pending-cancellations banner,
    // which reads as just another order number rather than *where* the
    // order's from — the ticket number itself moved to the personal-
    // account column instead, matching useAccounts.ts's own convention).
    kitchenBarLocationLabel: 'בר',
    kitchenAccountLabel: 'חשבון',
    kitchenElapsedMinutes: 'לפני {minutes} דק׳',

    // Column headers (2026-09-19) — the active/history rows read as pills
    // with no labels, and the general-vs-personal account numbers in
    // particular were impossible to tell apart visually; a real table with
    // headers names every value instead of relying on position/styling.
    kitchenColumnTableOrTicket: 'שולחן / כרטיס',
    kitchenColumnQueuePosition: 'מיקום בתור',
    kitchenColumnGeneralAccount: 'חשבון כללי',
    kitchenColumnPersonalAccount: 'חשבון אישי',
    kitchenColumnDish: 'מנה',
    kitchenColumnDetails: 'פרטים',
    // Surfaces orders.special_request (2026-10-11, user request) — one
    // free-text note per whole order, set by the diner from the mobile
    // app's own "הוסיפו בקשה מיוחדת" feature in CartModal.
    kitchenColumnSpecialRequest: 'בקשה מיוחדת',
    kitchenItemEditedTooltip: 'דרישות המנה עודכנו על ידי הסועד לאחר שנכנסה לציר ההכנה',
    kitchenColumnElapsed: 'זמן מההזמנה',
    kitchenColumnStatus: 'סטטוס',
    kitchenColumnActions: 'פעולות',
    kitchenColumnDate: 'תאריך',
    kitchenColumnCancellationReason: 'סיבת ביטול',
    kitchenColumnRestocked: 'עדכון מלאי',
    kitchenStatusInProgress: 'בהכנה',
    kitchenStatusReady: 'מוכנה',
    kitchenStatusServed: 'הוגשה',
    kitchenStatusCancelled: 'בוטלה',
    kitchenMarkReady: 'סמנו כמוכנה',
    kitchenMarkServed: 'סמנו כהוגשה',
    kitchenPendingCancellationsHeading: 'ביטולים הממתינים לעדכון מלאי',
    kitchenConfirmCancelRestock: 'החזר למלאי',
    kitchenConfirmCancelNoRestock: 'כבר נוצל',
    kitchenActiveTab: 'פעיל',
    kitchenHistoryTab: 'היסטוריה',
    kitchenHistoryEmpty: 'לא נמצאו הזמנות התואמות לסינון שנבחר.',
    kitchenHistoryDishNameFilterLabel: 'שם מנה',
    kitchenHistoryDishNameFilterPlaceholder: 'חיפוש לפי שם מנה',
    kitchenHistoryStatusFilterLabel: 'סטטוס',
    kitchenHistoryStatusAll: 'כל הסטטוסים',
    kitchenHistoryDateFromLabel: 'מתאריך',
    kitchenHistoryDateToLabel: 'עד תאריך',
    kitchenHistorySortLabel: 'מיון',
    kitchenHistorySortDateDesc: 'תאריך: חדש לישן',
    kitchenHistorySortDateAsc: 'תאריך: ישן לחדש',
    kitchenHistorySortDishName: 'שם מנה (א-ת)',
    kitchenCancellationRestocked: 'הוחזר למלאי',
    kitchenCancellationNotRestocked: 'לא הוחזר למלאי',
    kitchenCancellationReasonLabel: 'סיבת ביטול',
    kitchenWaiterCallsEmpty: 'אין קריאות שירות פתוחות.',
    kitchenBarTicketLabel: 'הזמנה',
    kitchenPrintLabel: 'הדפסת תווית',
    barTicketLabelTitle: 'תווית איסוף',
    barTicketNumberLabel: 'מספר הזמנה',
    lowStockAlertsEmpty: 'כל חומרי הגלם מעל סף ההתראה.',
    lowStockNotificationSubtitle: 'נותרו {stock} מתוך סף {threshold} {unit}',
    ingredientAlertDotLabel: 'עדכון אחרון: התראת מלאי נמוך',
    ingredientAlertBubbleMessage: 'המלאי בפועל כרגע ({stock} {unit}) נמוך מסף ההתראה המינימלי שהוגדר לחומר גלם זה ({threshold} {unit}).',
    profitabilityHeading: 'רווחיות לפי מנה',
    profitabilitySubtitle: 'מחיר בסיס המנה (לפני מע"מ) פחות עלות ישירה (חומרי גלם) ועלות עקיפה מוקצית (הוצאות תפעול).',
    profitabilityMethodologyNote: 'מחיר הבסיס מחושב לפי שיעור מע"מ {vat}% שהוגדר למסעדה. העלות העקיפה מחושבת כסך ההוצאות העקיפות החודשיות חלקי כמות המנות שנמכרו בחודש הקלנדרי המלא והאחרון שהסתיים.',
    profitabilityNoSalesDataYet: 'הוגדרו הוצאות עקיפות, אך אין עדיין נתוני מכירות מהחודש הקלנדרי הקודם כדי להקצות אותן למנה — המספרים למטה כוללים כרגע רק עלות ישירה.',
    profitabilityEmpty: 'הוסיפו מנות בתפריט כדי לראות כאן נתוני רווחיות.',
    profitabilityColumnDish: 'מנה',
    profitabilityColumnBasePrice: 'מחיר בסיס (לפני מע"מ)',
    profitabilityColumnCost: 'עלות',
    profitabilityColumnProfit: 'רווח',
    profitabilityColumnMargin: 'שולי רווח',
    profitabilityMissingData: 'חסרים נתוני עלות — הוסיפו חומרי גלם ועלות ליחידה כדי לחשב',
    profitabilityDirectCostLabel: 'ישיר:',
    profitabilityIndirectCostLabel: 'עקיף:',
    profitabilityIndirectCostUnknown: 'עקיף: אין עדיין נתוני מכירות',
    overheadHeading: 'הוצאות עקיפות חודשיות',
    overheadSubtitle:
      'לכל קטגוריה, הזן/י את ההוצאה החודשית הממוצעת על פני השנה האחרונה (שכירות, חשמל/מים, שכר עבודה, ביטוח, שיווק ואחר) — משמש לחישוב העלות העקיפה למנה במסך הרווחיות.',
    overheadCategoryRent: 'שכירות',
    overheadCategoryUtilities: 'חשמל ומים',
    overheadCategoryLabor: 'שכר עבודה',
    overheadCategoryInsurance: 'ביטוח',
    overheadCategoryMarketing: 'שיווק',
    overheadCategoryOther: 'אחר',
    overheadTotalLabel: 'סה"כ הוצאות עקיפות',
    overheadPerMonth: 'לחודש',
    overheadSave: 'שמירת הוצאות',
    goToInventory: 'מעבר למלאי',
    genericError: 'משהו השתבש, נסה/י שוב.',

    // MenuManager — dish-ingredient linkage
    dishIngredientsLabel: 'חומרי גלם למנה',
    dishIngredientsLabelDrink: 'חומרי גלם לשתייה',
    dishIngredientPickPlaceholder: 'בחירת חומר גלם',
    dishIngredientQuantityPlaceholder: 'כמות',
    dishIngredientUnitPlaceholder: 'יחידת מידה',
    dishIngredientExceedsStockError: 'הכמות הנדרשת ({required} {unit}) חורגת מהמלאי הקיים כרגע למרכיב זה ({stock} {unit}).',
    dishIngredientExceedsThresholdError: 'הכמות הנדרשת ({required} {unit}) חורגת מסף ההתראה למלאי נמוך שהוגדר למרכיב זה ({threshold} {unit}).',
    dishIngredientTagsConsolidatedLabel: 'כל חומרי הגלם המקושרים למנה זו',
    dishIngredientAllSizesOption: 'כל הגדלים',
    dishIngredientCriticalToggle: 'קריטי',
    dishIngredientCriticalHint: 'סימון חומר גלם זה כ"קריטי" יגרום לאפליקציית הסועד להציג אזהרת מלאי (כמעט אזל / אזל) על המנה עצמה כשהוא נמצא בסטטוס נמוך.',
    dishIngredientAllSizesWarning:
      'לתשומת לבכם: כל חומרי הגלם המקושרים חלים כרגע באותה כמות על כל אפשרויות ההגשה. אם המנה דורשת כמויות שונות לכל גודל (למשל כמות בשר לפי משקל ההגשה) — יש להחליף את הבחירה "כל הגדלים" שליד חומר הגלם לגודל ההגשה הרצוי, ולהוסיף קישור נפרד לכל גודל בנפרד.',
    dishIngredientDoubleDeductionWarning:
      'שימו לב: חומר/י הגלם הבאים מקושרים גם כ"כל הגדלים" וגם לגודל הגשה ספציפי — {ingredients}. בהזמנה של הגודל הספציפי ינוכו שני הקישורים יחד (ניכוי כפול, לא רק הכמות של הגודל שהוזמן). יש להסיר את הקישור "כל הגדלים" של חומר גלם זה ולהגדיר לו כמות נפרדת לכל גודל הגשה בנפרד.',
    dishIngredientSizesDisabledDuplicateWarning:
      'לא ניתן לשמור: כיבוי אפשרויות ההגשה הופך את כל הקישורים לחלים על "כל הגדלים" — אך חומר/י הגלם הבאים מקושרים למנה זו יותר מפעם אחת (כמות שונה לכל גודל) — {ingredients}. יש להשאיר קישור אחד בלבד לכל חומר גלם (למחוק את הכפילות) לפני כיבוי אפשרויות ההגשה.',
    dishIngredientRemovedCriticalWarning:
      'לא ניתן לשמור: חומר/י הגלם הבאים היו מסומנים "קריטי" למנה זו והוסרו לגמרי — {ingredients}. הסרת חומר גלם קריטי מבטלת בשקט את הגנת המלאי הקריטי של המנה באפליקציה (התג "כמעט אזל"/"אזל" לא יעבוד יותר). קשרו את חומר הגלם מחדש כדי לשמור, או — אם אתם בטוחים שהוא כבר לא קריטי — בטלו את סימון "קריטי" עליו ושמרו קודם, ורק לאחר מכן חִזרו לערוך ולהסיר אותו.',
    dishNoCriticalIngredientError:
      'לא ניתן לשמור: למנה זו אין אף חומר גלם מסומן "קריטי" — קשרו לפחות חומר גלם אחד למנה וסמנו אותו כ"קריטי" (גם אם עדיין לא קושר אף חומר גלם כלל). ללא חומר גלם קריטי, המנה לא תוצג כ"כמעט אזל"/"אזל" באפליקציה גם אם המלאי שלה יאזל.',
    dishAddonMissingIngredientError:
      'לא ניתן לשמור: לתוספת/ות הבאות אין חומר גלם מקושר — {addons}. ללא קישור, בחירת התוספת הזו לא תנכה כלום מהמלאי. קשרו לפחות חומר גלם אחד לכל תוספת כדי לשמור.',
    dishServingVariantMissingIngredientError:
      'לא ניתן לשמור: לפורמטי ההגשה הבאים אין חומר גלם מקושר — {variants}. קישור לחומר גלם ברמת התוספת (לא ברמת פורמט ספציפי) לא מספיק — יש לקשר לפחות חומר גלם אחד לכל פורמט בנפרד, או קישור אחד שמסומן "כל הפורמטים".',
    dishIngredientStockDeductionLabel: 'הפחתה ממלאי',
    addIngredientToDish: 'הוספה',
    dishIngredientsEmpty: 'עדיין לא הוספת חומרי גלם למנה הזו.',
    dishIngredientsEmptyDrink: 'עדיין לא הוספת חומרי גלם לשתייה הזו.',

    // IngredientsScreen
    ingredientsTitle: 'חומרי גלם',
    ingredientsSubtitle: 'מעקב מלאי וסף התראה לכל חומר גלם.',
    ingredientColumnName: 'שם',
    ingredientColumnSku: 'מק"ט',
    ingredientColumnStock: 'כמות במלאי',
    ingredientColumnThreshold: 'סף מינימלי',
    ingredientColumnUnitCost: 'עלות ליחידה',
    ingredientColumnSupplier: 'ספק',
    ingredientColumnStatus: 'סטטוס',
    ingredientColumnActions: 'פעולות',
    addIngredient: 'הוספת חומר גלם',
    editIngredient: 'עריכת חומר גלם',
    deleteIngredient: 'מחיקת חומר גלם',
    ingredientStatusOut: 'נגמר',
    ingredientStatusLow: 'כמעט נגמר',
    ingredientStatusOk: 'יש מספיק',
    ingredientNamePlaceholder: 'שם חומר הגלם',
    ingredientSkuPlaceholder: 'מק"ט',
    ingredientUnitPlaceholder: 'יחידת מידה (ק"ג, ליטר...)',
    ingredientStockPlaceholder: 'כמות במלאי',
    ingredientThresholdPlaceholder: 'סף התראה',
    ingredientUnitCostPlaceholder: 'עלות ליחידה (₪, אופציונלי)',
    ingredientSupplierPlaceholder: 'פרטי ספק (אופציונלי)',
    ingredientNameLabel: 'שם חומר הגלם',
    ingredientNameHint: 'איך קוראים לחומר הגלם הזה? למשל "עגבניות שרי" או "קמח לבן" — כמו שהייתם כותבים אותו ברשימת קניות.',
    ingredientSkuLabel: 'מק"ט (קוד מזהה פנימי)',
    ingredientSkuHint: 'קוד קצר לזיהוי מהיר של הפריט. אפשר להשתמש במספר שכבר מופיע אצל הספק, או פשוט להמציא קוד פשוט משלכם — העיקר שיהיה קל לזכור.',
    ingredientUnitLabel: 'יחידת מידה',
    ingredientUnitHint: 'באיזו יחידה אתם סופרים את זה? למשל ק"ג, ליטר, יחידה או קרטון.',
    ingredientStockLabel: 'כמות במלאי כרגע',
    ingredientStockHint: 'כמה יש לכם ברגע זה במחסן? המערכת תוריד מהמספר הזה אוטומטית בכל הזמנה שנכנסת.',
    ingredientThresholdLabel: 'סף התראה למלאי נמוך',
    ingredientThresholdHint: 'מתי נזכיר לכם להזמין עוד? ברגע שהכמות במלאי יורדת מתחת למספר הזה, נשלח לכם התראה כדי שלא תישארו בלי.',
    ingredientUnitsLabel: 'יחידות המרה נוספות (אופציונלי)',
    ingredientUnitsHint: 'לדוגמה: קונים בק"ג אבל במתכון נוח יותר לכתוב "3 יחידות" — הגדירו כאן שיחידה אחת שווה כמה מהיחידה שלמעלה, וניתן יהיה לבחור אותה בכל מתכון.',
    ingredientUnitNamePlaceholder: 'שם היחידה (למשל: יחידה)',
    ingredientUnitConversionPlaceholder: 'שווה כמה',
    ingredientUnitAdd: '+ הוספת יחידת המרה',
    ingredientUnitRemove: 'הסרת יחידת המרה',
    ingredientUnitCostLabel: 'עלות ליחידה (אופציונלי)',
    ingredientUnitCostHint: 'כמה עולה לכם יחידה אחת? זה מה שעוזר לנו לחשב יחד איתכם כמה באמת מרוויחים על כל מנה.',
    ingredientSupplierLabel: 'פרטי ספק (אופציונלי)',
    ingredientSupplierHint: 'ממי אתם מזמינים את זה? שם הספק, טלפון, או כל פרט שיעזור לכם לזכור בפעם הבאה.',
    saveIngredient: 'שמירת חומר גלם',
    ingredientImportButton: 'ייבוא מקובץ',
    ingredientImportTitle: 'ייבוא חומרי גלם מקובץ',
    ingredientImportSubtitle: 'מתאים כשיש הרבה חומרי גלם להזין בבת אחת — הורידו את קובץ התבנית, מלאו אותו באקסל (או בכל תוכנת גיליונות), והעלו אותו בחזרה.',
    ingredientImportDownloadTemplate: 'הורדת קובץ תבנית',
    ingredientImportChooseFile: 'בחירת קובץ',
    ingredientImportEmptyFile: 'הקובץ ריק.',
    ingredientImportMissingColumns: 'לא נמצאו בקובץ העמודות הנדרשות: שם, מק"ט, ויחידת מידה. ודאו שהשורה הראשונה היא שורת כותרות.',
    ingredientImportMissingRequired: 'חסר שם, מק"ט או יחידת מידה',
    ingredientImportInvalidNumber: 'ערך מספרי לא תקין (כמות/סף/עלות)',
    ingredientImportSkuExists: 'מק"ט כבר קיים במערכת — נדלג עליו',
    ingredientImportSkuDuplicateInFile: 'מק"ט כפול בתוך הקובץ — נדלג עליו',
    ingredientImportRowValid: 'תקין',
    ingredientImportRowNumber: 'שורה {row}:',
    ingredientImportSummary: '{valid} שורות תקינות ייובאו · {errors} שגיאות · {duplicates} כפילויות ידולגו',
    ingredientImportSubmit: 'ייבוא {count} חומרי גלם',
    ingredientImportSuccess: 'יובאו בהצלחה {count} חומרי גלם.',
    ingredientImportCloseAfterSuccess: 'סגירה',
    ingredientCsvHeaderName: 'שם',
    ingredientCsvHeaderSku: 'מק"ט',
    ingredientCsvHeaderUnit: 'יחידת מידה',
    ingredientCsvHeaderStock: 'כמות במלאי',
    ingredientCsvHeaderThreshold: 'סף התראה',
    ingredientCsvHeaderUnitCost: 'עלות ליחידה',
    ingredientCsvHeaderSupplier: 'ספק',
    ingredientImportExampleName: 'עגבניות שרי',
    ingredientImportExampleSupplier: 'ירקות השדה בע"מ',

    // PurchaseOrdersScreen
    purchaseOrdersTitle: 'הזמנות רכש',
    purchaseOrdersSubtitle: 'הזמנות מספקים וקבלת מלאי.',
    purchaseOrderStatusPending: 'ממתין לספק',
    purchaseOrderStatusReceived: 'התקבל',
    purchaseOrderStatusCancelled: 'בוטל',
    receivePurchaseOrder: 'קיבלתי מהספק',
    receivingPurchaseOrder: 'מעדכן…',
    purchaseOrdersEmpty: 'אין הזמנות רכש עדיין.',
    addPurchaseOrder: 'הזמנת רכש חדשה',
    purchaseOrderQuantityPlaceholder: 'כמות',
    savePurchaseOrder: 'שליחת הזמנה',

    // UsersScreen — Users & Roles
    usersTitle: 'צוות והרשאות',
    usersSubtitle: 'ניהול חברי צוות, תפקידים והרשאות גישה למערכת.',
    staffActive: 'פעיל',
    staffInactive: 'לא פעיל',
    editStaffMember: 'עריכה',
    saveStaffMember: 'שמירה',
    usersEmpty: 'אין עדיין אנשי צוות רשומים.',
    addStaffMember: 'הוספת איש צוות',
    staffColumnFirstName: 'שם',
    staffColumnLastName: 'משפחה',
    staffColumnRole: 'תפקיד',
    staffColumnEmail: 'אימייל',
    staffColumnPhone: 'טלפון נייד',
    staffColumnStatus: 'סטטוס',
    staffEmailPlaceholder: 'כתובת אימייל',
    sendInvite: 'שליחת הזמנה',
    sendingInvite: 'שולח…',
    inviteEmailAlreadyRegistered: 'כתובת המייל הזו כבר רשומה במערכת.',
    roleManager: 'מנהל/ת',
    roleWaiter: 'מלצר/ית',
    roleKitchen: 'מטבח',
    rolePermissionsPreview: 'מה כלול בתפקיד הזה',
    roleManagerPerm1: 'ניהול תפריט וקטגוריות',
    roleManagerPerm2: 'ניהול מלאי והזמנות רכש',
    roleManagerPerm3: 'ניהול צוות והרשאות',
    roleManagerPerm4: 'עריכת פרטי המסעדה',
    roleWaiterPerm1: 'צפייה בתפריט',
    roleWaiterPerm2: 'קבלת הזמנות מהאפליקציה',
    roleKitchenPerm1: 'צפייה בתור המטבח',
    roleKitchenPerm2: 'עדכון סטטוס הכנת מנה',

    // AppHeader
    addRestaurant: '+ הוספת מסעדה',

    // WizardStepper — stepRestaurantSetup is the parent step's own label
    // (also used as the h1 on both its sub-steps); stepMenu/stepSeating
    // label its split sub-bars (WizardStepper's SubSegment) while either is
    // active, not separate parent segments of their own.
    stepRestaurantDetails: 'פרטי מסעדה',
    stepKosher: 'כשרות',
    stepRestaurantSetup: 'הגדרת המסעדה',
    stepMenu: 'תפריט',
    stepSeating: 'הושבה',
    stepReview: 'סקירה והסכם',
  },
  en: {
    // Shared
    loading: 'Loading…',
    signOut: 'Sign out',
    saving: 'Saving…',
    back: 'Back',
    unsavedChangesTitle: 'Before you leave',
    unsavedChangesDescription: "You made some changes on this page. If you leave now, these changes won't be saved.",
    leaveStepConfirm: 'Leave',
    confirmSignOutTitle: 'Sign out',
    confirmSignOutDescription: "Signing out will end your session and return you to the sign-in screen.",

    // SignInUp
    restaurantManagement: 'Restaurant Management',
    tabSignIn: 'Sign in',
    tabSignUp: 'Create account',
    email: 'Email',
    password: 'Password',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    forgotPassword: 'Forgot password',
    signInBusy: 'One moment…',
    accountCreatedInfo: 'Account created. If email confirmation is required, check your inbox before signing in.',
    forgotPasswordTitle: 'Password recovery',
    forgotPasswordSubtitle: "Enter your email and we'll send a link to choose a new password.",
    sendResetLink: 'Send reset link',
    sendingReset: 'Sending…',
    backToSignIn: 'Back to sign-in',
    resetLinkSentInfo: 'If an account exists for this email, a password reset link has been sent.',
    resetLinkExpiredError: 'This reset link has already been used or has expired. Each link is valid for one use only — request a new one and use only that.',
    genericLinkError: 'This link is not valid. Please request a new one.',

    // MfaEnroll
    mfaEnrollTitle: 'Set up two-factor authentication',
    mfaEnrollSubtitle:
      "Required for every staff account. Scan this code with an authenticator app (Google Authenticator, Authy, etc.) — sign-in isn't possible without it.",
    manualEntryKey: 'Manual entry key',
    sixDigitCode: '6-digit code',
    verifyAndContinue: 'Verify and continue',
    verifying: 'Verifying…',
    signOutAndStartOver: 'Sign out and start over',

    // MfaChallenge
    mfaChallengeTitle: 'Enter your authentication code',
    mfaChallengeSubtitle: 'Open your authenticator app and enter the current 6-digit code.',
    verify: 'Verify',

    // RestaurantDetailsForm
    restaurantDetailsTitle: 'Restaurant Details',
    restaurantDetailsSubtitle:
      "Thanks for joining! We'd love to get to know your restaurant — details are saved automatically as you go.",
    restaurantDetailsSubTabDetails: 'Restaurant details',
    restaurantDetailsSubTabOverhead: 'Overhead expenses',
    restaurantName: 'Restaurant name',
    restaurantLogo: 'Restaurant logo',
    logoUpload: 'Upload logo',
    logoReplace: 'Replace logo',
    logoHelp: 'Shown to diners on the restaurant details screen right after scanning the QR code.',
    restaurantDescription: 'Restaurant description',
    restaurantDescriptionPlaceholder: "A few sentences about your restaurant — the concept, the vibe, what makes you unique",
    cuisineTags: 'Cuisine style',
    cuisineDairy: 'Dairy',
    cuisineMeat: 'Meat',
    cuisineFish: 'Fish',
    cuisineAsian: 'Asian',
    cuisineKosherExclusiveHint: 'A kosher-certified restaurant can pick only one of dairy or meat.',
    hoursKosherClosedSaturdayHint: 'A kosher-certified restaurant is automatically closed on Saturday. If it opens after Shabbat ends, set the earliest opening time above, then add a Saturday hours range.',
    hoursKosherSaturdayEveningHint: 'Saturday hours can only start from {time} onward — any range that starts earlier is automatically removed on save.',
    hoursKosherSaturdayEarliestOpenLabel: 'Earliest Saturday opening time (after Shabbat ends)',
    hoursKosherSaturdayNoFloorError: "Can't save the Saturday range {range} before setting the earliest Saturday opening time above.",
    hoursKosherSaturdayTooEarlyError: 'The Saturday range {range} starts before the configured earliest opening time ({time}) — fix the range\'s opening time, or the earliest time above.',
    cancellationWindow: 'Order cancellation policy',
    cancellationWindowUnit: 'minutes from order placement',
    cancellationWindowHelp: 'A diner can cancel an ordered dish as long as this much time hasn’t passed since placing the order.',
    vatRateLabel: 'VAT rate',
    vatRateHelp: "Used to compute each dish's pre-VAT base price on the profitability screen. The menu price always includes VAT, as required by law.",
    address: 'Address',
    phone: 'Mobile phone',
    phonePrefixPlaceholder: 'Prefix',
    phoneNumberPlaceholder: '1234567',
    phoneInvalid: 'Enter a prefix and a 7-digit number',
    kitchenCutoffLabel: 'Kitchen closes before restaurant closing',
    kitchenCutoffUnit: 'minutes',
    kitchenCutoffHelp: "How many minutes before the general closing time the kitchen stops taking food orders. 0 or blank = kitchen is open until closing itself. Drink orders are unaffected.",
    barHoursArchivedNotice: "The bar has been moved to the archive, so its hours can't be edited right now. You can restore it from the table management screen.",
    barHoursSectionHeading: 'Bar operating hours',
    barHoursSectionHint: "Must always fit inside the restaurant's own general hours. With no range set, the bar is active whenever the restaurant itself is (unless a manual toggle is on).",
    barHoursOutsideGeneralHours: 'The bar hours range "{range}" falls outside the restaurant\'s general hours. Adjust one of them before saving.',
    hours: 'Operating hours',
    hoursDaysFrom: 'From',
    hoursDaysTo: 'to',
    hoursAddRange: '+ Add hours range',
    hoursRemoveRange: 'Remove',
    daySun: 'Sun',
    dayMon: 'Mon',
    dayTue: 'Tue',
    dayWed: 'Wed',
    dayThu: 'Thu',
    dayFri: 'Fri',
    daySat: 'Sat',
    fillRequiredFields: 'Fill in name, address and phone to save',
    savedAsDraft: 'Saved as draft ✓',
    continue: 'Continue',
    cancel: 'Cancel',

    // KosherStatusForm
    kosherStepTitle: 'Kosher Status',
    kosherStepSubtitle: "Optional — you can skip this and add it later.",
    kosherQuestion: 'Is the restaurant kosher-certified?',
    kosherYesUpload: 'Upload file / scan',
    kosherSkip: 'Skip for now',
    kosherUploadLabel: 'Kosher certificate file (JPG, PNG, or PDF, up to 10MB)',
    kosherUploading: 'Uploading…',
    kosherCertified: 'Restaurant is kosher-certified ✓',
    kosherCertifiedLabel: 'Restaurant is kosher-certified',
    kosherExpiryLabel: 'Certificate valid until',
    kosherExpiredWarning: 'The certificate has expired — please renew and upload an updated one.',
    kosherExpiringSoonWarning: 'The certificate expires in {days} days — renewal is recommended soon.',
    kosherRemove: 'Remove certificate',
    kosherSectionHeading: 'Kosher certification',
    kosherRequiredHint: 'Required — upload a kosher certificate for the restaurant to be marked as certified.',
    kosherFileTooLarge: 'File is larger than 10MB',
    kosherUnsupportedType: 'Unsupported file format (JPG, PNG, or PDF only)',
    // Fixed disclaimer, Content Guidelines §7.2א — not restaurant-editable,
    // do not reword.
    kosherDisclaimer:
      'This information is self-declared by the restaurant and is not verified by Feedbook; for further details, please check directly with restaurant staff or the certifying authority.',

    // MenuBuilderForm + TableManagerForm (sub-steps of the "Restaurant Setup" parent step)
    menuSetupTitle: 'Menu Setup',
    menuStepSubtitle: 'Add at least one category and one dish to continue — you can expand the menu at any later stage.',
    categoryNamePlaceholder: 'Category name (e.g. Main Courses)',
    addCategory: 'Add category',
    editCategory: 'Edit category name',
    deleteCategory: 'Delete category',
    menuManagerTitle: 'Menu',
    menuManagerSubtitle:
      "Here you build and manage the restaurant's full menu — categories, dishes, prices, add-ons, and availability. Every update you save here reaches diners in the app immediately, so the menu they see always reflects exactly what's really being served today.",
    addDish: '+ Add dish',
    editDish: 'Edit dish',
    deleteDish: 'Delete dish',
    saveDish: 'Save dish',
    addDishDrink: '+ Add drink',
    editDishDrink: 'Edit drink',
    deleteDishDrink: 'Delete drink',
    saveDishDrink: 'Save drink',
    menuMinimumNotMet: 'At least one category with one dish is required to continue.',
    dishNamePlaceholder: 'Dish name',
    dishNamePlaceholderDrink: 'Drink name',
    dishPricePlaceholder: 'Price',
    dishPriceRequiredError: 'Required — enter a price greater than 0.',
    dishDescriptionLabel: 'Description',
    dishDescriptionPlaceholder: 'Short description (up to 400 characters)',
    dishPhotoUpload: 'Upload photo',
    dishPhotoReplace: 'Replace photo',
    dishPhotoAdd: 'Add photos',
    dishPhotoPrimaryBadge: 'Primary',
    dishPhotoMakePrimary: 'Make primary',
    dishPhotoRemove: 'Remove photo',
    dishPriceFrom: 'From',
    dishSizeOptionsLabel: 'Serving options (different sizes/weights, each with its own price)',
    dishSizeOptionsHint: 'For example: "350g" at ₪90, "Double" at ₪130. When at least one option is defined, the displayed price shows "From" the cheapest option. "Default" sets which option is pre-selected for the diner when ordering, and also serves as the dish\'s base price wherever the full option list isn\'t shown.',
    dishSizeOptionsLabelDrink: 'Serving options (glass / bottle, different sizes, etc.), each with its own price',
    dishSizeOptionsHintDrink: 'For example: "Glass" at ₪28, "Bottle" at ₪120, or "Half liter from the keg" at ₪32. When at least one option is defined, the displayed price shows "From" the cheapest option.',
    dishSizeOptionNamePlaceholder: 'Serving type',
    dishSizeOptionPricePlaceholder: 'Price',
    dishSizeOptionNameColumnLabel: 'Serving type',
    dishSizeOptionPriceColumnLabel: 'Price',
    dishSizeOptionDiscountColumnLabel: 'Discounted price (optional)',
    dishSizeOptionDiscountPlaceholder: 'No discount',
    dishSizeOptionDiscountHint: "The final discounted price for this size only. If left empty, the dish's own overall discount (if any) applies to this size.",
    dishSizeOptionDiscountRangeError: 'The discounted price must be greater than 0 and lower than the original price, for: {sizes}',
    dishSizeOptionAdd: '+ Add serving option',
    dishSizeOptionRemove: 'Remove option',
    dishModifierGroupInUseError: "This group can't be turned off — at least one of its options is already linked to existing orders.",
    dishModifierOptionInUseError: "This option can't be removed — it's already linked to existing orders.",
    dishAddonsLabel: 'Add-ons',
    dishAddonsHint: "Add extras the guest can pick when ordering — free or for an extra charge, with an optional photo for each add-on (if needed).",
    dishAddonSelectionModeLabel: 'Selection mode',
    dishAddonSelectionSingle: 'Single choice only',
    dishAddonSelectionMultiple: 'Multiple choice',
    dishAddonIngredientsHint: 'Link ingredients so stock is deducted automatically when a guest picks this add-on.',
    dishOptionPhotoMissingWarning: "Adding a photo is recommended — it helps the diner tell the options apart.",
    dishAddonNamePlaceholder: 'Add-on name',
    dishAddonPricePlaceholder: 'Price',
    dishAddonAdd: '+ Add add-on',
    dishAddonRemove: 'Remove add-on',
    dishDrinkAddonsLabel: 'Drink add-ons',
    dishDrinkAddonsHint: "Add drink add-ons the guest can pick when ordering — free or for an extra charge, with an optional photo for each add-on (if needed).",
    dishDrinkAddonNamePlaceholder: 'Drink add-on name',
    dishDrinkAddonPricePlaceholder: 'Price',
    dishDrinkAddonAdd: '+ Add drink add-on',
    dishDrinkAddonRemove: 'Remove drink add-on',
    dishServingVariantsToggleLabel: 'Serving format (bottle/draft)',
    dishServingVariantBottleLabel: 'Bottle',
    dishServingVariantDraftLabel: 'Draft',
    dishServingVariantNamePlaceholder: 'Format name (e.g. Bottle, Draft - half liter)',
    dishServingVariantPricePlaceholder: 'Price',
    dishServingVariantAdd: '+ Add serving format',
    dishServingVariantRemove: 'Remove serving format',
    dishServingVariantAllOption: 'All formats',
    dishDonenessLabel: 'Doneness levels',
    dishDonenessHint: "For example: rare, medium, well-done. Once at least one option is defined, the guest must pick one to order the dish. An optional photo can be attached to each level (if needed).",
    dishDonenessNamePlaceholder: 'Doneness level',
    dishDonenessAdd: '+ Add doneness level',
    dishDonenessRemove: 'Remove doneness level',
    dishOptionPhotoAdd: 'Add photo',
    dishOptionPhotoRemove: 'Remove photo',
    dishFeedstarsEligibleLabel: 'This dish participates in the Feedstars benefits program',
    dishFeedstarsEligibleLabelDrink: 'This drink participates in the Feedstars benefits program',
    dishFeedstarsBadge: 'Feedstars',
    dishBarOrderableLabel: 'Also orderable from the bar',
    categoryBarOrderableTooltip: 'Also available from the bar (whole category)',
    categoryBarOrderableOffConfirmTitle: 'Turn off bar availability for this category',
    categoryBarOrderableOffConfirmDescription:
      "This marks every dish in this category as unavailable to order from the bar - including dishes that were previously set as bar-available individually, by hand. You can switch it back on at any time, but you'll need to re-mark any dish you want to exclude.",
    categoryBarOrderableOffConfirmLabel: 'Continue',
    dishDiscountLabel: 'Discount (optional)',
    dishDiscountHint: 'When set, the app shows the original price crossed out next to the discounted price and the discount percentage.',
    dishDiscountModePercent: 'By percentage',
    dishDiscountModeFixedPrice: 'Fixed price',
    dishDiscountFixedPriceHint: 'The final discounted price the diner pays. The discount percentage is calculated and shown in the app automatically. Only available for a dish with no size options.',
    dishDiscountFixedPriceBlockedBySizesError: 'A fixed price can\'t be set at the dish level when it has size options. Set a discounted price for each size separately in the size options table below, or switch to "By percentage" to apply the same discount uniformly across every size.',
    dishDiscountFixedPriceRangeError: 'The discounted price must be greater than 0 and lower than the dish\'s original price.',
    dishDiscountBadgeLabel: 'Discount of {percent}%',
    dishPrepTimeLabel: 'Estimated prep time (optional)',
    dishPrepTimeUnit: 'min',
    dishPrepTimeHint: 'When set, the kitchen screen shows a traffic-light color on the elapsed time for orders that exceed this dish\'s prep time.',
    categorySectionFood: 'Food',
    categorySectionDrink: 'Drinks',
    categorySectionLabel: 'Category type',

    // TableStatusBoard (2026-10-15)
    tableStatusBoardTitle: 'Table status',
    tableStatusBoardSubtitle: 'Live view — updates automatically as a diner joins a table or the bill is closed.',
    tableStatusAvailable: 'Available',
    tableStatusOccupied: 'Occupied',
    tableStatusAwaitingCleaning: 'Awaiting cleaning',
    tableStatusClosed: 'Closed',
    tableStatusBarActive: 'Active',
    tableStatusBoardClosedBanner: 'The restaurant is currently closed per its hours — available tables show as "Closed" and cannot start a new bill.',
    tableMarkCleanAction: 'Cleaned — mark available',

    // TableManagerForm
    tableSetupTitle: 'Seating Setup',
    tableStepSubtitle: "Set up the restaurant's table map — capacity, smoking area, and indoor/outdoor for each table. Optional, can be added later too.",
    addTable: '+ Add table',
    editTable: 'Edit table',
    deleteTable: 'Delete table',
    saveTable: 'Save table',
    showQr: 'QR code',
    qrModalTitle: 'QR codes to print',
    qrModalSubtitle: 'Print and laminate on the physical table — each code is unique to its own table',
    qrModalPrint: 'Print',
    qrCardScanInstruction: 'Scan to join the table',
    qrCardDownloadAppNote: "Don't have the app? Download it before scanning:",
    tableSkip: 'Skip for now',
    tableNumberLabel: 'Table',
    tableCapacityLabel: 'Capacity',
    tableSmokingYes: 'Smoking',
    tableSmokingNo: 'Non-smoking',
    tableIndoor: 'Indoor',
    tableOutdoor: 'Outdoor',
    tableNumberPlaceholder: 'Table number',
    tableCapacityPlaceholder: 'Capacity',
    tableSmokingCheckbox: 'Smoking area',
    tableOutdoorCheckbox: 'Outdoor area (terrace / courtyard)',
    tableTypeCouple: 'Couple',
    tableTypeFamily: 'Family',
    tableTypeFamilyExtended: 'Extended family',
    tableTypeHigh: 'High (bar-height)',
    tableTypeBar: 'Shared bar',
    tableTypeRegular: 'Custom',
    tableBarSeatCountLabel: 'Bar seats (informational only)',
    tableBarAlreadyExists: 'A shared bar already exists for this restaurant',
    tableBarArchivedExists: 'There is a bar in the archive — you can restore it below',
    archiveTable: 'Move to archive',
    archiveBarConfirm: "Move the bar to the archive? Its full history is preserved and you can restore it any time.",
    archiveBarConfirmButton: 'Move to archive',
    tableQuickAddHint: 'Pick a table type to add several at once',
    tableQuantityLabel: 'Quantity',
    tableQuickAddSubmit: 'Add',
    tableGroupSeats: 'seats',
    tableGroupCountLabel: 'tables',
    tableTypeLabel: 'Type',
    tableGroupNumbersLabel: 'Table numbers',
    tableGroupEditSave: 'Save',
    tableGroupDeleteConfirm: 'Delete all tables in this group?',
    tableGroupDeleteCancel: 'Cancel',
    tableGroupDeleteConfirmButton: 'Delete group',
    tableArchivedInsteadOfDeletedNote: "This table already has order history, so it can't be permanently deleted — it was archived instead. You can restore it any time below.",
    tableArchiveSectionTitle: 'Archived tables',
    tableArchiveSectionHint: "These tables no longer appear on the floor plan, but their full history is preserved.",
    tableArchiveRestoreAction: 'Restore',
    tableCustomSectionTitle: 'Custom tables',
    addCustomTable: '+ Add custom table',
    tableGroupIncrement: 'Add one more table to the group',
    tableGroupDecrement: 'Remove one table from the group',
    tableGroupQuantityLabel: 'Update quantity',
    tableBarCapacityHint: 'Bar seating is limited to 1 seat per table (each table represents a single seat)',

    // ReviewSubmitForm
    reviewTitle: 'Final Review & Partnership Agreement',
    reviewSubtitle: 'Check that everything is correct, and accept the partnership agreement to submit your application for review.',
    reviewDetailsHeading: 'Restaurant Details',
    reviewNoHours: 'No operating hours set',
    reviewKosherHeading: 'Kosher Status',
    kosherNotCertifiedLabel: 'Not kosher-certified',
    reviewMenuHeading: 'Menu',
    reviewMenuSummaryPrefix: 'Categories:',
    reviewMenuSummaryDishes: 'Dishes:',
    reviewMenuIncomplete: 'The menu is incomplete — at least one category and one dish are required before submitting.',
    reviewGoToMenu: 'Go to menu setup',
    reviewTablesHeading: 'Seating',
    reviewTablesCountSuffix: 'tables',
    reviewTableTypesSuffix: 'types',
    reviewNoTables: 'No tables set up (optional)',
    reviewAgreementHeading: 'Partnership Agreement',
    reviewAgreementPlaceholderNote:
      'The final agreement text is currently under legal review and will be updated later — this is placeholder wording for testing the flow only.',
    reviewAgreementCheckboxLabel: 'I have read and agree to the partnership agreement terms (draft)',
    reviewSubmit: 'Submit for Review',
    reviewSubmitting: 'Submitting...',

    // SetNewPassword
    setNewPasswordTitle: 'Choose a new password',
    setNewPasswordSubtitle: 'Choose a new password for your account.',
    newPassword: 'New password',
    confirmPassword: 'Confirm password',
    passwordsDontMatch: "Passwords don't match",
    updatePassword: 'Update password',

    // Dashboard
    signedInAs: 'Signed in as',
    statusDraft: 'Draft',
    statusPendingReview: 'Pending Review',
    statusApproved: 'Approved',
    statusRejected: 'Rejected',
    dashboardComingSoon: 'Menu, table, and order management are still being built — they will be added here soon.',
    editRestaurantDetails: 'Edit restaurant details',
    saveAndReturnToDashboard: 'Save',
    backToDashboard: 'Back',

    // DashboardShell (post-approval nav)
    dashboardTabOverview: 'Restaurant Control',
    notificationsTitle: 'Your notifications',
    notificationsEmpty: 'No new notifications.',
    envelopeMessagesTitle: 'Your messages',
    envelopeComingSoon: 'Diner messages and requests (coming soon)',
    accountMenuTitle: 'Account menu',
    dashboardTabAccounts: 'Accounts',
    dashboardTabMenu: 'Menu',
    dashboardTabInventory: 'Inventory',
    dashboardTabOrders: 'Orders & Kitchen',
    dashboardTabBar: 'Bar',
    dashboardTabService: 'Discrepancies & Service',
    dashboardTabReviews: 'Reviews',
    dashboardTabTables: 'Tables',
    dashboardTabTeam: 'Team',

    // Accounts screen — real content (2026-10-21).
    accountsTitle: 'Accounts',
    accountsSubtitle: 'Here you’ll find a live, complete picture of every account in the restaurant — regular tables and the bar counter together, updating in real time. Each row brings together that table’s orders, cancelled dishes, amount due, tip, and payment method, and one click opens a precise breakdown for every diner.',
    accountsLocationTablesTab: 'Tables',
    accountsLocationBarTab: 'Bar',
    accountsComingSoonTitle: 'Accounts module in progress',
    accountsComingSoonMessage: 'Payment, order holds, and billing history haven’t been built yet — Stage 6 in the Implementation Plan.',
    accountsNoSessionsYet: 'No visits to show yet.',
    accountsPeriodWeek: 'This week',
    accountsPeriodMonth: 'This month',
    accountsPeriodLastMonth: 'Last month',
    accountsPeriodFromLabel: 'From date',
    accountsPeriodToLabel: 'To date',
    accountsFilterSearchLabel: 'Search by:',
    accountsFilterGenericLabel: 'Filter by:',
    accountsFilterSearchPlaceholderOpen: 'Account ID or personal account',
    accountsFilterTableLabel: 'Table',
    accountsFilterTableAll: 'All tables',
    accountsSectionOpenNow: 'Open now',
    accountsSectionActiveToday: "Today's general active account",
    accountsBarPendingSectionLabel: 'Accounts not yet closed and paid — for the restaurant to review',
    accountsSectionHistory: 'History',
    accountsNoHistoryInPeriod: 'No closed accounts in the selected period.',
    accountsNoOpenAccounts: 'No open accounts right now.',
    accountsFilterPaymentMethodLabel: 'Payment method',
    accountsFilterPaymentMethodAll: 'All',
    accountsBarLabel: 'Bar',
    accountsAccountNumberLabel: 'General account',
    accountsSessionOpen: 'Active',
    accountsSessionClosed: 'Paid',
    accountsSessionPending: 'Not yet paid',
    accountsSessionNotYetPaid: 'Not yet paid',
    accountsSessionPaidCashUnverified: 'Paid, unverified',
    accountsCancelledCountLabel: 'Cancelled',
    accountsParticipantOrdersTab: 'Orders',
    accountsEventJournalTab: 'Event journal',
    accountsSubAccountLabel: 'Personal account',
    accountsBarTicketLabel: 'Pickup ticket',
    accountsGroupedAccountBadge: '{count} diners',
    accountsGroupedAccountPaidForYouTooltip: 'The account was paid by {others}',
    accountsGroupedAccountYouPaidTooltip: 'This amount also includes the account of {others} — grouped together under one shared bill.',
    accountsGroupedAccountEvenSplitTooltip: 'This amount is split evenly on a shared bill with {others}.',
    accountsCancelItemTitle: 'Cancel dish',
    accountsCancelReasonPlaceholder: 'Reason for cancellation...',
    accountsCancelItemConfirm: 'Cancel dish',
    accountsPendingApprovalBadge: 'Pending approval',
    accountsApproveAction: 'Approve',
    accountsRejectAction: 'Reject',
    accountsCashTipUnconfirmedBadge: 'Unconfirmed',
    accountsCashTipUnconfirmedTooltip: 'The diner declared this tip would be handed over in cash at the table — not confirmed that the cash was actually given.',
    accountsCashTotalUnconfirmedTooltip: 'This amount was paid in cash — there is no technical way to verify the cash was actually handed over, beyond staff confirming it.',
    accountsCashVerifiedBadge: 'Verified',
    accountsCashTotalVerifiedTooltip: 'This amount was paid in cash and verified against the real amount due, through the cash-verification procedure by a verified staff member.',
    accountsCashTipVerifiedTooltip: 'This tip was given in cash and verified against the declared amount, through the cash-verification procedure by a verified staff member.',
    accountsCashTipVerifiedBadge: 'Cash, verified',
    accountsCashTipUnverifiedBadge: 'Cash, not verified',
    accountsTipCashBreakdownLabel: 'Cash',
    accountsTipCreditBreakdownLabel: 'Credit',
    accountsNoEventsYet: 'No payment events recorded for this visit yet.',
    accountsEventCharge: 'Charge',
    accountsEventRefund: 'Refund',
    accountsEventTipAdded: 'Tip',
    accountsEventTipAdjusted: 'Tip update',
    accountsEventCancellationRefund: 'Cancellation credit',
    accountsParticipantCountLabel: 'Diners',
    accountsNoParticipantsYet: 'No personal accounts on this account yet.',
    accountsDurationLabel: 'Visit duration',
    accountsDurationHoursMinutes: '{hours}h {minutes}m',
    accountsDurationMinutesOnly: '{minutes}m',
    accountsColumnDish: 'Dish',
    accountsColumnQuantity: 'Qty',
    accountsColumnStatus: 'Status',
    accountsColumnCancellationReason: 'Cancellation reason',
    accountsColumnAction: 'Action',
    accountsColumnDate: 'Date',
    accountsColumnEventType: 'Event type',
    accountsColumnAmount: 'Amount',
    accountsColumnReason: 'Reason',
    accountsColumnTable: 'Table',
    accountsColumnAccountDate: 'Date',
    accountsColumnAccountId: 'Account ID',
    accountsColumnItems: 'Items',
    accountsColumnUnitPrice: 'Unit price',
    accountsColumnLineTotal: 'Line total',
    accountsColumnSessionStatus: 'Account status',
    accountsColumnPaymentMethod: 'Payment method',
    accountsColumnSummary: 'Summary',
    accountsColumnPersonalAccountId: 'Personal account ID',
    accountsColumnPaymentShare: 'Payment share',
    accountsColumnTip: 'Tip',
    accountsColumnCredit: 'Total credit',
    accountsColumnCash: 'Total cash',
    accountsColumnDinerName: 'Diner name',
    accountsSharedWithLabel: 'Shared with: account {numbers}',
    accountsOrderedByLabel: 'Ordered by account {number}',
    accountsYourShareLabel: 'Your share',
    accountsPaymentMethodCreditCard: 'Credit card',
    accountsPaymentMethodCash: 'Cash',
    accountsSummaryTimeLabel: 'Opened at',
    accountsExpandDetailsLabel: 'Show sub-account detail',
    accountsItemStatusInProgress: 'In progress',
    accountsItemStatusReady: 'Ready',
    accountsItemStatusServed: 'Served',
    accountsItemStatusCancelled: 'Cancelled',

    // Reviews screen (Stage 7 prep, 2026-10-13) — placeholder only.
    reviewsTitle: 'Reviews',
    reviewsSubtitle: 'Diner reviews after payment, including verification and per-dish ratings — Backend Schema §7.',
    reviewsComingSoonTitle: 'Reviews module in progress',
    reviewsComingSoonMessage: 'This stage depends on finishing the payment module (Stage 6) — not built yet.',

    // Service screen (2026-10-11)
    serviceTitle: 'Discrepancies & Service',
    serviceSubtitle: 'Respond to diners’ service calls in real time, and document and handle order discrepancies — a returned dish, a cancelled transaction, and the like.',
    serviceCallsSubTab: 'Service calls',
    nonConformancesSubTab: 'Discrepancies',
    cashDeclarationsSubTab: 'Cash declarations',
    cashDeclarationsIntroBody:
      "You can easily keep track of every cash collection in the restaurant — whether a diner is paying their whole bill in cash, or there's just an accumulated tip left to collect. For any open record, you can verify the staff member's identity and the actual amount with a click, keeping things under neat, easy control. A little tip: once a staff member has verified their identity for a given account, there's no need to verify again on that same account for the next half hour — to save you precious time. Every handled record keeps living below, in the history table, with all the details, for tidy record-keeping.",
    cashDeclarationsOpenHeading: 'Open cash declarations',
    cashDeclarationsOpenEmpty: 'No open cash declarations.',
    cashDeclarationsHistoryHeading: 'Cash declaration history',
    cashDeclarationsHistoryEmpty: 'No cash declaration history.',
    serviceCallStatusOpen: 'Open',
    serviceCallStatusResolved: 'Resolved',
    serviceCallResolveAction: 'Mark resolved',
    serviceCallResolveForbidden: 'Only an active staff member with the waiter role can mark a call as resolved.',
    serviceCallStatusCancelled: 'Cancelled',
    serviceCallCancelAction: 'Cancel',
    serviceCallCancelForbidden: 'Only an active staff member with the waiter or manager role can cancel a cash declaration.',
    serviceCallCancelConfirmTitle: 'Cancel this declaration?',
    serviceCallCancelConfirmDescription: 'The call will be marked cancelled and kept in history — no further action will be needed for it.',
    serviceCallCancelConfirmAction: 'Cancel declaration',
    serviceCallTypeCashPayment: 'Cash payment',
    serviceCallTypeCashTipSweep: 'Cumulative cash tip',
    serviceConfirmCashPaymentAction: 'Confirm payment received',
    serviceConfirmCashPaymentFailed: 'Only an active staff member with the waiter role can confirm a cash payment.',
    serviceOpenCallsHeading: 'Open calls',
    cashVerificationModalTitle: 'Identity verification & cash payment confirmation',
    cashVerificationEmailLabel: 'Employee email',
    cashVerificationEmailPlaceholder: 'you@example.com',
    cashVerificationEmailInvalid: 'Enter a valid email address',
    cashVerificationSendCodeAction: 'Send code',
    cashVerificationSendingCode: 'Sending...',
    cashVerificationCodeSentNote: 'A 6-digit verification code was sent to that email address',
    cashVerificationCodeLabel: 'Verification code',
    cashVerificationVerifyAction: 'Verify code',
    cashVerificationVerifying: 'Verifying...',
    cashVerificationResendAction: 'Resend code',
    cashVerificationCheckingNote: 'Checking for an existing verification...',
    cashVerificationReusedNote: 'An existing identity verification was found for this account — no extra code needed',
    cashVerificationVerifiedStaffLabel: 'Verified employee',
    cashVerificationDinersLabel: 'Diners covered by this payment ({count}):',
    cashVerificationBillAmountLabel: 'Bill amount',
    cashVerificationTipAmountLabel: 'Tip amount',
    cashVerificationSweepAmountLabel: 'Cash to collect',
    cashVerificationCoinsLabel: 'Coins',
    cashVerificationBillsLabel: 'Notes',
    cashVerificationMismatchError: 'Coins + notes must add up to the total amount',
    cashVerificationTipMismatchNotice: "Amount differs from what's expected — the payment will proceed with what you entered, and the difference will be flagged for a manager to review",
    cashVerificationConfirmAction: 'Confirm payment',
    cashVerificationConfirming: 'Confirming...',
    cashVerificationCancelAction: 'Cancel',
    cashVerificationStaffNotFoundError: 'No active staff member with this email was found for this restaurant',
    cashVerificationInvalidCodeError: 'The verification code is incorrect or has expired',
    cashVerificationSendCodeFailedError: 'Failed to send the verification code — try again',
    cashVerificationNotPendingCallError: 'This call is not an open cash-payment request',
    cashVerificationDeclarationExpiredError: 'The verification has expired — please verify again and re-enter the breakdown',
    cashVerificationGenericError: 'Something went wrong — try again',

    cashDiscrepancySectionTitle: 'Cash discrepancy reports',
    controlScreenNoAccess: "You don't have permission to view this screen",
    controlScreenSubtabOpen: 'Open',
    controlScreenSubtabClosed: 'Closed',
    controlScreenEmptyOpen: 'No open discrepancy reports',
    controlScreenEmptyClosed: 'No closed reports',
    controlScreenColGeneralAccount: 'General account #',
    controlScreenColPersonalAccount: 'Personal account',
    controlScreenColDinerName: 'Diner name',
    controlScreenColSubject: 'Subject',
    controlScreenColDetails: 'Details',
    controlScreenColDeclared: 'Charge',
    controlScreenColActual: 'Actual cash',
    controlScreenColStaff: 'Declaring staff',
    controlScreenColStatus: 'Status',
    controlScreenColAction: 'Action',
    controlScreenStatusOpen: 'Open',
    controlScreenStatusClosed: 'Closed',
    controlScreenMultiDinerPlaceholder: '(consolidated table total)',
    controlScreenCloseAction: 'Close',
    controlScreenCloseDialogTitle: 'Close discrepancy report',
    controlScreenCloseDialogLabel: 'Investigation findings',
    controlScreenCloseDialogPlaceholder: 'Describe what was found and how it was handled...',
    controlScreenCloseDialogRequired: 'Investigation findings are required before closing',
    controlScreenCloseDialogCancel: 'Cancel',
    controlScreenCloseDialogSubmit: 'Close report',
    controlScreenCloseDialogSubmitting: 'Closing...',
    controlScreenCloseDialogError: 'Failed to close the report — try again',
    serviceColumnTable: 'Table',
    serviceColumnTopic: 'Topic',
    serviceColumnAccountNumber: 'Account #',
    serviceColumnAccountDate: 'Date',
    serviceColumnDinersPaid: 'Diners paid',
    serviceColumnDetails: 'Details',
    serviceColumnElapsed: 'Time',
    serviceColumnGeneralAmount: 'General bill',
    serviceColumnTipAmount: 'Tip',
    serviceColumnTotalAmount: 'Total',
    serviceColumnStatus: 'Status',
    serviceColumnAction: 'Action',
    serviceCashAccountExpandLabel: 'Show declarations by topic',
    serviceColumnVerifiedBy: 'Verified by',
    serviceColumnVerificationStatus: 'Status',
    serviceAccountStatusVerified: 'Verified',
    serviceAccountStatusPartial: 'Partially verified',
    serviceAccountStatusUnverified: 'Not verified',
    serviceAccountStatusCancelled: 'Cancelled',
    serviceCashTipSweepAwaitingSessionClose: 'Waiting for every account at the table to close before the accumulated tip can be collected',
    serviceAmountNotApplicable: '—',
    serviceHistoryHeading: 'History',
    serviceHistoryEmpty: 'No resolved calls today.',
    serviceHistoryTableFilterLabel: 'Filter by table number',
    serviceHistoryTableFilterPlaceholder: 'Table number',
    serviceHistoryPageSizeLabel: 'Records per page',
    serviceHistoryPrevPage: 'Previous',
    serviceHistoryNextPage: 'Next',
    serviceHistoryPageLabel: 'Page {page} of {total}',
    serviceElapsedHours: '{hours} hours ago',
    nonConformancesComingSoonTitle: 'Discrepancy management coming soon',
    nonConformancesComingSoonMessage: 'Tracking and closing discrepancies (a returned dish, a cancelled transaction, etc.) hasn’t been built yet.',

    // Kitchen queue (Stage 5, 2026-09-14) — API Specification §7.3, App Flow §3.2
    kitchenTitle: 'Orders & Kitchen',
    kitchenSubtitle: 'Active orders coming in from the app, in real time.',
    kitchenEmpty: 'No active orders right now.',
    barOrdersTitle: 'Bar Orders',
    barOrdersSubtitle: 'Every order the bar received - drinks and dishes ordered straight from the bar - in one place, separate from the main kitchen queue.',
    barStatusActiveLabel: 'Bar is active now',
    barStatusInactiveLabel: 'Bar is closed now',
    barOverrideFollowBarHoursLabel: "Follow the bar's hours",
    barOverrideFollowGeneralHoursLabel: "Follow the general hours",
    barOverrideAlwaysActiveLabel: 'Always active (no hours set)',
    barOverrideOpenNowLabel: 'Open now',
    barOverrideCloseNowLabel: 'Close now',
    barOverrideHint: 'A manual toggle overrides the hours until you switch back to the first option.',
    kitchenTableLabel: 'Table',
    kitchenBarLocationLabel: 'Bar',
    kitchenAccountLabel: 'Account',
    kitchenElapsedMinutes: '{minutes} min ago',

    kitchenColumnQueuePosition: 'Queue position',
    kitchenColumnTableOrTicket: 'Table / Ticket',
    kitchenColumnGeneralAccount: 'General account',
    kitchenColumnPersonalAccount: 'Personal account',
    kitchenColumnDish: 'Dish',
    kitchenColumnDetails: 'Details',
    kitchenColumnSpecialRequest: 'Special request',
    kitchenItemEditedTooltip: 'The diner updated this item after it entered the kitchen queue',
    kitchenColumnElapsed: 'Time since order',
    kitchenColumnStatus: 'Status',
    kitchenColumnActions: 'Actions',
    kitchenColumnDate: 'Date',
    kitchenColumnCancellationReason: 'Cancellation reason',
    kitchenColumnRestocked: 'Inventory update',
    kitchenStatusInProgress: 'In progress',
    kitchenStatusReady: 'Ready',
    kitchenStatusServed: 'Served',
    kitchenStatusCancelled: 'Cancelled',
    kitchenMarkReady: 'Mark as ready',
    kitchenMarkServed: 'Mark as served',
    kitchenPendingCancellationsHeading: 'Cancellations awaiting inventory update',
    kitchenConfirmCancelRestock: 'Return to stock',
    kitchenConfirmCancelNoRestock: 'Already used',
    kitchenActiveTab: 'Active',
    kitchenHistoryTab: 'History',
    kitchenHistoryEmpty: 'No orders match the selected filters.',
    kitchenHistoryDishNameFilterLabel: 'Dish name',
    kitchenHistoryDishNameFilterPlaceholder: 'Search by dish name',
    kitchenHistoryStatusFilterLabel: 'Status',
    kitchenHistoryStatusAll: 'All statuses',
    kitchenHistoryDateFromLabel: 'From date',
    kitchenHistoryDateToLabel: 'To date',
    kitchenHistorySortLabel: 'Sort',
    kitchenHistorySortDateDesc: 'Date: newest first',
    kitchenHistorySortDateAsc: 'Date: oldest first',
    kitchenHistorySortDishName: 'Dish name (A-Z)',
    kitchenCancellationRestocked: 'Returned to stock',
    kitchenCancellationNotRestocked: 'Not returned to stock',
    kitchenCancellationReasonLabel: 'Cancellation reason',
    kitchenWaiterCallsEmpty: 'No open service calls.',
    kitchenBarTicketLabel: 'Order',
    kitchenPrintLabel: 'Print label',
    barTicketLabelTitle: 'Pickup label',
    barTicketNumberLabel: 'Order number',
    lowStockAlertsHeading: 'Inventory needs attention',
    lowStockAlertsEmpty: 'All ingredients are above their alert threshold.',
    lowStockNotificationSubtitle: '{stock} left, below the {threshold} {unit} threshold',
    ingredientAlertDotLabel: 'Recent update: low-stock alert',
    ingredientAlertBubbleMessage: 'Current actual stock ({stock} {unit}) is below this ingredient\'s configured minimum alert threshold ({threshold} {unit}).',
    profitabilityHeading: 'Profitability by dish',
    profitabilitySubtitle: "Each dish's pre-VAT base price minus its direct cost (ingredients) and allocated indirect cost (operating expenses).",
    profitabilityMethodologyNote: "Base price is computed using the restaurant's configured VAT rate of {vat}%. Indirect cost is the total monthly overhead divided by dishes sold in the last full calendar month.",
    profitabilityNoSalesDataYet: "Overhead expenses are set, but there isn't yet any sales history from last calendar month to allocate them per dish — the numbers below currently include direct cost only.",
    profitabilityEmpty: 'Add dishes to the menu to see profitability here.',
    profitabilityColumnDish: 'Dish',
    profitabilityColumnBasePrice: 'Base price (pre-VAT)',
    profitabilityColumnCost: 'Cost',
    profitabilityColumnProfit: 'Profit',
    profitabilityColumnMargin: 'Margin',
    profitabilityDirectCostLabel: 'Direct:',
    profitabilityIndirectCostLabel: 'Indirect:',
    profitabilityIndirectCostUnknown: 'Indirect: no sales data yet',
    overheadHeading: 'Monthly overhead expenses',
    overheadSubtitle:
      "For each category, enter the average monthly amount over the past year (rent, utilities, labor, insurance, marketing, and other) — used to compute the indirect cost per dish on the profitability screen.",
    overheadCategoryRent: 'Rent',
    overheadCategoryUtilities: 'Utilities',
    overheadCategoryLabor: 'Labor',
    overheadCategoryInsurance: 'Insurance',
    overheadCategoryMarketing: 'Marketing',
    overheadCategoryOther: 'Other',
    overheadTotalLabel: 'Total overhead',
    overheadPerMonth: 'per month',
    overheadSave: 'Save expenses',
    profitabilityMissingData: 'Cost data missing — add ingredients and a unit cost to calculate',
    goToInventory: 'Go to inventory',
    genericError: 'Something went wrong, please try again.',

    // MenuManager — dish-ingredient linkage
    dishIngredientsLabel: 'Ingredients for this dish',
    dishIngredientsLabelDrink: 'Ingredients for this drink',
    dishIngredientPickPlaceholder: 'Choose an ingredient',
    dishIngredientQuantityPlaceholder: 'Quantity',
    dishIngredientUnitPlaceholder: 'Unit',
    dishIngredientExceedsStockError: 'The required quantity ({required} {unit}) exceeds this ingredient\'s current stock ({stock} {unit}).',
    dishIngredientExceedsThresholdError: 'The required quantity ({required} {unit}) exceeds this ingredient\'s low-stock threshold ({threshold} {unit}).',
    dishIngredientTagsConsolidatedLabel: 'All ingredients linked to this dish',
    dishIngredientAllSizesOption: 'All sizes',
    dishIngredientCriticalToggle: 'Critical',
    dishIngredientCriticalHint: 'Marking this ingredient "critical" makes the diner app show a stock warning (almost out / out) on the dish itself once it drops to a low status.',
    dishIngredientAllSizesWarning:
      'Heads up: every linked ingredient currently applies the same quantity to every serving size. If this dish needs different quantities per size (e.g. meat weight scaling with the portion) — change the "All sizes" selection next to the ingredient to the specific size instead, and add a separate link for each size.',
    dishIngredientDoubleDeductionWarning:
      'Warning: the following ingredient(s) are linked both as "All sizes" and to a specific serving size — {ingredients}. Ordering that specific size will deduct both links together (double deduction, not just the ordered size\'s quantity). Remove the "All sizes" link for this ingredient and set a separate quantity for each serving size instead.',
    dishIngredientSizesDisabledDuplicateWarning:
      'Can\'t save: turning off serving sizes makes every link apply to "All sizes" — but the following ingredient(s) are linked to this dish more than once (a different quantity per size) — {ingredients}. Keep only one link per ingredient (delete the duplicate) before turning off serving sizes.',
    dishIngredientRemovedCriticalWarning:
      'Can\'t save: the following ingredient(s) were marked "critical" for this dish and have been removed entirely — {ingredients}. Removing a critical ingredient silently disables this dish\'s critical-stock protection on mobile (the "almost out"/"out" badge will stop working). Link the ingredient back to save, or — if you\'re sure it\'s no longer critical — uncheck "critical" on it and save first, then come back and remove it.',
    dishNoCriticalIngredientError:
      'Can\'t save: this dish has no ingredient marked "critical" — link at least one ingredient to the dish and mark it "critical" (even if none are linked yet). Without a critical ingredient, this dish will never show "almost out"/"out" on mobile even if its stock runs out.',
    dishAddonMissingIngredientError:
      'Can\'t save: the following add-on(s) have no linked ingredient — {addons}. Without a link, choosing this add-on deducts nothing from stock. Link at least one ingredient to each add-on to save.',
    dishServingVariantMissingIngredientError:
      'Can\'t save: the following serving format(s) have no linked ingredient — {variants}. An ingredient linked at the add-on level (not a specific format) isn\'t enough — link at least one ingredient to each format separately, or one link marked "all formats".',
    dishIngredientStockDeductionLabel: 'Stock deduction',
    addIngredientToDish: 'Add',
    dishIngredientsEmpty: "You haven't added any ingredients to this dish yet.",
    dishIngredientsEmptyDrink: "You haven't added any ingredients to this drink yet.",

    // IngredientsScreen
    ingredientsTitle: 'Ingredients',
    ingredientsSubtitle: 'Track stock and alert thresholds for each ingredient.',
    ingredientColumnName: 'Name',
    ingredientColumnSku: 'SKU',
    ingredientColumnStock: 'Stock quantity',
    ingredientColumnThreshold: 'Minimum threshold',
    ingredientColumnUnitCost: 'Unit cost',
    ingredientColumnSupplier: 'Supplier',
    ingredientColumnStatus: 'Status',
    ingredientColumnActions: 'Actions',
    addIngredient: 'Add ingredient',
    editIngredient: 'Edit ingredient',
    deleteIngredient: 'Delete ingredient',
    ingredientStatusOut: 'Out of stock',
    ingredientStatusLow: 'Running low',
    ingredientStatusOk: 'Well stocked',
    ingredientNamePlaceholder: 'Ingredient name',
    ingredientSkuPlaceholder: 'SKU',
    ingredientUnitPlaceholder: 'Unit (kg, liter...)',
    ingredientStockPlaceholder: 'Quantity in stock',
    ingredientThresholdPlaceholder: 'Alert threshold',
    ingredientUnitCostPlaceholder: 'Cost per unit (₪, optional)',
    ingredientSupplierPlaceholder: 'Supplier info (optional)',
    ingredientNameLabel: 'Ingredient name',
    ingredientNameHint: "What do you call this ingredient? Like \"cherry tomatoes\" or \"white flour\" — just how you'd write it on a shopping list.",
    ingredientSkuLabel: 'SKU (internal identifier code)',
    ingredientSkuHint: 'A short code to spot this item quickly. Use one you already have from your supplier, or just make up something easy to remember.',
    ingredientUnitLabel: 'Unit of measure',
    ingredientUnitHint: 'How do you count this? For example kg, liter, unit, or box.',
    ingredientStockLabel: 'Current quantity in stock',
    ingredientStockHint: "How much do you have on hand right now? The system will automatically subtract from this number with every order that comes in.",
    ingredientThresholdLabel: 'Low-stock alert threshold',
    ingredientThresholdHint: "When should we remind you to reorder? Once stock drops below this number, we'll send you an alert so you never run out.",
    ingredientUnitsLabel: 'Additional conversion units (optional)',
    ingredientUnitsHint: 'For example: you buy by the kg, but a recipe is easier to write as "3 units" — define here how much one unit equals in the unit above, and pick it in any recipe.',
    ingredientUnitNamePlaceholder: 'Unit name (e.g. unit)',
    ingredientUnitConversionPlaceholder: 'Equals how much',
    ingredientUnitAdd: '+ Add conversion unit',
    ingredientUnitRemove: 'Remove conversion unit',
    ingredientUnitCostLabel: 'Cost per unit (optional)',
    ingredientUnitCostHint: "How much does one unit cost you? This is what helps us work out how much you're really making on each dish.",
    ingredientSupplierLabel: 'Supplier info (optional)',
    ingredientSupplierHint: "Who do you order this from? Supplier name, phone number, or anything that'll help you remember next time.",
    saveIngredient: 'Save ingredient',
    ingredientImportButton: 'Import from file',
    ingredientImportTitle: 'Import ingredients from a file',
    ingredientImportSubtitle: "Good for entering a lot of ingredients at once — download the template file, fill it in with a spreadsheet app, and upload it back here.",
    ingredientImportDownloadTemplate: 'Download template file',
    ingredientImportChooseFile: 'Choose file',
    ingredientImportEmptyFile: 'The file is empty.',
    ingredientImportMissingColumns: "The required columns (name, SKU, unit) weren't found. Make sure the first row is a header row.",
    ingredientImportMissingRequired: 'Missing name, SKU, or unit',
    ingredientImportInvalidNumber: 'Invalid number (quantity/threshold/cost)',
    ingredientImportSkuExists: 'SKU already exists — will be skipped',
    ingredientImportSkuDuplicateInFile: 'Duplicate SKU within the file — will be skipped',
    ingredientImportRowValid: 'Valid',
    ingredientImportRowNumber: 'Row {row}:',
    ingredientImportSummary: '{valid} valid rows will be imported · {errors} errors · {duplicates} duplicates will be skipped',
    ingredientImportSubmit: 'Import {count} ingredients',
    ingredientImportSuccess: 'Successfully imported {count} ingredients.',
    ingredientImportCloseAfterSuccess: 'Close',
    ingredientCsvHeaderName: 'Name',
    ingredientCsvHeaderSku: 'SKU',
    ingredientCsvHeaderUnit: 'Unit',
    ingredientCsvHeaderStock: 'Quantity in stock',
    ingredientCsvHeaderThreshold: 'Alert threshold',
    ingredientCsvHeaderUnitCost: 'Cost per unit',
    ingredientCsvHeaderSupplier: 'Supplier',
    ingredientImportExampleName: 'Cherry tomatoes',
    ingredientImportExampleSupplier: 'Farmland Produce Ltd.',

    // PurchaseOrdersScreen
    purchaseOrdersTitle: 'Purchase orders',
    purchaseOrdersSubtitle: 'Orders to suppliers and receiving stock.',
    purchaseOrderStatusPending: 'Pending supplier',
    purchaseOrderStatusReceived: 'Received',
    purchaseOrderStatusCancelled: 'Cancelled',
    receivePurchaseOrder: 'Mark received',
    receivingPurchaseOrder: 'Updating…',
    purchaseOrdersEmpty: 'No purchase orders yet.',
    addPurchaseOrder: 'New purchase order',
    purchaseOrderQuantityPlaceholder: 'Quantity',
    savePurchaseOrder: 'Send order',

    // UsersScreen — Users & Roles
    usersTitle: 'Team & permissions',
    usersSubtitle: 'Manage staff members, roles, and system access.',
    staffActive: 'Active',
    staffInactive: 'Inactive',
    editStaffMember: 'Edit',
    saveStaffMember: 'Save',
    usersEmpty: 'No staff members yet.',
    addStaffMember: 'Add staff member',
    staffColumnFirstName: 'First name',
    staffColumnLastName: 'Last name',
    staffColumnRole: 'Role',
    staffColumnEmail: 'Email',
    staffColumnPhone: 'Mobile phone',
    staffColumnStatus: 'Status',
    staffEmailPlaceholder: 'Email address',
    sendInvite: 'Send invite',
    sendingInvite: 'Sending…',
    inviteEmailAlreadyRegistered: 'This email already has a Feedbook account.',
    roleManager: 'Manager',
    roleWaiter: 'Waiter',
    roleKitchen: 'Kitchen',
    rolePermissionsPreview: "What's included in this role",
    roleManagerPerm1: 'Manage menu and categories',
    roleManagerPerm2: 'Manage inventory and purchase orders',
    roleManagerPerm3: 'Manage staff and permissions',
    roleManagerPerm4: 'Edit restaurant details',
    roleWaiterPerm1: 'View the menu',
    roleWaiterPerm2: 'Take orders from the app',
    roleKitchenPerm1: 'View the kitchen queue',
    roleKitchenPerm2: 'Update dish preparation status',

    // AppHeader
    addRestaurant: '+ Add restaurant',

    // WizardStepper
    stepRestaurantDetails: 'Restaurant Details',
    stepKosher: 'Kosher Status',
    stepRestaurantSetup: 'Restaurant Setup',
    stepMenu: 'Menu',
    stepSeating: 'Seating',
    stepReview: 'Review & Agreement',
  },
} as const;

export type TranslationKey = keyof (typeof translations)['he'];

// Compile-time guarantee that he and en declare exactly the same keys. This
// is exactly the bug class that caused the original language-inconsistency
// report: a key present in one language's object but not the other used to
// silently render `undefined` at runtime instead of failing the build.
type HeKeys = keyof (typeof translations)['he'];
type EnKeys = keyof (typeof translations)['en'];
type MissingInEn = Exclude<HeKeys, EnKeys>;
type ExtraInEn = Exclude<EnKeys, HeKeys>;
const _assertNoMissingInEn: [MissingInEn] extends [never] ? true : ['keys missing from en:', MissingInEn] = true;
const _assertNoExtraInEn: [ExtraInEn] extends [never] ? true : ['extra keys in en not in he:', ExtraInEn] = true;
void _assertNoMissingInEn;
void _assertNoExtraInEn;

export default translations;
