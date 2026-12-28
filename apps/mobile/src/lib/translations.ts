export type Lang = 'he' | 'en';

// Mirrors apps/web/src/lib/translations.ts's own shape and convention (flat
// keys, he/en blocks) — same requirement applies here per the diner-app
// owner's explicit request: every screen must be available in English too,
// by user choice, not just the Web Admin side. Kosher terminology below is
// not free translation — "Kosher Certified" / "Not Kosher Certified" and the
// certificate disclaimer wording are the exact mandated English strings from
// Content Guidelines §3 and §7.2א, not a paraphrase.
const translations = {
  he: {
    // Shared
    back: 'חזרה',
    cancel: 'ביטול',
    continueLabel: 'המשך',
    gotIt: 'הבנתי',
    loadingEllipsis: 'טוען…',
    savingEllipsis: 'שומר…',
    or: 'או',
    tableLabel: 'שולחן',

    // Header menu (⋮)
    restaurantDetailsMenuItem: 'עיינו בפרטי המסעדה',
    testDisconnectSessionMenuItem: 'ניתוק מהסשן (בדיקות)',
    languageMenuItem: 'שפה',
    currencyMenuItem: 'מטבע',
    comingSoon: 'בקרוב',
    chooseLanguageTitle: 'בחירת שפה',
    closeMenu: 'סגירה',

    // M-01 Splash
    splashTagline: 'טוען את המבצעים הטובים ביותר',

    // M-02 Sign-in
    oauthGenericError: 'לא הצלחנו להתחיל את ההתחברות. נסו שוב.',
    connectingEllipsis: 'מתחברים…',
    continueWithGoogle: 'המשך עם Google',
    continueWithFacebook: 'המשך עם Facebook',
    continueWithEmail: 'התחברות באמצעות אימייל',
    createYourAccount: 'יצירת חשבון שלכם',
    termsAgreement: 'בהתחברות וביצירת חשבון אתם מסכימים לתנאי השימוש ולהצהרת הפרטיות שלנו.',
    signInIncompleteTitle: 'ההתחברות לא הושלמה',

    // M-03 Email auth
    signIn: 'התחברות',
    createProfile: 'יצירת פרופיל',
    createAccountTab: 'יצירת חשבון',
    emailAuthSignInTitle: 'התחברו לחשבון שלכם',
    emailAuthSignInSubtitle: 'הזינו את כתובת האימייל והסיסמה שלכם כדי להתחבר.',
    emailAuthSignUpTitle: 'צרו את החשבון שלכם',
    emailAuthSignUpSubtitle: 'נשתמש בפרטים האלו כדי לפתוח לכם חשבון חדש ב-Feedbook.',
    emailAddress: 'כתובת אימייל',
    emailInvalid: 'כתובת האימייל אינה תקינה',
    password: 'סיסמה',
    showPassword: 'הצג סיסמה',
    hidePassword: 'הסתר סיסמה',
    passwordTooShort: 'הסיסמה חייבת להכיל לפחות 6 תווים',
    busyEllipsis: 'רגע…',
    signInFailedTitle: 'ההתחברות לא הצליחה',
    createProfileFailedTitle: 'יצירת הפרופיל לא הצליחה',
    forgotPassword: 'לא מצליחים להתחבר?',

    // M-03 Forgot/reset password
    forgotPasswordTitle: 'לא מצליחים להתחבר?',
    forgotPasswordSubtitle: 'הזינו את כתובת האימייל שלכם, ונשלח לכם קוד שיחזיר אתכם לחשבון.',
    sendResetCode: 'שליחת קוד',
    sendingEllipsis: 'שולח…',
    sendResetCodeFailedTitle: 'שליחת הקוד לא הצליחה',
    resetCodeSentMessage: 'שלחנו קוד בן 6 ספרות לכתובת האימייל שלכם.',
    enterResetCodeTitle: 'חזרה לחשבון',
    codeVerificationFailedTitle: 'אימות הקוד לא הצליח',
    resetCode: 'קוד איפוס',
    resetCodeInvalid: 'הקוד חייב להכיל 6 ספרות',
    setNewPasswordTitle: 'קביעת סיסמה חדשה',
    setNewPasswordSubtitle: 'בחרו סיסמה חדשה לחשבון שלכם.',
    newPassword: 'סיסמה חדשה',
    confirmNewPassword: 'אימות סיסמה חדשה',
    passwordsDontMatch: 'הסיסמאות אינן תואמות',
    updatePassword: 'עדכון סיסמה',
    resetPasswordFailedTitle: 'איפוס הסיסמה לא הצליח',
    didntGetCode: 'לא קיבלתם קוד? שליחה חזרה',
    backToSignIn: 'חזרה להתחברות',

    // M-04 Profile
    pastOrders: 'הזמנות עבר',
    myReviews: 'חוות דעת שכתבתי',
    myFavorites: 'מנות שאהבתי',
    recentlyViewed: 'נצפו לאחרונה',
    myLists: 'רשימות',
    myCouponCode: 'קוד קופון שלי',
    giftCards: 'כרטיסי גיפט קארד',
    settingsSectionTitle: 'הגדרות',
    helpAndSupport: 'סיוע ושירות לקוחות',
    shareApp: 'שתף',
    leaveAppFeedback: 'השאירו משוב על האפליקציה',
    defaultDinerName: 'סועד/ת',
    activateQrScanner: 'סורק QR',
    editProfile: 'עריכת פרופיל',
    changePassword: 'שינוי סיסמה',
    // Biometric/device-PIN gate shown before entering set-new-password.tsx
    // (2026-11-15, explicit request) — see profile.tsx's own comment.
    changePasswordAuthPrompt: 'אמתו את זהותכם כדי להמשיך לשינוי הסיסמה',
    // Biometric/device-PIN gate shown before confirm-card-payment actually
    // fires (2026-12-08, explicit user request) — same pattern as
    // changePasswordAuthPrompt above, see bill-summary.tsx's own
    // handlePayButtonPress for the full reasoning.
    paymentAuthPrompt: 'אמתו את זהותכם כדי להשלים את התשלום',
    // Real feature (2026-11-30, explicit user request) — see
    // user_profiles.gender's own migration comment for why a self-reported
    // field, not OAuth, is the source. Shown once right after a brand-new
    // profile row is seeded (profile.tsx's own "no row yet" branch, which
    // covers every sign-up path — email, Google, Facebook — identically),
    // skippable, and re-openable any time after from the same settings row.
    genderFieldLabel: 'מגדר',
    genderPromptTitle: 'איך לפנות אליך?',
    genderPromptMessage: 'כדי שהודעות אישיות באפליקציה ינוסחו נכון, ספר/י לנו איך לפנות אליך. אפשר גם לדלג ולהשלים זאת מאוחר יותר כאן בפרופיל.',
    genderMaleOption: 'זכר',
    genderFemaleOption: 'נקבה',
    genderUnspecifiedOption: 'לא צוין',
    displayName: 'שם תצוגה',
    save: 'שמירה',
    signOut: 'התנתקות',
    feedstarsLevel: 'Feedstars · רמה 1',
    signOutConfirmTitle: 'האם אתם בטוחים שרוצים לצאת מהמערכת?',
    signOutConfirmMessage:
      'התנתקות תוביל להסתרת כל המידע האישי שלכם באופן זמני, בכדי לראות אותו שוב, פשוט התחברו חזרה לחשבונכם.',

    // Order history + review verification gate (2026-12-09, explicit user
    // request) — "הזמנות עבר" tile destination, and the mail icon's
    // payment_completed link, both land here. See order-history.tsx and
    // ReviewVerificationModal.tsx.
    pastOrdersEmpty: 'עדיין אין לכם הזמנות קודמות.',
    writeReviewButton: 'כתבו חוות דעת',
    reviewAlreadySubmittedBadge: 'חוות דעת נכתבה',
    reviewVerificationTitle: 'אימות חשבון לכתיבת חוות דעת',
    reviewVerificationAccountLabel: 'מספר חשבון',
    reviewVerificationCodeLabel: 'קוד סודי',
    // Biometric/device-PIN gate shown before revealing the secret code
    // field below — same pattern as changePasswordAuthPrompt/
    // paymentAuthPrompt above, see ReviewVerificationModal.tsx.
    reviewVerificationRevealPrompt: 'אמתו את זהותכם כדי לחשוף את הקוד הסודי',
    reviewVerificationMismatchTitle: 'האימות נכשל',
    reviewVerificationMismatch: 'הפרטים שהוזנו אינם תואמים לחשבון מההזמנה הזו. נסו שוב.',
    reviewVerificationSubmit: 'דרגו את המנה שלכם',
    // Replaces the inert trailing sentence that used to be baked into the
    // payment_completed notification body (confirm-card-payment/confirm-
    // cash-payment) — now a real link, same text, pointing at order-history.
    reviewInviteLink: 'אנו נשמח לשמוע איך הייתה החוויה שלכם',
    writeReviewTitle: 'כתיבת חוות דעת',
    writeReviewComingSoon: 'מסך כתיבת חוות הדעת ייבנה כאן בקרוב.',

    // M-06 QR scan
    invalidQrScanned: 'קוד ה-QR שנסרק אינו שייך ל-Feedbook. ודאו שאתם סורקים את הקוד שעל השולחן.',
    cameraPermissionMessage: 'כדי לסרוק את קוד ה-QR של השולחן, Feedbook צריכה גישה למצלמה.',
    grantCameraAccess: 'אישור גישה למצלמה',
    scanQrTitle: 'סריקת קוד QR',
    scanQrInstruction: 'סרקו את קוד ה-QR כדי להשתמש ב-Feedbook',
    scanFailedTitle: 'הסריקה לא הצליחה',
    tryAgain: 'ניסיון נוסף',
    qrSessionExpired: 'החיבור לחשבון פג. התחברו שוב ונסו לסרוק את הקוד פעם נוספת.',
    tableNotActive: 'השולחן הזה אינו פעיל כרגע. פנו לצוות המסעדה לקבלת עזרה.',
    barNotActive: 'הבר סגור כרגע. בדקו את שעות הפעילות ונסו שוב מאוחר יותר.',
    // Scan-flow specific (2026-11-02) — distinct from barNotActive above,
    // which MenuBrowser.tsx's place-order error still uses as a plain
    // inline cart message ("can't order more right now"), a different
    // context than "can't scan in right now" below (shown inside the
    // friendly closed-modal, with today's hours appended after it).
    barClosedScanMessage: 'אפשר לחזור ולסרוק כשהבר פתוח.',
    // A THIRD distinct context for the same underlying bar_is_active===false
    // state (2026-11-04, user correction): barNotActive above is a reactive
    // rejection after a failed order attempt ("can't order more right
    // now, try later") — wrong tone for a diner who's already seated at the
    // bar and sees this proactively, before trying anything, usually because
    // the bar itself is winding down for the day/closing its register, not
    // because they did something wrong. No "try again later" (they're not
    // going anywhere), no hours lookup (irrelevant mid-visit) — just a warm
    // "we're done taking orders, thanks for coming, go settle up" note.
    // Trimmed down to just this one sentence (2026-11-04, user call: every
    // self-checkout instruction tried so far — staff, then the account tab,
    // even the softened "no need to rush" version — still read as the
    // restaurant trying to move the diner along; simplest fix is not
    // explaining anything, just the warm thank-you). Shown bold + slightly
    // larger (AvailabilityNoticeBanner's `emphasize`), not a plain line
    // the way kitchenClosedMessage/barNoFoodDishesMessage stay.
    barClosingNoticeMessage: 'הבר סיים לקבל הזמנות להיום — תודה שהייתם איתנו!',
    // Real gap found live (2026-11-10): a regular table had no notice at
    // all once the restaurant's own hours fully closed, and could still
    // place a drink order — this is NOT kitchenClosedMessage (which only
    // narrows food out, drinks stay orderable past it by design, see
    // kitchen_closing_cutoff.sql); here nothing is orderable at all.
    // Shortened (2026-11-10, user correction) to mirror
    // barClosingNoticeMessage's own exact lesson one line up — an explicit
    // "you can close your account and pay" instruction read as the
    // restaurant trying to move the diner along, same mistake that message
    // already went through and fixed on 2026-11-04 (see its own comment).
    // Just the warm thank-you, nothing else.
    restaurantClosedOrderingBlockedMessage: 'המסעדה סגורה כעת — תודה שהייתם איתנו!',
    // Shown in the menu content area itself (not the bottom banner) once the
    // restaurant's closed — replaces the category grid/dish list entirely
    // (2026-11-10, user correction: dimming the tabs alone left the content
    // underneath fully visible and browsable).
    restaurantClosedMenuEmptyState: 'אין תפריט להצגה כרגע.',
    // Title added 2026-11-03 (friendly 'info' tone, same treatment as
    // restaurantClosedTitle/barClosedTitle) — message body kept exactly as
    // it was before (user's explicit call), even though it now repeats
    // "אינו בשימוש" with the title.
    tableArchivedTitle: 'השולחן אינו בשימוש',
    tableArchived: 'השולחן הזה אינו בשימוש יותר. פנו לצוות המסעדה לקבלת עזרה.',
    // Shortened 2026-11-02 — the hours themselves now follow right after
    // this sentence (buildScanFailureMessage), so repeating "check the
    // hours" here was redundant.
    restaurantClosedTitle: 'המסעדה סגורה כרגע',
    barClosedTitle: 'הבר סגור כרגע',
    todayHoursPrefix: 'שעות הפעילות היום:',
    closedTodayMessage: 'סגורים היום.',
    restaurantNotActive: 'אפשר לחזור ולסרוק כשהמסעדה פתוחה.',
    invalidQrCode: 'קוד ה-QR לא תקין. ודאו שאתם סורקים את הקוד שעל השולחן ונסו שוב.',
    openingTable: 'פותחים את השולחן…',
    openTableFailedTitle: 'לא הצלחנו לפתוח את השולחן',

    // M-07 Add participants
    sessionExpiredMessage: 'החיבור לחשבון פג. התחברו שוב ונסו פעם נוספת.',
    joinFailedMessage: 'לא הצלחנו לצרף אתכם לשולחן. ודאו שהחיבור לאינטרנט תקין ונסו שוב.',
    addFriendsTitle: 'הוספת חברים לשולחן',
    contactsConsentBody:
      'כדי להציע לכם רק חברים שגם להם מותקנת Feedbook, נבקש גישה לאנשי הקשר במכשיר שלכם. אנחנו לא שומרים ולא משתפים את הרשימה עם אף אחד — היא משמשת רק לזיהוי החברים שלכם באפליקציה.',
    allowContactsAccess: 'הוסיפו חברים לשולחן',
    continueWithoutContacts: 'מעבר לתפריט',
    searchPlaceholder: 'חיפוש...',
    stepChooseSeat: 'בחרו מקום ישיבה',
    stepAddParticipants: 'הוספת משתתפים',
    noContactsYet: 'עדיין אין דרך להציג אילו מאנשי הקשר שלכם משתמשים ב-Feedbook — התכונה הזו תושלם בהמשך.',
    noSearchResults: 'לא נמצאו אנשי קשר תואמים לחיפוש.',
    noName: 'ללא שם',
    finishAddParticipants: 'מעבר לתפריטים',
    joinFailedTitle: 'לא הצלחנו להצטרף',

    // Table session
    joinedTableTitle: 'הצטרפתם לשולחן!',
    tableAccountNumber: 'מספר חשבון השולחן',
    subAccountNumber: 'מספר חשבון-המשנה שלכם',
    menuComingSoon: 'עיון בתפריט והזמנה יהיו זמינים כאן בקרוב.',
    continueToMenu: 'המשך לתפריט',

    // Ordering tab bar
    menuTabLabel: 'תפריטים',
    ordersTabLabel: 'הזמנות',
    accountTabLabel: 'ניהול חשבון',
    accountComingSoon: 'ניהול חשבון וחלוקת תשלום יהיו זמינים כאן בקרוב.',

    // Menu tab — category browsing (Stage 5, 2026-09-14)
    menuSectionFood: 'מנות',
    menuSectionDrink: 'שתייה',
    menuCategoryEmpty: 'אין עדיין מנות בקטגוריה הזו.',

    // Filter/sort bar (2026-10-01, per explicit request + mockup
    // 7.1.1.2-Meats menus filter.JPG) — replaces the food/drink section
    // toggle once inside a specific category's dish list, where that
    // section choice no longer applies.
    dishFilterButton: 'סינון',
    dishSortButton: 'מיון',
    dishSortSheetTitle: 'מיון לפי',
    dishSortPopularity: 'ביקוש גבוה היום',
    dishSortRatingHigh: 'דירוג גבוה לנמוך',
    dishSortPriceAsc: 'מחיר: נמוך לגבוה',
    dishSortPriceDesc: 'מחיר: גבוה לנמוך',
    dishSortFeedstars: 'מועדפי Feedstars',
    dishFilterReset: 'איפוס',
    dishFilterClose: 'סגירה',
    dishFilterBudgetSection: 'התקציב שלכם (למנה)',
    dishFilterStarsSection: 'דירוג כוכבים',
    dishFilterGuestRatingSection: 'דירוג האורחים',
    dishFilterAllergensSection: 'ללא אלרגנים (הסתרת מנות עם)',
    dishFilterAvailabilitySection: 'זמינות',
    dishFilterAvailableOnly: 'הצג רק מנות זמינות',
    dishFilterNoRating: 'ללא דירוג',
    dishFilterStars: '{count} כוכבים',
    dishFilterGuestRating5: 'בסדר +5',
    dishFilterGuestRating6: 'נחמד +6',
    dishFilterGuestRating7: 'טוב +7',
    dishFilterGuestRating8: 'טוב מאוד +8',
    dishFilterGuestRating9: 'מעולה +9',
    dishFilterShowResults: 'הצג תוצאות',
    dishFilterResultsCount: '{filtered} מתוך {total} מנות',
    dishFilterNoMatches: 'אין מנות התואמות לסינון שנבחר.',
    menuSeeAllInCategory: 'ראו את כל המנות בקטגוריה',
    dishBadgeSpecialValue: 'משתלם במיוחד',
    dishReviewCountLabel: '{count} חוות דעת',
    dishFeedstarsBadge: 'Feedstars',
    dishOrderNowButton: 'הזמינו',
    dishOrdersTodayLabel: '{count} סועדים הזמינו היום',
    dishOrdersTodaySingularLabel: 'סועד אחד הזמין היום',
    dishOrdersTodayWithLastLabel: '{count} סועדים הזמינו היום (הזמנה אחרונה לפני {time})',
    dishOrdersTodayWithLastSingularLabel: 'סועד אחד הזמין היום (הזמנה אחרונה לפני {time})',
    dishPresencePluralLabel: '{count} סועדים צופים כעת',
    dishPresenceSingularLabel: 'סועד צופה במנה כעת',
    dishMinutesAgo: "{minutes} דק'",
    dishHoursAgo: "{hours} שע'",
    dishHighDemandBadge: 'ביקוש גבוה',
    dishAlmostOutBadge: 'כמעט אזל',
    dishSoldOutButton: 'אזל',
    dishUnavailableBadge: 'לא זמין',
    dishDiscountSavedBadge: 'חסכו {percent}%',
    dishDiscountSavedApproxBadge: 'חסכו כ-{percent}%',
    dishVatIncludedLabel: 'המחיר כולל מע"מ בשיעור {percent}%',
    dishMissingIngredientsNotePrefix: 'לתשומת לבכם:',
    dishMissingIngredientsNoteBody: 'המנה תוגש ללא {ingredients}, שאינם זמינים כרגע.',
    dishPriceFrom: 'החל מ-',
    dishPriceLabel: 'מחיר:',
    dishRatingHiddenNoReviews: 'עדיין אין דירוגים',
    categoryReviewsLabel: 'חוות דעת מאומתות',
    ratingTierExceptional: 'מעולה',
    ratingTierExcellent: 'מעולה',
    ratingTierVeryGood: 'טוב מאוד',
    ratingTierGood: 'טוב',
    ratingTierFair: 'סביר',
    addToOrderButton: 'הוסיפו להזמנה',
    // Shown instead of addToOrderButton only when DishDetailModal was
    // opened to edit an existing cart line (2026-10-11, user request).
    updateOrderItemButton: 'עדכון המנה',
    dishSizeSectionTitle: 'גודל הגשה',
    // Bottle and draft get genuinely different phrasing, not just a swapped
    // noun (2026-09-29, per explicit correction): a bottle is never "poured"
    // (מזיגה) — it's simply served as one. Each variant's own prefix/bold/
    // suffix keeps the bold segment exactly the full attached word (e.g.
    // "מהחבית" = מ+ה+חבית as one fused unit, not just the root "חבית") —
    // "בחרו גודל מזיגה " + **מהחבית** + " עבור ויינשטפן".
    dishServingSizeTitlePrefixDraft: 'בחרו גודל מזיגה ',
    dishServingSizeTitleBoldDraft: 'מהחבית',
    dishServingSizeTitleSuffixDraft: ' עבור {option}',
    dishServingSizeTitlePrefixBottle: 'בחרו גודל ',
    dishServingSizeTitleBoldBottle: 'בקבוק',
    dishServingSizeTitleSuffixBottle: ' עבור {option}',
    dishServingContainerSectionTitle: 'בחרו סוג הגשה עבור {option}',
    dishServingContainerBottleLabel: 'בקבוק',
    dishServingContainerDraftLabel: 'חבית',
    dishServingResolvedPrefix: '{option}: מוגש ',
    dishServingResolvedBoldDraft: 'מהחבית',
    dishServingResolvedBoldBottle: 'כבקבוק',
    dishServingResolvedSuffix: ' ({size})',
    dishModifierRequiredLabel: 'חובה לבחור',
    dishModifierOptionalLabel: 'ניתן לבחור',
    dishAddonPickOneOnly: 'ניתן לבחור תוספת אחת בלבד',
    dishAddonPickMultiple: 'ניתן לבחור יותר מתוספת אחת',
    dishDescriptionTitle: 'תיאור',
    dishDescriptionEmpty: 'אין תיאור למנה זו.',
    dishReviewsPositiveSummary: 'ל-{count} אורחים הייתה חוויה נהדרת עם המנה הזו',
    verifiedDinerFallbackLabel: 'סועד מאומת',

    // Cart review (AFD screen 3 — "סל הזמנה פעילה")
    cartTitle: 'פרטי ההזמנה שלכם',
    // Short label for the cart-summary bar only (2026-10-11, user request) —
    // cartTitle stays the modal's own heading; this bar needed a shorter
    // "ההזמנה שלכם" rather than repeating "סל".
    cartBarLabel: 'ההזמנה שלכם',
    // Orderer-details section (2026-10-11, user request, mockup
    // 7.1.5-MyOrder Part2.JPG) — "הזמנה עבור: [name]".
    orderedByLabel: 'הזמנה עבור:',
    // Same reviewVerificationCode field AccountScreen's strip shows as
    // "קוד חשבון" — relabeled here to match this screen's own mockup
    // wording exactly.
    cartOrderSecretCodeLabel: 'קוד סודי',
    // Special-request feature (2026-10-11, user request) — one free-text
    // note for the whole order, triggered right below the itemized dish
    // list in CartModal.
    addSpecialRequestLabel: 'הוסיפו בקשה מיוחדת',
    specialRequestModalTitle: 'בקשה מיוחדת',
    specialRequestPlaceholder: 'לדוגמה: בלי בצל, רגיש לבוטנים...',
    cartEmpty: 'עדיין לא הוספתם מנות להזמנה.',
    cartItemRemove: 'הסרה',
    // M-05 escape-route confirmation before removing a cart line (2026-10-11,
    // user request) — ConfirmModal reused, cartItemRemove/back as its two
    // action labels.
    cartRemoveItemConfirmTitle: 'הסרת מנה מההזמנה',
    cartRemoveItemConfirmMessage: 'המנה תוסר מההזמנה שלכם. לא ניתן לשחזר פעולה זו.',
    cartTotalLabel: 'סה"כ',
    cartBackToMenu: 'המשך לעיין בתפריט',
    placeOrderButton: 'שליחה למטבח',
    placeOrderBusy: 'שולח את ההזמנה...',
    placeOrderFailedTitle: 'לא הצלחנו לשלוח את ההזמנה',
    placeOrderFailedMessage: 'משהו השתבש בשליחת ההזמנה. נסו שוב בעוד רגע.',
    missingRequiredModifierMessage: 'יש לבחור אפשרות בכל קבוצת תוספות חובה לפני ההוספה להזמנה.',
    missingRequiredSizeMessage: 'יש לבחור גודל הגשה לפני ההוספה להזמנה.',
    missingRequiredServingVariantMessage: 'יש לבחור פורמט הגשה (בקבוק/חבית) לתוספת שנבחרה לפני ההוספה להזמנה.',
    insufficientStockMessage: 'אחד או יותר מהמרכיבים הנדרשים אזל מהמלאי כרגע.',
    dishNotAvailableMessage: 'המנה שבחרתם אינה זמינה יותר.',
    kitchenClosedMessage: 'המטבח סגור כעת — ניתן להזמין שתייה בלבד.',
    // Bar's own curated menu (dishes.bar_orderable) ended up with zero food
    // dishes in it (2026-11-04) — not a time-based closure like the two
    // above, a menu-configuration state, but shown with the exact same
    // bottom-banner treatment (per explicit request: "רלוונטי לכל סוגי
    // ההודעות שאני מדבר עליהן כאן").
    // Reworded (2026-11-04, user correction): "כרגע" ("right now") wrongly
    // implied a temporary state that might change soon, like the kitchen/
    // bar's own time-based closures above — this is a fixed menu decision
    // (dishes.bar_orderable), not a "currently" anything, so the wording
    // states it as a plain fact about what the bar's menu contains instead.
    barNoFoodDishesMessage: 'תפריט הבר כולל שתייה בלבד — אין בו מנות להזמנה.',
    orderPlacedTitle: 'ההזמנה נשלחה למטבח!',

    // Orders tab — live status tracker (Stage 5, 2026-09-14)
    ordersEmpty: 'עדיין לא הזמנתם מנות בביקור הזה.',
    orderStatusReceived: 'התקבלה',
    orderStatusPreparing: 'בהכנה',
    orderStatusReady: 'מוכנה',
    orderStatusServed: 'הוגשה',
    orderBarTicketLabel: 'מספר הזמנה',
    modifyItemButton: 'בצעו שינויים',
    cancelItemButton: 'ביטול הזמנה',
    editWindowExpiredMessage: 'חלון השינויים/הביטול (5 דקות מרגע ההזמנה) חלף.',
    itemAlreadyReadyMessage: 'אי אפשר יותר לשנות מנה שכבר בהכנה מתקדמת או שהוגשה.',
    orderCancelledLabel: 'ההזמנה שלכם מבוטלת',
    orderEstimatedPrepTimeLabel: 'זמן הכנה משוער:',
    orderEstimatedPrepTimeValue: 'כ-{minutes} דק׳',
    orderGreetingLabel: 'תודה {name}!',
    orderEditPolicyBullet: 'תוכלו לבצע שינויים או לבטל את ההזמנה אונליין, מרגע ביצוע ההזמנה ולא יאוחר מ-{minutes} דקות אחריה',
    orderEditWindowPassedNote: 'חלון הזמן לביצוע שינויים או ביטול (עד {minutes} דקות מרגע ההזמנה) כבר חלף.',

    // Cancellation reason modal (2026-09-19) — shown before a cancel request
    // is actually sent, per the diner-app owner's explicit request.
    cancelReasonTitle: 'מהי הסיבה לביטול?',
    cancelReasonOption1: 'התחרטתי לגבי ההזמנה',
    cancelReasonOption2: 'טעות בהזמנה',
    cancelReasonOption3: 'זמן ההמתנה ארוך מדי',
    cancelReasonOption4: 'צריך/ה לעזוב',
    cancelReasonOther: 'אחר',
    cancelReasonOtherPlaceholder: 'פרטו כאן...',
    cancelReasonBackButton: 'חזור',
    cancelReasonContinueButton: 'המשך',

    // Order alerts bell (2026-09-19) — order placed / cancelled notifications
    notificationsTitle: 'ההתראות שלכם',
    notificationsEmpty: 'אין התראות חדשות.',

    // Mail icon — account/promo messages, including the open-visit reminder
    mailTitle: 'ההודעות שלכם',
    mailEmpty: 'אין הודעות חדשות.',
    // Shared by both the mail and bell dropdowns (2026-12-13, explicit user
    // request) — bulk "mark all as read" button shown in each panel's
    // header once that panel has something unread.
    markAllAsRead: 'סמן הכל כנקרא',
    openSessionReminderPrefix: 'יש לכם ביקור פעיל במסעדת ',
    openSessionReminderMiddle: ', שולחן ',
    openSessionReminderSuffix: ', שעדיין לא נסגר. ',
    returnToSessionLink: 'התחברו לחשבון שלכם',
    callWaiterButton: 'הזמינו שירות',
    callWaiterConfirmTitle: 'הקריאה נשלחה!',
    callWaiterConfirmMessage: 'צוות המסעדה קיבל את הפנייה ויגיע אליכם בהקדם.',
    callWaiterConfirmPromptTitle: 'לקרוא למלצר?',
    callWaiterConfirmPromptMessage: 'הקריאה תשלח התראה מיידית לצוות המסעדה לגשת אליכם. ודאו שאתם אכן זקוקים לעזרה לפני שתמשיכו.',
    callWaiterFailedMessage: 'לא הצלחנו לשלוח את הקריאה למלצר. נסו שוב.',

    // Account tab — table/personal account summary strip (2026-09-13 redesign:
    // one consolidated row, explanations moved into an info modal)
    yourTableNumberLabel: 'מספר השולחן שלכם',
    personalAccountNumberLabel: 'מספר חשבון אישי',
    personalAccountNumberExplanation:
      'דרך המספר הזה האפליקציה יודעת לשייך את כל ההזמנות שביצעתם, מתוך החשבון הכללי של השולחן.',
    lockedReviewCodeLabel: 'קוד חשבון נעול',
    lockedReviewCodeExplanation:
      'קוד בן 4 ספרות לאימות בעת כתיבת חוות דעת למנות שהזמנתם — יחד עם מספר החשבון האישי שלכם.',
    accountStripTableLabel: 'מספר שולחן',
    accountStripNameLabel: 'שם סועד',
    accountStripGeneralLabel: 'חשבון כללי',
    accountStripPersonalLabel: 'חשבון אישי',
    accountStripCodeLabel: 'קוד חשבון',
    accountInfoModalTitle: 'מה כל מספר אומר?',
    accountInfoTableExplanation: 'מספר השולחן הפיזי שבו אתם יושבים.',
    accountInfoGeneralExplanation:
      'מספר חשבון בן 6 ספרות המשותף לכל השולחן — מתחלף בכל ביקור חדש.',
    closeModal: 'סגירה',
    accountManagerLabel: 'מנהל/ת חשבון',
    addParticipantButton: 'הוספת משתתף',
    generalAccountTab: 'חשבון כללי',
    personalAccountTab: 'חשבון אישי',
    accountColumnDescription: 'תיאור',
    accountColumnQuantity: 'כמות',
    accountColumnUnitPrice: "מחיר ליח'",
    accountColumnTotalPrice: 'מחיר כללי',
    accountTotalLabel: 'סך עלות',
    // Shown above "סגרו חשבון"/"בקשו חשבון", mirrored opposite the
    // call-waiter trigger, only on "חשבון כללי" (2026-11-30, explicit user
    // request) — the whole table's own combined total, extracted off the
    // button itself so it never reads as "the amount I'm about to pay" (see
    // AccountScreen.tsx's own myPayableAmount comment).
    accountGeneralTotalLabel: 'סה"כ חשבון כללי',
    requestBillButton: 'סגרו חשבון',
    endVisitButton: 'סיימו ביקור',
    // Plain, unconditional line, no tooltip/bubble (2026-10-19, user
    // request, final form after several earlier iterations).
    endVisitFreeTooltip: 'אתם יכולים לסיים את הביקור מתי שנוח לכם.',
    // Bill summary screen (2026-11-08, temporary stand-in for Stage 6's
    // real payment flow — see bill-summary.tsx's own top comment): shown
    // when "סגרו חשבון" is tapped with a real balance outstanding, replacing
    // the earlier plain "coming soon" modal with a real pre-payment review
    // screen, per the real mockup supplied for it.
    billSummaryAddFriendCaption: 'הוסיפו חברים לחשבון האישי',
    // "הוספת חבר לחשבון האישי" picker (2026-11-15, real feature) — opened
    // from the carousel's own "+" on this screen specifically (see
    // ParticipantsRow's onAddPress comment).
    addAccountMembersTitle: 'הוספת חברים לחשבון האישי',
    addAccountMembersInstruction: 'בחרו את מי מהחברים בשולחן תרצו להוסיף לחשבון שלכם. ההוספה תישלח כבקשה — היא תיכנס לתוקף רק אחרי שהחבר יאשר אותה בעצמו.',
    addAccountMembersPendingLabel: 'ממתין לאישור',
    // Real consent flow (2026-11-17, explicit request) — shown on the diner
    // being paid for's own account-management screen.
    billedToSomeoneElseButton: 'חבר משלם על החשבון שלכם',
    billingLinkCancelButton: 'לבטל ולשלם בעצמי',
    billingLinkCancelFailedTitle: 'לא הצלחנו לבטל',
    billingLinkCancelFailedMessage: 'משהו השתבש בביטול ההסדר. נסו שוב בעוד רגע.',
    // Real-time approval request (2026-11-17, explicit request) — shown
    // globally, on any screen, the moment someone asks to add this diner.
    personalAccountLinkRequestTitle: 'בקשה להוספה לחשבון אישי',
    // Real fix (2026-11-30, explicit user request): was written in second-
    // person PLURAL ("אתכם"/"שלהם"/"עבורכם") even though this message is
    // shown to exactly one recipient at a time (GlobalBillingLinkListener's
    // own per-participant modal) — switched to singular, addressing the
    // reader as one person (masculine default, same convention as every
    // other second-person copy in this app — see project memory on
    // addressing the user בלשון זכר). The sender's own gender stays dynamic
    // via the existing slash notation ("מבקש/ת"), extended consistently to
    // "שלו/ה" and "ישלם/תשלם" below, since that's real per-sender data, not
    // a stand-in for the reader.
    // Superseded for Hebrew (2026-11-30) by buildPersonalAccountLinkRequestMessageHe
    // in GlobalBillingLinkListener.tsx, which uses the new user_profiles.gender
    // field to address both people by their real gender when it's known,
    // falling back to this exact wording otherwise. Kept here (unused by the
    // 'he' render path now) only so this key stays valid for TranslationKey —
    // the English value right below is still live, since English's singular
    // "they" needs no gendering.
    personalAccountLinkRequestMessage: '{name} מבקש/ת להוסיף אותך לחשבון האישי שלו/ה, כך שהוא/היא ישלם/תשלם עבורך (או שתתחלק איתו/ה שווה בשווה). לאשר?',
    personalAccountLinkApproveButton: 'אשר',
    personalAccountLinkDeclineButton: 'סרב',
    personalAccountLinkRequestFailedTitle: 'לא הצלחנו לעדכן',
    personalAccountLinkRequestFailedMessage: 'משהו השתבש. נסו שוב בעוד רגע.',
    // Global "someone else just paid for you" confirmation (2026-11-17,
    // explicit request) — mirrors billSummaryPaymentDoneMessage's own
    // wording, shown on any screen instead of only on bill-summary.tsx.
    paidByFriendDoneMessage: 'חשבונכם שולם ונסגר. אנו נשמח לשמוע איך הייתה החוויה שלכם.',
    addAccountMembersEmpty: 'אין כרגע חברים נוספים בשולחן להוספה.',
    addAccountMembersSelectAll: 'בחרו את כולם',
    addAccountMembersConfirm: 'אישור',
    addAccountMembersFailedTitle: 'לא הצלחנו להוסיף',
    addAccountMembersFailedMessage: 'משהו השתבש בהוספת החברים לחשבון. נסו שוב בעוד רגע.',
    // "Joining someone already linked to a personal account" (2026-12-08,
    // explicit user request) — the picker used to hide these candidates
    // entirely; shown now, with this note naming who they're already
    // linked to, in their own section with a dedicated tap target (not a
    // checkbox) that starts the merge-request flow below.
    addAccountMembersAlreadyLinkedLabel: 'כבר {linkedVerb} לחשבון של {name}',
    // Real bug found live (2026-12-13, explicit user report): tapping the
    // OWNER of an existing group directly (not one of their dependents)
    // used to look like a free target entirely — this label/dialog variant
    // covers that direction too, naming the owner's existing dependent
    // instead of an owner (the tapped person already IS the owner here).
    addAccountMembersAlreadyLinkedLabelOwner: 'כבר {managesVerb} חשבון משותף עם {name}',
    // "No group merging, ever" (2026-12-13, explicit user request — replaces
    // the earlier "propose a merge" flow and its 5 translation keys
    // entirely). Tapping an already-linked-elsewhere candidate always
    // blocks outright now, with one of two tailored messages — never an
    // option to continue/merge. {linkedVerb}/{managesVerb} resolve the real
    // gender of the specific person they name, same convention as every
    // other gendered message in this feature family.
    addMemberBlockedTitle: 'לא ניתן להוסיף חבר מקושר',
    // Plain dependent of someone else: only THAT owner may add further
    // members to their own group — the user's own explicit rule ("רק בעל
    // החשבון שהוסיף את B יכול להוסיף גם את C וכו'").
    addMemberBlockedMessageDependent:
      '{name} כבר {linkedVerb} לחשבון המשותף של {ownerName}. רק {ownerName} יכול/ה להוסיף חברים נוספים לקבוצה הזו. כדי להצטרף לקבוצה אחרת, {name} צריך/ה לעזוב קודם את החשבון הנוכחי.',
    // Candidate is itself the owner of its own group — two existing groups
    // never combine directly; the user's own explicit rule ("קבוצה שרוצה
    // להתמזג... צריכה תחילה להתפצל... ורק אז להתווסף לקבוצה האחרת").
    addMemberBlockedMessageOwner:
      '{name} כבר {managesVerb} חשבון משותף משלו/ה. לא ניתן לאחד שתי קבוצות קיימות — כדי לאחד, יש לפרק קודם את הקבוצה הקיימת (כל חבר חוזר לחשבונו האישי), ולהוסיף כל אחד בנפרד לאחר מכן.',
    // "Warn before an item-share gets auto-voided" (2026-12-13, explicit
    // user request) — shown in the friend-picker's own ConfirmModal BEFORE
    // the owner commits to a selection that would make an already-accepted
    // item-share fully contained in the resulting group (see
    // findSharesVoidedByContainment's own comment, and
    // void_item_shares_contained_in_group, the real server-side rule this
    // previews). {dishes} is a comma-joined list — deliberately no gender
    // agreement needed, same reason the English translations below never
    // include gender tokens like {linkedVerb}/{managesVerb}.
    itemShareWillBeVoidedTitle: 'שיתוף פריט יבוטל אוטומטית',
    itemShareWillBeVoidedMessage:
      'לאחר ההוספה, שיתוף הפריט "{dishes}" יבוטל אוטומטית — כל השותפים לשיתוף ייכללו בחלוקה השווה של החשבון המשותף, וההזמנה תחושב כחלק מהחלוקה הכללית. להמשיך?',
    // "!" info button next to the heading above the carousel (2026-11-15,
    // explicit request) — same small light-blue circle + information-outline
    // icon convention as AccountScreen.tsx's own info button, explaining
    // THIS feature's own logic rather than the account-strip terms that one
    // explains.
    addAccountMembersInfoTitle: 'מה זה אומר להוסיף חבר לחשבון האישי?',
    addAccountMembersInfoExplanation: 'כשתוסיפו חברים אחרים מהשולחן לחשבון האישי שלכם, ההזמנות שלהם יצטרפו לחשבון שלכם — כך תוכלו לשלם עבורם, או לחלק את הסכום שווה בשווה ביניכם.',
    // Real fix (2026-12-08, explicit user request): the solo (no personal-
    // account-group) case never showed an explicit "amount before tip"
    // row at all — it jumped straight from the itemized own-order/shared-
    // items lines to the tip row, unlike the group case's own parallel
    // "ההזמנה המשותפת"/"החלק שלך" pair. Mirrors that pair's role for a
    // solo diner: the one explicit total-before-tip line, right before
    // billSummaryTipTitle.
    billSummaryOverallTotalLabel: 'הסכום הכללי',
    // Real fix (2026-12-08, explicit user request, second pass) — the
    // whole "Price breakdown" card's own title, same text TYPE and SIZE as
    // billSummaryTipTitle's own real CARD-title usage (text-lg font-bold)
    // — not that same key's plain-row usage inside this card, which stays
    // unbolded on purpose. Sits above every row in the card, including the
    // sharing-headcount line and the top "הסכום האישי שלך" line.
    billSummaryBreakdownTitle: 'פירוט החיובים',
    // "סכום", not "הזמנה" (2026-11-15, explicit correction) — this line (and
    // its two siblings below) is a money figure to pay, not a description of
    // what was ordered.
    //
    // Real fix (2026-12-13, explicit user report + explicit choice of this
    // fix over restructuring the screen): "הסכום האישי שלך" read, to a live
    // tester, as "my own total" — reasonable, since that's literally what
    // the words say — so seeing 37 ₪ there (just the poolable remainder,
    // once a shared dish's own line sits separately below) looked like a
    // bug even though billSummaryOverallTotalLabel further down already
    // shows the real, correct total (97 ₪). Reworded to name exactly what
    // this figure actually is — the part of the order that ISN'T part of
    // any item-share — so a smaller number here reads as expected, not as a
    // missing 120 ₪.
    billSummaryMyOwnOrderLabel: 'הסכום שלא שותף',
    // Real fix (2026-12-13, explicit user report, same-day follow-up) —
    // billSummaryMyOwnOrderLabel's own "not shared" framing is wrong once
    // this row renders with no item-share involved at all (just a personal-
    // account group, see bill-summary.tsx's own hasGroup condition on this
    // row) — plain "your amount", mirroring billSummaryMemberOrderLabel's
    // own "{name}'s amount" one line below for everyone else in this list.
    billSummaryMyOwnAmountLabel: 'הסכום שלך',
    // Per-member breakdown line (2026-11-26, explicit user request) — "הסכום
    // של {name}", not a bare name, so it reads as one itemized list with
    // billSummaryMyOwnOrderLabel above it, same "סכום" convention.
    billSummaryMemberOrderLabel: 'הסכום של {name}',
    // 'full'-split only (2026-12-10, explicit user request, reworded second
    // pass) — one row per dish renders right under it (bill-summary.tsx's
    // otherGroupMembers), same one-row-per-dish shape as
    // sharedItemsSectionTitle's own section, just framed for a THIRD party
    // who isn't part of that specific share: these dishes ARE genuinely
    // included in the combined total the owner is paying (unlike the
    // original "not included" wording, which was wrong for this mode) —
    // they're just not something the two of you actually split together.
    // Never names the other party — amount only.
    includedItemShareSectionTitle: 'כלול בתשלום',
    billSummaryTotalLabel: 'מחיר',
    // Real split/full-payment choice (2026-11-15, replaces the old
    // "coming soon" placeholder) — shown only once at least one friend has
    // been added to this diner's own personal account. Equal split is the
    // default/pre-selected option (explicit request); the group-order and
    // your-share lines above the total only appear once a real group
    // exists, see bill-summary.tsx's own combinedSubtotal/myShareOfCombined.
    billSummarySplitEquallyButton: 'חלוקה שווה בין כולם',
    billSummaryPayFullForGroupButton: 'תשלום מלא עליי',
    billSummaryGroupOrderLabel: 'סך הכל מחיר ({n} סועדים)',
    // Tied explicitly to "ההזמנה המשותפת" above it (2026-11-15, wording
    // pass) rather than a bare "your share", so the two lines read as one
    // clear pair: the combined total, then your own slice of it.
    billSummaryYourShareLabel: 'החלק שלך בסכום המשותף',
    // Tip card (2026-11-08, replaces the earlier flat "service fee" line —
    // real user correction: this app pools tips rather than charging a
    // mandatory service fee, see project_payments_and_cancellation_rules).
    // Renamed from the bare "טיפ" the same day, per explicit request for
    // wording that fits the app's own tone — "tip" pooled for the whole
    // team, not a per-server gratuity, so "team appreciation" rather than
    // "tip".
    billSummaryTipTitle: 'הערכה לצוות',
    // Replaces billSummaryTipQuestion (2026-11-10, redesign — there's no
    // on/off toggle for this to sit next to anymore) — an encouraging
    // explanation of why tipping is worth it, not just a bare question.
    billSummaryTipEncouragementMessage: 'הטיפ שלכם מתחלק בין כל הצוות שדאג לכם היום ועושה הבדל אמיתי עבורם — כל אחוז שתבחרו מתקבל בהערכה רבה.',
    billSummaryTipCustomAmountChip: 'סכום ידני',
    // Explicit "go back to percent" chip (2026-11-10, user correction —
    // replaces tapping the already-selected "סכום אחר" chip again, which
    // wasn't an obvious affordance) — shown only once "סכום אחר" is active.
    billSummaryTipPercentChip: 'אחוז טיפ',
    billSummaryTipCustomAmountPlaceholder: 'הזינו סכום',
    // "X סועדים נתנו טיפ היום" (2026-11-10) — same singular/plural split as
    // dishOrdersTodayLabel/dishOrdersTodaySingularLabel.
    billSummaryTipperCountLabel: '{count} סועדים נתנו טיפ היום',
    billSummaryTipperCountSingularLabel: 'סועד אחד נתן טיפ היום',
    // Shown above the pay button while no tip chip/amount has been chosen
    // yet (2026-11-10) — explains why it's disabled. Percent mode only as of
    // 2026-12-02 — custom-amount mode gets its own tailored hint instead,
    // billSummaryCustomTipMinimumRequiredHint below.
    billSummaryTipRequiredHint: 'בחרו אחוז טיפ כדי להמשיך — אפשר גם 0%.',
    // Real feature (2026-12-02, explicit user request): custom-amount mode's
    // own counterpart — "pick a percentage" made no sense once there's no
    // percentage chip to pick. States the real minimum both ways (percentage
    // and the actual rounded ₪ figure, same as the tip card's own too-low
    // note).
    billSummaryCustomTipMinimumRequiredHint: 'הזינו סכום של לפחות 5% מהחשבון (₪{amount}) כדי להמשיך.',
    // Real bug found live (2026-11-25): a pending "add friend" request (sent,
    // not yet approved/declined by the friend) didn't block payment at all —
    // picking a tip and paying went through on just the caller's own share
    // while the friend still had an unanswered prompt. Shown above the pay
    // button, same spot/shape as billSummaryTipRequiredHint, whenever
    // myPendingRequests is non-empty; the button itself is disabled for the
    // same condition.
    billSummaryPendingRequestBlocksPaymentMessage: 'לא ניתן לבצע תשלום כל עוד יש בקשת הוספת חבר הממתינה לאישור. בטלו את הבקשה כדי לשלם באופן עצמאי, או המתינו לתשובת החבר.',
    // Real gap found live (2026-12-02, explicit user request) — the
    // dependent's own counterpart: shown on an ALREADY-APPROVED member's own
    // screen while the owner is mid-way through adding yet another friend.
    // No cancel action here (only the owner can cancel their own request) —
    // just the reason payment is paused.
    // Real fix (2026-12-02, explicit user report): "הבעלים" read too
    // formal/impersonal — named by their real display name instead, same
    // convention as billSummaryOwnerCoversInFullMessage above. {addingVerb}
    // is filled in gendered ("מוסיף"/"מוסיפה"/"מוסיף/ה") from the owner's own
    // real gender when set — see this screen's own replace() call.
    billSummaryOwnerAddingMemberBlocksPaymentMessage: '{name} {addingVerb} כרגע חבר נוסף לחשבון המשותף. התשלום מושהה עד שהבקשה תיענה, כדי שהחלוקה השווה תישאר הוגנת לכולם.',
    // "Split this item with table-mates" Phase 2 (2026-12-08) — shown
    // whenever ANY member of this combined group (not just the viewer) has
    // a shared item still awaiting a response, mirroring the server-side
    // guard confirm-card-payment/confirm-cash-payment now enforce. Read-
    // only, same as billSummaryOwnerAddingMemberBlocksPaymentMessage — the
    // actual cancel action lives on AccountScreen.tsx's own per-dish icon,
    // not here.
    billSummaryItemSharePendingBlocksPaymentMessage: 'לא ניתן לבצע תשלום כל עוד יש מנה משותפת הממתינה לתשובה. בטלו את השיתוף במסך "ניהול חשבון", או המתינו לתשובת החבר.',
    // "Split this item with table-mates" Phase 2 continued (2026-12-08,
    // explicit user request, live report) — per-dish label inside the new
    // "פריטים משותפים" breakdown section, orderer's own side only
    // (reuses the existing sharedItemsFromLabel for the invitee's own
    // side — same concept, no need for a second new key there).
    billSummaryItemShareSharedWithLabel: 'משותף עם {name}',
    cancelPendingRequestButton: 'ביטול הבקשה',
    // Real bug found live (2026-11-25): a dependent whose group owner picked
    // "תשלום מלא עליי" still saw the regular pay flow (tip choice, payment
    // method, a "בצעו תשלום" button) for a bill that isn't theirs to settle
    // anymore — same notice styling as billSummaryPendingRequestBlocksPaymentMessage,
    // shown instead of the whole tip/payment section once ownerCoversInFull.
    // {chooseVerb} gendered ("בחר"/"בחרה"/"בחר/ה") from the owner's own real
    // gender when set (2026-12-04, explicit user report — this message never
    // got the same gendering billSummaryOwnerAddingMemberBlocksPaymentMessage
    // already has) — see this screen's own replace() call.
    billSummaryOwnerCoversInFullMessage: '{name} {chooseVerb} לשלם את החשבון המשותף במלואו — אין צורך שתשלמו דבר. אם תרצו לשלם בעצמכם, אפשר לבטל ולשלם רק את החלק שלכם.',
    // Warm floor message for the free-amount field (2026-11-10, explicit
    // request: friendly tone, not a scolding error) — shown only once the
    // diner has typed something below 5% of their own subtotal. {amount}
    // added 2026-12-02 (explicit user request) — the real rounded ₪ figure
    // alongside the percentage, not just the bare "5%".
    billSummaryTipCustomAmountTooLowMessage: 'תודה שבחרתם לתת טיפ משלכם! נשמח שהסכום יהיה לפחות 5% (₪{amount}) מהחשבון, כדי שהוא יעזור לצוות כמו שצריך.',
    // Real feature (2026-12-02, explicit user request) — lets the diner
    // declare the tip will be handed to staff in cash at the table instead
    // of riding along with the card charge. See tip_payment_method's own
    // migration comment for the honest limitation: self-declared, never
    // enforced — there is no technical way to verify cash actually changes
    // hands at a table.
    billSummaryTipDeliveryLabel: 'כיצד תמסרו את הטיפ?',
    billSummaryTipDeliveryWithPaymentButton: 'בתשלום',
    billSummaryTipDeliveryCashButton: 'במזומן',
    // Softened 2026-12-02 (explicit user request) — the original wording
    // implied the cash had to be handed directly to a staff member in
    // person, but leaving it on the table and walking away is just as
    // normal and common a way to tip in cash. Corrected the same day
    // (second user note): this app's own payment happens on the diner's own
    // phone, with no physical bill presented at the table at all — "בפנקס
    // החשבון" (in the bill folder) assumes a paper bill that never exists
    // here. A tip jar/bowl the restaurant can place on each table is the
    // realistic equivalent instead.
    billSummaryTipDeliveryCashNote: 'אפשר להשאיר ₪{amount} במזומן על השולחן (למשל בקערית הטיפים, אם יש) או למסור אותם ישירות לצוות — איך שנוח לכם. תודה שאתם דואגים לצוות שלנו!',
    // Shown under the (now tip-inclusive) total line only when the actual
    // card charge below it still excludes a cash-declared tip (chargeNow !==
    // total, 2026-12-21 reworded — see bill-summary.tsx's own comment on the
    // total row above for why).
    billSummaryTipExcludedFromChargeNote: 'התשלום בפועל לא כולל ₪{amount} טיפ שיימסר במזומן בשולחן',
    // Shown directly under the price breakdown's total line (2026-11-08).
    billSummaryVatNote: 'המחיר כולל מע"מ',
    billSummaryPaymentPreferenceTitle: 'העדפה לתשלום',
    // Dummy, fixed card (2026-11-08) — there is no real stored-payment-method
    // feature yet (Stage 6); this whole screen is an explicit, temporary
    // stand-in for a real payment flow, not a real card on file.
    billSummaryCardLabel: 'מאסטרקארד •••• 5555',
    billSummaryCashOption: 'מזומן',
    // Permanently visible, green (2026-11-08, explicit correction — this
    // used to show only once "מזומן" was already selected; now it's a
    // standing, always-visible notice right under the option itself, not a
    // conditional confirmation).
    billSummaryCashNote: 'באפשרות זו, מלצר יגש אליכם',
    // The actual waiter-call subject line (2026-11-08) sent as
    // call-waiter's own `reason` field the moment "מזומן" is selected — see
    // bill-summary.tsx's own comment on why this fires on selection, not on
    // the final "בצעו תשלום" tap.
    billSummaryCashReasonSubject: 'בקשה לתשלום במזומן',
    // Appended to the reason above (2026-12-28, real bug, live report —
    // account #106674, "Dor paying in full for Uri"): a 'full'-split cash
    // request used to say nothing about who else it covers, so the
    // service table showed a plain single-diner request with no hint it
    // actually clears the whole linked group. {names} is a comma-joined
    // list of the OTHER diners' own display names (the filer's own name
    // isn't repeated — they're already identified by the personal-account
    // segment right before this one).
    billSummaryCashReasonCoversGroup: 'מכסה גם את {names}',
    billSummarySmsReceiptLabel: 'קבלת חשבונית תישלח בהודעת SMS',
    billSummaryPayButton: 'בצעו תשלום',
    // Small green sticker next to the price pill on the pay button itself
    // (2026-12-21, explicit user request) — shown only while chargeNow
    // excludes a cash-declared tip (chargeNow !== total), flagging right on
    // the button that this specific charge is lower than the now
    // tip-inclusive "מחיר" line above it.
    billSummaryNoTipChargeBadge: 'ללא הטיפ',
    // 2026-11-09, real bug found live — dedicated message for the payment-
    // confirmation modal, which used to reuse endVisitDoneMessage ("הביקור
    // שלכם הסתיים") — the wrong copy, borrowed from the unrelated "end
    // visit without ordering" flow.
    billSummaryPaymentDoneMessage: 'התשלום בוצע בהצלחה וחשבונכם נסגר. נשמח לראותכם בפעם הבאה.',
    // Dedicated button label (2026-12-21, explicit user request) for this one
    // modal specifically — the shared `gotIt` ("הבנתי") key is reused by
    // dozens of other modals across the whole app (error dialogs, info
    // notices, etc.), so this is its own key rather than changing that
    // shared wording everywhere.
    billSummaryPaymentDoneConfirmButton: 'אישור',
    // Pre-confirm explain dialog for the cash path (2026-12-27, explicit
    // user request) — opened the moment "בצעו תשלום" is tapped with cash
    // selected, BEFORE the waiter call actually fires (see
    // handlePayButtonPress's own comment). "חזרה"/"המשך" reuse the shared
    // back/continueLabel keys, matching the user's own wording.
    billSummaryCashConfirmTitle: 'תשלום במזומן',
    billSummaryCashConfirmMessage: 'לאחר האישור, מלצר יגיע אליכם לאימות וקבלת התשלום במזומן. בזמן ההמתנה לא ניתן להמשיך להשתמש באפליקציה. אפשר לחזור ולבחור אמצעי תשלום אחר, או להמשיך.',
    // Explanatory text inside the dedicated cash-pending Modal (2026-12-27,
    // redesigned the same day per a live bug report — see bill-summary.tsx's
    // own comment on the old nested-opacity banner this replaced).
    billSummaryCashPendingMessage: 'התשלום בבדיקה מול הצוות. ברגע שהמלצר יאשר את קבלת הסכום, החשבון ייסגר ותועברו למסך הפרופיל שלכם.',
    // Shown in the payment-done modal for both the card and the cash paths,
    // only when a receipt number was actually captured (2026-12-27).
    billSummaryReceiptNumberLabel: 'מספר חשבונית:',
    // New cash-pending Modal (2026-12-27, replacing the old dimmed banner) —
    // title + the 3 grounded timeline stages (see that modal's own comment
    // for exactly what backend state each one reflects) + the "ביטול" action
    // and its own reason picker (reusing CancelReasonModal) + the outcome
    // notices for a staff-side cancel and the two cancel-attempt races.
    billSummaryCashPendingTitle: 'ממתינים לאישור הצוות',
    billSummaryCashStageSent: 'הבקשה נשלחה',
    billSummaryCashStageVerifying: 'הצוות בודק',
    billSummaryCashStageConfirmed: 'אושר',
    billSummaryCashCancelButton: 'ביטול הבקשה',
    billSummaryCashCancelReasonTitle: 'מהי הסיבה לביטול הבקשה?',
    billSummaryCashCancelReasonOption1: 'התכוונתי לשלם בכרטיס אשראי',
    billSummaryCashCancelReasonOption2: 'טעיתי בבחירת אופן התשלום',
    // {waitingVerb} (2026-12-28, explicit user request) — gendered from the
    // cancelling diner's own real gender (same `.replace('{...}', ...)`
    // convention bill-summary.tsx already uses for {chooseVerb}/{addingVerb}
    // etc.), not left as an ungendered "ה/" slash-form. See
    // CancelReasonModal.tsx's own placeholders prop.
    billSummaryCashCancelReasonOption3: '{waitingVerb} יותר מדי זמן לצוות',
    billSummaryCashCancelledByStaffTitle: 'הבקשה בוטלה',
    billSummaryCashCancelledByStaffMessage: 'הצוות ביטל את בקשת התשלום במזומן. אפשר לבחור שוב אמצעי תשלום ולנסות מחדש.',
    billSummaryCashCancelAlreadyResolvedTitle: 'התשלום כבר אושר',
    billSummaryCashCancelAlreadyResolvedMessage: 'מלצר כבר אישר את קבלת התשלום, ולכן לא ניתן לבטל את הבקשה. המסך יתעדכן בעוד רגע.',
    billSummaryCashCancelFailedTitle: 'לא הצלחנו לבטל את הבקשה',
    billSummaryCashCancelFailedMessage: 'משהו השתבש בביטול הבקשה. נסו שוב בעוד רגע.',
    billSummaryCloseFailedTitle: 'לא הצלחנו לסגור את החשבון',
    billSummaryCloseFailedMessage: 'משהו השתבש בסגירת החשבון. נסו שוב בעוד רגע.',
    // "End visit without an order" flow (2026-10-19, user request):
    // confirm → pick a reason (+ "אחר" free text) → personalized success.
    endVisitConfirmTitle: 'סיום ביקור',
    endVisitConfirmMessage: 'פעולה זו תסיים את הביקור שלכם במסעדה. תוכלו להמשיך ולהזמין בכל עת כל עוד לא סיימתם.',
    endVisitConfirmContinueButton: 'המשך',
    endVisitConfirmBackButton: 'חזור',
    endVisitReasonTitle: 'מה הסיבה לסיום הביקור?',
    endVisitReasonOption1: 'התפריט לא התאים לי',
    endVisitReasonOption2: 'המחירים לא התאימו לי',
    endVisitReasonOption3: 'הצטרפתי בטעות',
    endVisitReasonOption4: 'רק רציתי לעיין בתפריט',
    endVisitReasonOption5: 'התחרטתי ואני רוצה לעזוב',
    endVisitReasonOther: 'אחר',
    endVisitReasonOtherPlaceholder: 'כתבו כאן את הסיבה...',
    endVisitReasonBackButton: 'חזור',
    endVisitReasonContinueButton: 'סיימו',
    endVisitDoneGreetingPrefix: 'תודה, ',
    endVisitDoneGreetingFallback: 'תודה',
    endVisitDoneMessage: 'הביקור שלכם הסתיים בהצלחה. נשמח לראותכם בפעם הבאה.',
    endVisitFailedTitle: 'לא הצלחנו לסיים את הביקור',
    endVisitFailedMessage: 'משהו השתבש בסיום הביקור. נסו שוב בעוד רגע.',
    sessionClosedTitle: 'החשבון נסגר',
    sessionClosedMessage: 'החשבון שאליו הייתם מחוברים נסגר. סרקו את קוד ה-QR שוב כדי להצטרף מחדש.',
    endVisitHasPendingOrdersMessage: 'התקבלה הזמנה חדשה בחשבון שלכם - לא ניתן לסיים את הביקור כרגע.',
    endVisitHasUnpaidBalanceMessage: 'יש לכם יתרה לתשלום בחשבון המשותף - לא ניתן לסיים את הביקור כרגע.',
    accountNoItemsYet: 'עדיין לא הוזמנו מנות.',

    // Restaurant details
    kosherCertified: 'מאושרת כשרות',
    kosherNotCertified: 'לא מאושרת כשרות',
    kosherCertificateTitle: 'תעודת כשרות',
    openCertificatePdf: 'פתיחת התעודה (PDF)',
    kosherDisclaimer:
      'סטטוס הכשרות מבוסס על הצהרה עצמית של המסעדה ואינו מאומת על ידי Feedbook; לבירור נוסף יש לפנות ישירות לצוות המסעדה או לגורם המפקח.',
    hoursToday: 'שעות פעילות היום',
    hoursClosedToday: 'סגור היום',
    hoursNotPublished: 'שעות הפעילות של מסעדה זו יפורסמו בקרוב.',
    closedLabel: 'סגור',
    cuisineDairy: 'חלבי',
    cuisineMeat: 'בשרי',
    cuisineFish: 'דגים',
    cuisineAsian: 'אסייתי',
    orderPaymentPolicyTitle: 'מדיניות הזמנות ותשלום',
    paymentPolicyText:
      'כל התשלומים במסעדה מתבצעים ישירות דרך Feedbook באמצעות שירות סליקה מאובטח. הסכום שתחויבו כולל את מלוא שווי ההזמנה.',
    cancellationPolicyTitle: 'מדיניות ביטול הזמנה',
    cancellationWindowPrefix: 'תוכלו לבטל מנה שהזמנתם עד',
    cancellationWindowSuffix: 'דקות מביצוע ההזמנה',
    cancellationNotAllowed: 'לא ניתן לבטל הזמנת מנה במסעדה זו.',
    cancellationWindowUnset: 'מדיניות הביטול של מסעדה זו תפורסם בקרוב.',
    cancellationWindowVariesNote: 'משך הזמן לביטול הזמנה נקבע על ידי כל מסעדה בנפרד, ועשוי להשתנות בין מסעדה למסעדה.',
    tapToEnlarge: 'הגדלה',
    // "Split this item with table-mates" (2026-12-03, explicit user
    // request) — a share icon per item row in AccountScreen's personal tab,
    // opening a picker of every active table member (not just the diner's
    // own linked account group, the explicit scope decision for this
    // feature), with consent required from each invitee before it affects
    // their own, separate bill.
    itemShareIconLabel: 'שיתוף',
    itemShareIconAccessibilityLabel: 'שיתוף פריט עם חברי שולחן',
    itemSharePickerTitle: 'שיתוף פריט',
    itemSharePickerTitlePlural: 'שיתוף פריטים',
    itemSharePickerInstruction: 'בחרו עם מי מחברי השולחן לחלק את עלות הפריט הזה שווה בשווה. כל מי שתבחרו יצטרך לאשר בעצמו.',
    itemSharePickerInstructionPlural: 'בחרו עם מי מחברי השולחן לחלק את עלות הפריטים האלה שווה בשווה. כל מי שתבחרו יצטרך לאשר בעצמו.',
    itemSharePickerEditTitle: 'ניהול שיתוף',
    itemSharePickerEditInstruction: 'סמנו כדי להוסיף חבר לשיתוף, או בטלו סימון כדי להסיר מישהו ממנו. כל שינוי שתבחרו יישלח ברגע שתעדכנו.',
    itemSharePickerEditConfirm: 'עדכנו שיתוף',
    itemSharePickerEditFailedTitle: 'עדכון השיתוף נכשל',
    itemSharePickerEditFailedMessage: 'לא הצלחנו לעדכן את השיתוף. נסו שוב.',
    itemSharePickerEmpty: 'אין כרגע חברי שולחן זמינים לשיתוף.',
    itemSharePickerSelectAll: 'בחרו את כולם',
    itemSharePickerConfirm: 'שלחו בקשת שיתוף',
    itemSharePickerFailedTitle: 'שיתוף הפריט נכשל',
    itemSharePickerFailedMessage: 'לא הצלחנו לשלוח את בקשת השיתוף. נסו שוב.',
    itemSharePickerAlreadySharedMessage: 'הפריט הזה כבר משותף או ממתין לאישור שיתוף.',
    itemSharePickerParticipantLeftMessage: 'אחד מהחברים שבחרתם כבר שילם ועזב.',
    // {waitingVerb}/{sharedVerb}/{declineVerb} (2026-12-13, explicit user
    // request): these three describe ONE SPECIFIC INVITEE next to their own
    // name in the status popover (AccountScreen.tsx) and used to hardcode
    // either a bare masculine form or a slash-notation stand-in regardless
    // of that invitee's own known gender — same gap class as
    // sharedItemsFromLabel's own {sharedVerb} token, fixed the same way:
    // resolved at the call site from that invitee's real gender when set.
    // The popover's own TITLE reuses the pending/resolved keys too, but
    // impersonally (describing the request overall, not any one person) —
    // that call site supplies the neutral masculine default explicitly.
    // English has no gendering, so its own strings below have no tokens —
    // the .replace() calls for them are simply no-ops there.
    itemShareStatusPendingLabel: '{waitingVerb} לאישור שיתוף',
    itemShareStatusResolvedLabel: '{sharedVerb}',
    itemShareStatusDeclinedLabel: '{declineVerb} לשתף',
    itemShareRequestTitle: 'בקשת שיתוף פריט',
    itemShareRequestMessage: '{name} מבקש/ת לחלק איתך שווה בשווה פריט מההזמנה. לאשר?',
    itemShareRequestFailedTitle: 'השליחה נכשלה',
    itemShareRequestFailedMessage: 'לא הצלחנו לשלוח את התשובה שלכם. נסו שוב.',
    itemShareUnknownItemLabel: 'פריט מההזמנה',
    itemShareMultipleItemsLabel: '{count} פריטים מההזמנה',
    itemShareSelectionCountLabel: '{count} מנות נבחרו לשיתוף',
    paymentBlockedByItemShareMessage: 'לא ניתן לבצע תשלום כל עוד יש בקשת שיתוף פריט הממתינה לאישור.',
    sharedItemsSectionTitle: 'פריטים משותפים',
    // Real fix (2026-12-08, explicit user request): "שותף/ה" used to be a
    // hardcoded slash-notation placeholder regardless of the orderer's
    // actual gender — {sharedVerb} is filled in gendered ("שותף"/"שותפה"/
    // "שותף/ה" when unset) from that participant's own real gender, same
    // pickGendered-by-hand convention as every other gendered verb in this
    // app (see e.g. billSummaryOwnerAddingMemberBlocksPaymentMessage's own
    // {addingVerb}). English has no equivalent gendering, so its own
    // string below has no {sharedVerb} token — the .replace() call for it
    // is simply a no-op there.
    sharedItemsFromLabel: '{sharedVerb} על ידי {name}',
    sharedItemsFullPriceLabel: 'מחיר מלא',
    sharedItemsMyShareLabel: 'החלק שלי',
    sharedItemsCancelButton: 'ביטול שיתוף',
    sharedItemsCancelConfirmTitle: 'לבטל את השיתוף?',
    sharedItemsCancelConfirmMessageInvitee: 'תחזרו לשלם על החשבון שלכם בעצמכם, בלי להשתתף בפריט הזה. מי ששיתף אתכם אותו יקבל הודעה.',
    sharedItemsCancelFailedTitle: 'ביטול השיתוף נכשל',
    sharedItemsCancelFailedMessage: 'לא הצלחנו לבטל את השיתוף. נסו שוב.',
    itemSharePendingCancelNoticeMessage: 'בקשת השיתוף עדיין ממתינה לאישור. התחרטתם? אפשר לבטל אותה בכל שלב, כל עוד היא לא נענתה.',
  },
  en: {
    back: 'Back',
    cancel: 'Cancel',
    continueLabel: 'Continue',
    gotIt: 'Got it',
    loadingEllipsis: 'Loading…',
    savingEllipsis: 'Saving…',
    or: 'or',
    tableLabel: 'Table',

    restaurantDetailsMenuItem: 'View restaurant details',
    testDisconnectSessionMenuItem: 'Disconnect from session (testing)',
    languageMenuItem: 'Language',
    currencyMenuItem: 'Currency',
    comingSoon: 'Coming soon',
    chooseLanguageTitle: 'Choose language',
    closeMenu: 'Close',

    splashTagline: 'Loading the best deals',

    oauthGenericError: "We couldn't start signing you in. Please try again.",
    connectingEllipsis: 'Connecting…',
    continueWithGoogle: 'Continue with Google',
    continueWithFacebook: 'Continue with Facebook',
    continueWithEmail: 'Sign in with email',
    createYourAccount: 'Create your account',
    termsAgreement: 'By signing in or creating an account, you agree to our Terms of Use and Privacy Policy.',
    signInIncompleteTitle: "Sign-in wasn't completed",

    signIn: 'Sign in',
    createProfile: 'Create profile',
    createAccountTab: 'Create account',
    emailAuthSignInTitle: 'Log in to your account',
    emailAuthSignInSubtitle: 'Enter your email and password to sign in.',
    emailAuthSignUpTitle: 'Create your account',
    emailAuthSignUpSubtitle: "We'll use these details to open a new Feedbook account for you.",
    emailAddress: 'Email address',
    emailInvalid: "This email address isn't valid",
    password: 'Password',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    passwordTooShort: 'Password must be at least 6 characters',
    busyEllipsis: 'One moment…',
    signInFailedTitle: 'Sign-in failed',
    createProfileFailedTitle: 'Creating your profile failed',
    forgotPassword: "Having trouble signing in?",

    forgotPasswordTitle: 'Having trouble signing in?',
    forgotPasswordSubtitle: "Enter your email address and we'll send you a code to get you back into your account.",
    sendResetCode: 'Send code',
    sendingEllipsis: 'Sending…',
    sendResetCodeFailedTitle: "Couldn't send the code",
    resetCodeSentMessage: 'We sent a 6-digit code to your email address.',
    enterResetCodeTitle: 'Back to your account',
    codeVerificationFailedTitle: "Couldn't verify the code",
    resetCode: 'Reset code',
    resetCodeInvalid: 'The code must be 6 digits',
    setNewPasswordTitle: 'Set a new password',
    setNewPasswordSubtitle: 'Choose a new password for your account.',
    newPassword: 'New password',
    confirmNewPassword: 'Confirm new password',
    passwordsDontMatch: "Passwords don't match",
    updatePassword: 'Update password',
    resetPasswordFailedTitle: "Couldn't reset your password",
    didntGetCode: "Didn't get a code? Send again",
    backToSignIn: 'Back to sign in',

    pastOrders: 'Past orders',
    myReviews: "Reviews I've written",
    myFavorites: 'Dishes I liked',
    recentlyViewed: 'Recently viewed',
    myLists: 'Lists',
    myCouponCode: 'My coupon code',
    giftCards: 'Gift cards',
    settingsSectionTitle: 'Settings',
    helpAndSupport: 'Help & customer service',
    shareApp: 'Share',
    leaveAppFeedback: 'Leave app feedback',
    defaultDinerName: 'Diner',
    activateQrScanner: 'QR scanner',
    editProfile: 'Edit profile',
    changePassword: 'Change password',
    changePasswordAuthPrompt: 'Verify your identity to continue to change your password',
    paymentAuthPrompt: 'Verify your identity to complete the payment',
    genderFieldLabel: 'Gender',
    genderPromptTitle: 'How should we address you?',
    genderPromptMessage: 'So personal messages in the app are phrased correctly, tell us how to address you. You can also skip this and set it later here in your profile.',
    genderMaleOption: 'Male',
    genderFemaleOption: 'Female',
    genderUnspecifiedOption: 'Not specified',
    displayName: 'Display name',
    save: 'Save',
    signOut: 'Sign out',
    feedstarsLevel: 'Feedstars · Level 1',
    signOutConfirmTitle: 'Are you sure you want to sign out?',
    signOutConfirmMessage:
      'Signing out will temporarily hide all your personal information; to see it again, simply sign back into your account.',

    pastOrdersEmpty: "You don't have any past orders yet.",
    writeReviewButton: 'Write a review',
    reviewAlreadySubmittedBadge: 'Review submitted',
    reviewVerificationTitle: 'Verify your account to write a review',
    reviewVerificationAccountLabel: 'Account number',
    reviewVerificationCodeLabel: 'Secret code',
    reviewVerificationRevealPrompt: 'Verify your identity to reveal the secret code',
    reviewVerificationMismatchTitle: 'Verification failed',
    reviewVerificationMismatch: "These details don't match the account from that order. Try again.",
    reviewVerificationSubmit: 'Rate your dish',
    reviewInviteLink: "We'd love to hear how your experience was",
    writeReviewTitle: 'Write a review',
    writeReviewComingSoon: 'The review form will be built here soon.',

    invalidQrScanned: "This QR code doesn't belong to Feedbook. Make sure you're scanning the code on the table.",
    cameraPermissionMessage: "To scan the table's QR code, Feedbook needs camera access.",
    grantCameraAccess: 'Allow camera access',
    scanQrTitle: 'Scan QR code',
    scanQrInstruction: 'Scan the QR code to use Feedbook',
    scanFailedTitle: 'Scan failed',
    tryAgain: 'Try again',
    qrSessionExpired: 'Your session has expired. Please sign in again and scan the code once more.',
    tableNotActive: "This table isn't active right now. Please ask the restaurant staff for help.",
    barNotActive: "The bar is closed right now. Check the opening hours and try again later.",
    barClosedScanMessage: "You can come back and scan once the bar is open.",
    barClosingNoticeMessage: "The bar has stopped taking new orders for today — thanks for being with us!",
    restaurantClosedOrderingBlockedMessage: "The restaurant is closed now — thanks for being with us!",
    restaurantClosedMenuEmptyState: "No menu to show right now.",
    tableArchivedTitle: "This table isn't in use",
    tableArchived: "This table is no longer in use. Please ask the restaurant staff for help.",
    restaurantClosedTitle: "The restaurant is closed right now",
    barClosedTitle: 'The bar is closed right now',
    todayHoursPrefix: "Today's hours:",
    closedTodayMessage: 'Closed today.',
    restaurantNotActive: "You can come back and scan once the restaurant is open.",
    invalidQrCode: "This QR code isn't valid. Make sure you're scanning the code on the table and try again.",
    openingTable: 'Opening the table…',
    openTableFailedTitle: "We couldn't open the table",

    sessionExpiredMessage: 'Your session has expired. Please sign in again and try once more.',
    joinFailedMessage: "We couldn't add you to the table. Make sure your internet connection is working and try again.",
    addFriendsTitle: 'Add friends to the table',
    contactsConsentBody:
      "To show you only friends who also have Feedbook, we'll ask for access to your device's contacts. We don't store or share the list with anyone — it's only used to recognize your friends in the app.",
    allowContactsAccess: 'Add friends to the table',
    continueWithoutContacts: 'Go to menu',
    searchPlaceholder: 'Search...',
    stepChooseSeat: 'Choose a seat',
    stepAddParticipants: 'Add participants',
    noContactsYet: "There's no way yet to show which of your contacts use Feedbook — this feature is coming soon.",
    noSearchResults: 'No matching contacts found.',
    noName: 'No name',
    finishAddParticipants: 'Go to the menus',
    joinFailedTitle: "We couldn't join",

    joinedTableTitle: "You've joined the table!",
    tableAccountNumber: 'Table account number',
    subAccountNumber: 'Your sub-account number',
    menuComingSoon: 'Menu browsing and ordering will be available here soon.',
    continueToMenu: 'Continue to menu',

    menuTabLabel: 'Menu',
    ordersTabLabel: 'Orders',
    accountTabLabel: 'Account',
    accountComingSoon: 'Account management and bill splitting will be available here soon.',

    // Menu tab — category browsing (Stage 5, 2026-09-14)
    menuSectionFood: 'Food',
    menuSectionDrink: 'Drinks',
    menuCategoryEmpty: 'There are no dishes in this category yet.',

    dishFilterButton: 'Filter',
    dishSortButton: 'Sort',
    dishSortSheetTitle: 'Sort by',
    dishSortPopularity: 'High demand today',
    dishSortRatingHigh: 'Rating: high to low',
    dishSortPriceAsc: 'Price: low to high',
    dishSortPriceDesc: 'Price: high to low',
    dishSortFeedstars: 'Feedstars favorites',
    dishFilterReset: 'Reset',
    dishFilterClose: 'Close',
    dishFilterBudgetSection: 'Your budget (per dish)',
    dishFilterStarsSection: 'Star rating',
    dishFilterGuestRatingSection: 'Guest rating',
    dishFilterAllergensSection: 'No allergens (hide dishes with)',
    dishFilterAvailabilitySection: 'Availability',
    dishFilterAvailableOnly: 'Show only available dishes',
    dishFilterNoRating: 'No rating',
    dishFilterStars: '{count} stars',
    dishFilterGuestRating5: 'Fair +5',
    dishFilterGuestRating6: 'Nice +6',
    dishFilterGuestRating7: 'Good +7',
    dishFilterGuestRating8: 'Very good +8',
    dishFilterGuestRating9: 'Excellent +9',
    dishFilterShowResults: 'Show results',
    dishFilterResultsCount: '{filtered} of {total} dishes',
    dishFilterNoMatches: 'No dishes match the selected filters.',
    menuSeeAllInCategory: 'See the full category menu',
    dishBadgeSpecialValue: 'Great value',
    dishReviewCountLabel: '{count} reviews',
    dishFeedstarsBadge: 'Feedstars',
    dishOrderNowButton: 'Order now',
    dishOrdersTodayLabel: '{count} diners ordered today',
    dishOrdersTodaySingularLabel: 'One diner ordered today',
    dishOrdersTodayWithLastLabel: '{count} diners ordered today (last order {time} ago)',
    dishOrdersTodayWithLastSingularLabel: 'One diner ordered today (last order {time} ago)',
    dishPresencePluralLabel: '{count} diners viewing now',
    dishPresenceSingularLabel: 'A diner is viewing this dish now',
    dishMinutesAgo: '{minutes} min',
    dishHoursAgo: '{hours} hr',
    dishHighDemandBadge: 'High demand',
    dishAlmostOutBadge: 'Almost out',
    dishSoldOutButton: 'Sold out',
    dishUnavailableBadge: 'Unavailable',
    dishDiscountSavedBadge: 'Save {percent}%',
    dishDiscountSavedApproxBadge: 'Save ~{percent}%',
    dishVatIncludedLabel: 'Price includes VAT at {percent}%',
    dishMissingIngredientsNotePrefix: 'Please note:',
    dishMissingIngredientsNoteBody: 'This dish will be served without {ingredients}, currently unavailable.',
    dishPriceFrom: 'From',
    dishPriceLabel: 'Price:',
    dishRatingHiddenNoReviews: 'No ratings yet',
    categoryReviewsLabel: 'verified reviews',
    ratingTierExceptional: 'Exceptional',
    ratingTierExcellent: 'Excellent',
    ratingTierVeryGood: 'Very good',
    ratingTierGood: 'Good',
    ratingTierFair: 'Fair',
    addToOrderButton: 'Add to order',
    updateOrderItemButton: 'Update item',
    dishSizeSectionTitle: 'Serving size',
    dishServingSizeTitlePrefixDraft: 'Choose a pour size ',
    dishServingSizeTitleBoldDraft: 'from the keg',
    dishServingSizeTitleSuffixDraft: ' for {option}',
    dishServingSizeTitlePrefixBottle: 'Choose a ',
    dishServingSizeTitleBoldBottle: 'bottle',
    dishServingSizeTitleSuffixBottle: ' size for {option}',
    dishServingContainerSectionTitle: 'Choose a serving type for {option}',
    dishServingContainerBottleLabel: 'Bottle',
    dishServingContainerDraftLabel: 'Draft',
    dishServingResolvedPrefix: '{option}: served ',
    dishServingResolvedBoldDraft: 'from the keg',
    dishServingResolvedBoldBottle: 'as a bottle',
    dishServingResolvedSuffix: ' ({size})',
    dishModifierRequiredLabel: 'Required',
    dishModifierOptionalLabel: 'Optional',
    dishAddonPickOneOnly: 'You can choose only one add-on',
    dishAddonPickMultiple: 'You can choose more than one add-on',
    dishDescriptionTitle: 'Description',
    dishDescriptionEmpty: 'No description for this dish.',
    dishReviewsPositiveSummary: '{count} guests had a great experience with this dish',
    verifiedDinerFallbackLabel: 'Verified diner',

    // Cart review (AFD screen 3 — "Active order cart")
    cartTitle: 'Your order details',
    cartBarLabel: 'Your order',
    orderedByLabel: 'Ordered by:',
    cartOrderSecretCodeLabel: 'Secret code',
    addSpecialRequestLabel: 'Add a special request',
    specialRequestModalTitle: 'Special request',
    specialRequestPlaceholder: 'For example: no onions, peanut allergy...',
    cartEmpty: "You haven't added any dishes to your order yet.",
    cartItemRemove: 'Remove',
    cartRemoveItemConfirmTitle: 'Remove this item',
    cartRemoveItemConfirmMessage: "This item will be removed from your order. This can't be undone.",
    cartTotalLabel: 'Total',
    cartBackToMenu: 'Continue browsing the menu',
    placeOrderButton: 'Send to kitchen',
    placeOrderBusy: 'Sending your order...',
    placeOrderFailedTitle: "We couldn't send your order",
    placeOrderFailedMessage: 'Something went wrong sending your order. Please try again in a moment.',
    missingRequiredModifierMessage: 'Please choose an option in every required add-on group before adding this to your order.',
    missingRequiredSizeMessage: 'Please choose a serving size before adding this to your order.',
    missingRequiredServingVariantMessage: 'Please choose a serving format (bottle/draft) for the selected add-on before adding this to your order.',
    insufficientStockMessage: 'One or more required ingredients are currently out of stock.',
    dishNotAvailableMessage: 'The dish you selected is no longer available.',
    kitchenClosedMessage: 'The kitchen is closed right now — only drinks can be ordered.',
    barNoFoodDishesMessage: 'The bar menu is drinks only — there are no dishes to order from it.',
    orderPlacedTitle: 'Your order was sent to the kitchen!',

    // Orders tab — live status tracker (Stage 5, 2026-09-14)
    ordersEmpty: "You haven't ordered anything yet on this visit.",
    orderStatusReceived: 'Received',
    orderStatusPreparing: 'Preparing',
    orderStatusReady: 'Ready',
    orderStatusServed: 'Served',
    orderBarTicketLabel: 'Order number',
    modifyItemButton: 'Make changes to the dish',
    cancelItemButton: 'Cancel order',
    editWindowExpiredMessage: 'The 5-minute window to change or cancel this order has passed.',
    itemAlreadyReadyMessage: "This item can no longer be changed — it's already being prepared or has been served.",
    orderCancelledLabel: 'Your order is cancelled',
    orderEstimatedPrepTimeLabel: 'Estimated prep time:',
    orderEstimatedPrepTimeValue: '~{minutes} min',
    orderGreetingLabel: 'Thanks {name}!',
    orderEditPolicyBullet: 'You can make changes or cancel the order online, from the moment you order and up to {minutes} minutes after',
    orderEditWindowPassedNote: 'The window to make changes or cancel (up to {minutes} minutes after ordering) has passed.',

    // Cancellation reason modal (2026-09-19) — shown before a cancel request
    // is actually sent, per the diner-app owner's explicit request.
    cancelReasonTitle: 'What is the reason for cancelling?',
    cancelReasonOption1: 'I changed my mind about the order',
    cancelReasonOption2: 'Mistake in the order',
    cancelReasonOption3: 'Wait time is too long',
    cancelReasonOption4: 'Need to leave',
    cancelReasonOther: 'Other',
    cancelReasonOtherPlaceholder: 'Add details here...',
    cancelReasonBackButton: 'Back',
    cancelReasonContinueButton: 'Continue',

    // Order alerts bell (2026-09-19) — order placed / cancelled notifications
    notificationsTitle: 'Your alerts',
    notificationsEmpty: 'No new alerts.',

    // Mail icon — account/promo messages, including the open-visit reminder
    mailTitle: 'Your messages',
    mailEmpty: 'No new messages.',
    markAllAsRead: 'Mark all as read',
    openSessionReminderPrefix: 'You have an active visit at ',
    openSessionReminderMiddle: ', table ',
    openSessionReminderSuffix: ", that hasn't been closed yet. ",
    returnToSessionLink: 'Reconnect to your account',
    callWaiterButton: 'Request service',
    callWaiterConfirmTitle: 'Your call was sent!',
    callWaiterConfirmMessage: 'The restaurant staff has been notified and will be with you shortly.',
    callWaiterConfirmPromptTitle: 'Call a waiter?',
    callWaiterConfirmPromptMessage: 'This will immediately notify the restaurant staff to come to you. Make sure you actually need help before continuing.',
    callWaiterFailedMessage: "We couldn't send your call for a server. Please try again.",

    yourTableNumberLabel: 'Your table number',
    personalAccountNumberLabel: 'Personal account number',
    personalAccountNumberExplanation:
      "This number is how the app attributes every order you place to you, within the table's general account.",
    lockedReviewCodeLabel: 'Locked account code',
    lockedReviewCodeExplanation:
      'A 4-digit code used to verify you when writing a review for dishes you ordered — together with your personal account number.',
    accountStripTableLabel: 'Table number',
    accountStripNameLabel: 'Diner name',
    accountStripGeneralLabel: 'General account',
    accountStripPersonalLabel: 'Personal account',
    accountStripCodeLabel: 'Account code',
    accountInfoModalTitle: 'What does each number mean?',
    accountInfoTableExplanation: 'The physical table number you’re seated at.',
    accountInfoGeneralExplanation:
      'A 6-digit account number shared by the whole table — changes every new visit.',
    closeModal: 'Close',
    accountManagerLabel: 'Account manager',
    addParticipantButton: 'Add participant',
    generalAccountTab: 'General account',
    personalAccountTab: 'Personal account',
    accountColumnDescription: 'Description',
    accountColumnQuantity: 'Qty',
    accountColumnUnitPrice: 'Unit price',
    accountColumnTotalPrice: 'Total price',
    accountTotalLabel: 'Total',
    accountGeneralTotalLabel: 'General account total',
    requestBillButton: 'Close the bill',
    endVisitButton: 'End visit',
    endVisitFreeTooltip: 'You can end your visit whenever it suits you.',
    billSummaryAddFriendCaption: 'Add members to your personal account',
    addAccountMembersTitle: 'Add members to your personal account',
    addAccountMembersInstruction: "Choose which diners at the table you'd like to add to your account. This sends a request — it only takes effect once the diner approves it themselves.",
    addAccountMembersPendingLabel: 'Awaiting approval',
    billedToSomeoneElseButton: 'A friend is paying your account',
    billingLinkCancelButton: "Cancel — I'll pay myself",
    billingLinkCancelFailedTitle: "We couldn't cancel this",
    billingLinkCancelFailedMessage: 'Something went wrong cancelling this. Please try again in a moment.',
    personalAccountLinkRequestTitle: 'Personal account request',
    personalAccountLinkRequestMessage: "{name} wants to add you to their personal account, so they'll pay for you (or you'll split evenly). Approve?",
    personalAccountLinkApproveButton: 'Approve',
    personalAccountLinkDeclineButton: 'Decline',
    personalAccountLinkRequestFailedTitle: "We couldn't update this",
    personalAccountLinkRequestFailedMessage: 'Something went wrong. Please try again in a moment.',
    paidByFriendDoneMessage: "Your account has been paid and closed. We'd love to hear about your experience.",
    addAccountMembersEmpty: 'There are no other diners at the table to add right now.',
    addAccountMembersSelectAll: 'Select everyone',
    addAccountMembersConfirm: 'Confirm',
    addAccountMembersFailedTitle: "We couldn't add them",
    addAccountMembersFailedMessage: 'Something went wrong adding them to your account. Please try again in a moment.',
    addAccountMembersAlreadyLinkedLabel: 'Already linked to {name}’s account',
    // Real bug found live (2026-12-13, explicit user report): tapping the
    // OWNER of an existing group directly (not one of their dependents)
    // used to look like a free target entirely — this label/dialog variant
    // covers that direction too, naming the owner's existing dependent
    // instead of an owner (the tapped person already IS the owner here).
    addAccountMembersAlreadyLinkedLabelOwner: 'Already manages a shared account with {name}',
    // "No group merging, ever" (2026-12-13, explicit user request — replaces
    // the earlier "propose a merge" flow and its 5 translation keys
    // entirely). Tapping an already-linked-elsewhere candidate always
    // blocks outright now, with one of two tailored messages — never an
    // option to continue/merge.
    addMemberBlockedTitle: 'Linked member cannot be added',
    // Plain dependent of someone else: only THAT owner may add further
    // members to their own group.
    addMemberBlockedMessageDependent:
      '{name} is already linked to {ownerName}’s shared account. Only {ownerName} can add further members to this group. To join a different group, {name} needs to leave their current account first.',
    // Candidate is itself the owner of its own group — two existing groups
    // never combine directly.
    addMemberBlockedMessageOwner:
      '{name} already manages a shared account of their own. Two existing groups can’t be merged directly — to combine them, the existing group needs to be split first (every member back to their own personal account), then each person can be added individually.',
    itemShareWillBeVoidedTitle: 'An item-share will be cancelled automatically',
    itemShareWillBeVoidedMessage:
      'Once added, the separate share on "{dishes}" will be cancelled automatically — everyone who shared it will be included in the combined account\'s even split instead, and the order will be billed as part of that split. Continue?',
    addAccountMembersInfoTitle: 'What does adding a member to your personal account mean?',
    addAccountMembersInfoExplanation: "When you add other members from the table to your personal account, their orders become part of your account — so you can pay for them, or split the total evenly between you.",
    billSummaryOverallTotalLabel: 'Overall total',
    billSummaryBreakdownTitle: 'Billing breakdown',
    billSummaryMyOwnOrderLabel: 'Amount not shared',
    billSummaryMyOwnAmountLabel: 'Your amount',
    billSummaryMemberOrderLabel: "{name}'s amount",
    includedItemShareSectionTitle: 'Included in the payment',
    billSummaryTotalLabel: 'Total',
    billSummarySplitEquallyButton: 'Split equally between everyone',
    billSummaryPayFullForGroupButton: "It's on me",
    billSummaryGroupOrderLabel: 'Total price ({n} diners)',
    billSummaryYourShareLabel: 'Your share of the combined amount',
    billSummaryTipTitle: 'Team appreciation',
    billSummaryTipEncouragementMessage: 'Your tip is shared among the whole team that took care of you today, and it really makes a difference for them — whatever percentage you choose is deeply appreciated.',
    billSummaryTipCustomAmountChip: 'Manual amount',
    billSummaryTipPercentChip: 'Tip percentage',
    billSummaryTipCustomAmountPlaceholder: 'Enter an amount',
    billSummaryTipperCountLabel: '{count} diners tipped today',
    billSummaryTipperCountSingularLabel: 'One diner tipped today',
    billSummaryTipRequiredHint: 'Pick a tip percentage to continue — 0% works too.',
    billSummaryCustomTipMinimumRequiredHint: 'Enter an amount of at least 5% of the bill (₪{amount}) to continue.',
    billSummaryPendingRequestBlocksPaymentMessage: 'You can’t pay while a friend request is still awaiting approval. Cancel it to pay on your own, or wait for your friend’s answer.',
    billSummaryOwnerAddingMemberBlocksPaymentMessage: '{name} is currently adding another friend to the shared account. Payment is paused until the request is answered, so the even split stays fair for everyone.',
    billSummaryItemSharePendingBlocksPaymentMessage: 'You can’t pay while a shared item is still awaiting a response. Cancel the share on the account screen, or wait for your friend’s answer.',
    billSummaryItemShareSharedWithLabel: 'Shared with {name}',
    cancelPendingRequestButton: 'Cancel request',
    billSummaryOwnerCoversInFullMessage: '{name} chose to cover the whole combined bill — there’s nothing for you to pay. If you’d rather pay on your own, you can cancel and pay just your own share.',
    billSummaryTipCustomAmountTooLowMessage: 'Thanks for choosing your own tip amount! Please make it at least 5% of the bill (₪{amount}), so it really helps the team.',
    billSummaryTipDeliveryLabel: 'How will you give the tip?',
    billSummaryTipDeliveryWithPaymentButton: 'With the payment',
    billSummaryTipDeliveryCashButton: 'In cash',
    billSummaryTipDeliveryCashNote: 'You can leave ₪{amount} in cash on the table (for example, in a tip jar, if there is one) or hand it directly to the staff — whatever works for you. Thanks for looking out for our team!',
    billSummaryTipExcludedFromChargeNote: 'The actual charge does not include ₪{amount} tip to be given in cash at the table',
    billSummaryVatNote: 'Price includes VAT',
    billSummaryPaymentPreferenceTitle: 'Payment preference',
    billSummaryCardLabel: 'Mastercard •••• 5555',
    billSummaryCashOption: 'Cash',
    billSummaryCashNote: 'With this option, a waiter will come to you',
    billSummaryCashReasonSubject: 'Request to pay by cash',
    billSummaryCashReasonCoversGroup: 'Also covers {names}',
    billSummarySmsReceiptLabel: 'Receive the receipt by SMS',
    billSummaryPayButton: 'Make payment',
    billSummaryNoTipChargeBadge: 'No tip',
    billSummaryPaymentDoneMessage: 'Your payment went through and the account is closed. We hope to see you again soon.',
    billSummaryPaymentDoneConfirmButton: 'Confirm',
    billSummaryCashConfirmTitle: 'Cash payment',
    billSummaryCashConfirmMessage: 'Once you confirm, a waiter will come to verify and collect the cash payment. While you wait, you won’t be able to keep using the app. You can go back and choose a different payment method, or continue.',
    billSummaryCashPendingMessage: 'Your payment is being checked with our staff. As soon as the waiter confirms the amount received, the account will close and you’ll be taken to your profile.',
    billSummaryReceiptNumberLabel: 'Receipt number:',
    billSummaryCashPendingTitle: 'Waiting for staff confirmation',
    billSummaryCashStageSent: 'Request sent',
    billSummaryCashStageVerifying: 'Staff is checking',
    billSummaryCashStageConfirmed: 'Confirmed',
    billSummaryCashCancelButton: 'Cancel request',
    billSummaryCashCancelReasonTitle: 'What is the reason for cancelling the request?',
    billSummaryCashCancelReasonOption1: 'I meant to pay by card',
    billSummaryCashCancelReasonOption2: 'I picked the wrong payment method',
    billSummaryCashCancelReasonOption3: 'Waiting too long for staff',
    billSummaryCashCancelledByStaffTitle: 'Request cancelled',
    billSummaryCashCancelledByStaffMessage: 'Staff cancelled the cash-payment request. You can choose a payment method again and try once more.',
    billSummaryCashCancelAlreadyResolvedTitle: 'Payment already confirmed',
    billSummaryCashCancelAlreadyResolvedMessage: 'A waiter already confirmed receiving the payment, so the request can no longer be cancelled. This screen will update in a moment.',
    billSummaryCashCancelFailedTitle: "We couldn't cancel the request",
    billSummaryCashCancelFailedMessage: 'Something went wrong cancelling the request. Please try again in a moment.',
    billSummaryCloseFailedTitle: "We couldn't close the account",
    billSummaryCloseFailedMessage: 'Something went wrong closing the account. Please try again in a moment.',
    endVisitConfirmTitle: 'End visit',
    endVisitConfirmMessage: 'This will end your visit to the restaurant. You can keep ordering any time until you do.',
    endVisitConfirmContinueButton: 'Continue',
    endVisitConfirmBackButton: 'Back',
    endVisitReasonTitle: 'Why are you ending your visit?',
    endVisitReasonOption1: "The menu wasn't for me",
    endVisitReasonOption2: "The prices weren't for me",
    endVisitReasonOption3: 'I joined by mistake',
    endVisitReasonOption4: 'I just wanted to browse the menu',
    endVisitReasonOption5: 'I changed my mind and want to leave',
    endVisitReasonOther: 'Other',
    endVisitReasonOtherPlaceholder: 'Write the reason here...',
    endVisitReasonBackButton: 'Back',
    endVisitReasonContinueButton: 'Finish',
    endVisitDoneGreetingPrefix: 'Thank you, ',
    endVisitDoneGreetingFallback: 'Thank you',
    endVisitDoneMessage: 'Your visit has ended. We hope to see you again soon.',
    endVisitFailedTitle: "We couldn't end your visit",
    endVisitFailedMessage: 'Something went wrong ending your visit. Please try again in a moment.',
    sessionClosedTitle: 'This account was closed',
    sessionClosedMessage: 'The account you were connected to has been closed. Scan the QR code again to rejoin.',
    endVisitHasPendingOrdersMessage: "A new order just came in on your account — you can't end your visit right now.",
    endVisitHasUnpaidBalanceMessage: "You have an unpaid balance on the shared account — you can't end your visit right now.",
    accountNoItemsYet: 'No dishes ordered yet.',

    kosherCertified: 'Kosher Certified',
    kosherNotCertified: 'Not Kosher Certified',
    kosherCertificateTitle: 'Kashrut Certificate',
    openCertificatePdf: 'Open certificate (PDF)',
    kosherDisclaimer:
      'Kosher certification status is self-declared by the restaurant and is not verified by Feedbook; for further details, please check directly with restaurant staff or the certifying authority.',
    hoursToday: "Today's hours",
    hoursClosedToday: 'Closed today',
    hoursNotPublished: "This restaurant's operating hours will be published soon.",
    closedLabel: 'Closed',
    cuisineDairy: 'Dairy',
    cuisineMeat: 'Meat',
    cuisineFish: 'Fish',
    cuisineAsian: 'Asian',
    orderPaymentPolicyTitle: 'Order & payment policy',
    paymentPolicyText:
      'All payments at this restaurant are processed directly through Feedbook via a secure payment gateway. The amount you are charged reflects your full order.',
    cancellationPolicyTitle: 'Order cancellation policy',
    cancellationWindowPrefix: 'You can cancel an ordered dish within',
    cancellationWindowSuffix: 'minutes of placing the order',
    cancellationNotAllowed: "Orders can't be canceled at this restaurant.",
    cancellationWindowUnset: "This restaurant's cancellation policy will be published soon.",
    cancellationWindowVariesNote: "The cancellation window is set by each restaurant individually, and may vary from one restaurant to another.",
    tapToEnlarge: 'Enlarge',
    itemShareIconLabel: 'Share',
    itemShareIconAccessibilityLabel: 'Share item with table-mates',
    itemSharePickerTitle: 'Share this item',
    itemSharePickerTitlePlural: 'Share these items',
    itemSharePickerInstruction: "Pick which table-mates to split this item's cost with evenly. Everyone you pick will need to approve it themselves.",
    itemSharePickerInstructionPlural: "Pick which table-mates to split the cost of these items with evenly. Everyone you pick will need to approve it themselves.",
    itemSharePickerEditTitle: 'Manage share',
    itemSharePickerEditInstruction: "Check someone to add them to the share, or uncheck someone to remove them. Any change you make is sent the moment you update.",
    itemSharePickerEditConfirm: 'Update share',
    itemSharePickerEditFailedTitle: "Couldn't update the share",
    itemSharePickerEditFailedMessage: "We couldn't update the share. Please try again.",
    itemSharePickerEmpty: 'No table-mates are available to share with right now.',
    itemSharePickerSelectAll: 'Select all',
    itemSharePickerConfirm: 'Send share request',
    itemSharePickerFailedTitle: "Couldn't share this item",
    itemSharePickerFailedMessage: "We couldn't send the share request. Please try again.",
    itemSharePickerAlreadySharedMessage: 'This item is already shared or has a pending share request.',
    itemSharePickerParticipantLeftMessage: 'One of the people you selected has already paid and left.',
    itemShareStatusPendingLabel: 'Share request pending',
    itemShareStatusResolvedLabel: 'Shared',
    itemShareStatusDeclinedLabel: 'Declined to share',
    itemShareRequestTitle: 'Item share request',
    itemShareRequestMessage: '{name} wants to split an item from the order with you evenly. Approve?',
    itemShareRequestFailedTitle: 'Could not send',
    itemShareRequestFailedMessage: "We couldn't send your response. Please try again.",
    itemShareUnknownItemLabel: 'an item from the order',
    itemShareMultipleItemsLabel: '{count} items from the order',
    itemShareSelectionCountLabel: '{count} dishes selected to share',
    paymentBlockedByItemShareMessage: 'Payment is disabled while an item-share request is still pending approval.',
    sharedItemsSectionTitle: 'Shared items',
    sharedItemsFromLabel: 'Shared by {name}',
    sharedItemsFullPriceLabel: 'Full price',
    sharedItemsMyShareLabel: 'My share',
    sharedItemsCancelButton: 'Cancel share',
    sharedItemsCancelConfirmTitle: 'Cancel this share?',
    sharedItemsCancelConfirmMessageInvitee: "You'll go back to paying for your own order only, with no part of this item. Whoever shared it with you will be notified.",
    sharedItemsCancelFailedTitle: "Couldn't cancel the share",
    sharedItemsCancelFailedMessage: "We couldn't cancel the share. Please try again.",
    itemSharePendingCancelNoticeMessage: "This share request is still awaiting approval. Changed your mind? You can cancel it any time before it's answered.",
  },
} as const;

export type TranslationKey = keyof (typeof translations)['he'];

// Same compile-time key-parity guarantee as the Web Admin's own
// lib/translations.ts (identical mechanism, reused rather than
// reinvented) — a key missing from either block fails the build here,
// naming the exact key, instead of silently rendering `undefined`.
type HeKeys = keyof (typeof translations)['he'];
type EnKeys = keyof (typeof translations)['en'];
type MissingInEn = Exclude<HeKeys, EnKeys>;
type ExtraInEn = Exclude<EnKeys, HeKeys>;
const _assertNoMissingInEn: [MissingInEn] extends [never] ? true : ['keys missing from en:', MissingInEn] = true;
const _assertNoExtraInEn: [ExtraInEn] extends [never] ? true : ['extra keys in en not in he:', ExtraInEn] = true;
void _assertNoMissingInEn;
void _assertNoExtraInEn;

export default translations;
