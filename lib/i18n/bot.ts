/**
 * What the Telegram bot says, in English and Amharic (HTML parse mode).
 * Pure, so a test can check both languages stay complete.
 * The chat's language comes from `telegram_prefs` (getBotLang).
 */
import type { Lang } from "@/lib/i18n";

const en = {
  // ---- buttons
  playButton: "⚽ Play GebetaSoccer",
  playRoundButton: "⚽ Play this round",
  browserButton: "🌐 Open in my web browser",
  openChallengeButton: (code: string) => `Open challenge ${code}`,
  sharePhoneButton: "📱 Share my phone number",
  // ---- /start
  welcome: "👋 Welcome to <b>GebetaSoccer</b>!\n\nPredict the biggest matches and win the pot. Tap the button to play right here in Telegram 👇",
  challenged: "🤝 You've been challenged on <b>GebetaSoccer</b>! Tap below to see the matches and the stake.",
  readyRound: "🎯 Ready to predict? Tap below to open this round right here in Telegram. If you are new, we set you up in one tap.",
  linkExpired: "⌛ This verification link has expired. Go back to GebetaSoccer and tap <b>Verify with Telegram</b> again.",
  confirmShare: "To confirm your GebetaSoccer account, tap the button below to share your phone number. 👇",
  unknownCommand: "Send /help to see what I can do.",
  tapToPlay: "Tap to play 👇",
  // ---- the shared phone number
  shareOwn: "Please share <b>your own</b> number using the button below.",
  notEthiopian: "New accounts made here need an Ethiopian mobile number (+251…). Players outside Ethiopia sign up on the website and pick their country there: gebetasoccer.com/register",
  numberOnOtherTelegram: "❌ This number's account is already linked to a different Telegram account. Contact support if that's wrong.",
  telegramTaken: "❌ This Telegram account is already linked to another GebetaSoccer player.",
  oneMoreThing: "👍 Got your number. One more thing before we make your account:",
  accountReady: (name: string, ageKnown: boolean) =>
    `✅ Welcome to <b>GebetaSoccer</b>, ${name}! Your account is ready: no password needed.\n\n${ageKnown ? "Your age is confirmed, so you can play right away." : "The app will ask for your date of birth once (18+ only), then you can play."}`,
  notAvailableHere: "Sorry, GebetaSoccer is not available in your country yet.",
  needUnitsAbroad: (support: string) =>
    `💰 <b>To play, add Units from your wallet.</b>

Open the app → Wallet → Pay with crypto (USDT or USDC). Minimum 10 Units. 1 Unit costs a few dollars, the exact price is shown there.

Questions? Contact ${support} on Telegram.`,
  needUnits: (support: string, telebirr: string, cbe: string, holder: string) =>
    `💰 <b>To play you need money in your wallet</b> (minimum 1,000 ETB = 5 Units).\n\n1️⃣ Send the money to one of these:\n📱 Telebirr: <code>${telebirr}</code>\n🏦 CBE account: <code>${cbe}</code>${holder ? `\nName: <b>${holder}</b>` : ""}\n\n2️⃣ Send a screenshot of the receipt as a photo to our bot @GebetaSoccerbot. It goes privately to our admin.\nHelp from a person: ${support}\n\n3️⃣ The admin checks it and adds your money. I send you a message right away.\n\nSend only to the numbers above. We never ask for your PIN or password.`,
  pictureReceived: (hasAccount: boolean) =>
    `✅ Your picture reached our team.\n\nIf it is a payment receipt, we check it and add your money; you get a message from me when it is done.${hasAccount ? "" : "\n\nYou don't have an account yet: send /start to make one."}`,
  pictureOnly: "Please send the receipt as a <b>photo</b> (screenshot) or a PDF.",
  pictureTooMany: (support: string) => `You sent many pictures. Please wait an hour, or message our admin: ${support}`,
  pictureFailed: (support: string) => `Sorry, I couldn't pass your picture on. Please send it to our admin yourself: ${support}`,
  createFailed: "Sorry, I couldn't create your account just now. Please try again in a minute, or message support.",
  phoneTakenOver: (name: string) =>
    `✅ Your phone is confirmed and linked to <b>${name}</b>. The app opens straight into your account from now on.\n\nFor safety the old password was removed. You can set a new one in Profile, or use “Forgot password” (a code comes here in Telegram).`,
  linkedTo: (name: string) => `✅ Linked to <b>${name}</b>. The app opens straight into your account from now on.`,
  numberMismatch: (telegram: string, account: string) =>
    `❌ This Telegram account's number${telegram ? ` (${telegram})` : ""} doesn't match the number on your GebetaSoccer account${account ? ` (${account})` : ""}.\n\nUse the Telegram account registered with the same phone number, or contact support.`,
  verified: (name: string) => `✅ <b>Verified!</b> Welcome, ${name}.`,
  readyToPlay: "You're ready to play — here in Telegram or on the website. 👇",
  connected: "✅ Telegram connected to your GebetaSoccer account. Results, wins and wallet updates will arrive here.",
  lastStep: "✅ Your GebetaSoccer account is ready.\n\nLast step: tap <b>Share my phone number</b> below to confirm it's your number. 👇",
  // ---- sign-up in the chat (age, then phone)
  askAge:
    "👋 Welcome to <b>GebetaSoccer</b>! Let's set you up in two quick steps.\n\n1️⃣ GebetaSoccer is only for adults. <b>Are you 18 or older?</b> Tap a button below 👇\n\nበአማርኛ ለመቀጠል /amharic ይላኩ።",
  adultButton: "✅ Yes, I am 18 or older",
  minorButton: "❌ No, I am under 18",
  askPhone: "✅ Thanks!\n\n2️⃣ Now tap the big button <b>📱 Share my phone number</b> below, then <b>Share contact</b>. Telegram confirms the number is yours, so you don't need a password.",
  remindPhone: "Almost done: tap the button <b>📱 Share my phone number</b> at the bottom. Typing the number does not work.\n\nNo button? Tap the small square icon next to the message box.",
  remindAge: "To finish your account, tell me: <b>are you 18 or older?</b> Tap a button below.",
  signupReminder: "👋 Your <b>GebetaSoccer</b> account is not finished yet. It takes one minute. Ask me here if something is not clear.",
  // No payment numbers in this message: players are sent to the admin's Telegram handle instead.
  depositNudge: (contact: string = "@sofoniasmengistu") =>
    `👋 Hello! You joined <b>GebetaSoccer</b> but have not added Units yet.\n\n1 Unit = 200 ETB. To start, add at least 1,000 ETB (5 Units).\n\nTo add Units, please contact <b>${contact}</b> on Telegram and tell us your GebetaSoccer username. We will help you.\n\nThen play: challenge a friend, join a round, or try the <b>free Daily Quiz</b>.\nNo more reminders? Send /stop. (18+ only. Play responsibly.)`,
  depositNudgeUsd: (usdPerUnit: number) =>
    `👋 Hello! You joined <b>GebetaSoccer</b> but have not added Units yet.\n\n1 Unit = $${Number(usdPerUnit).toFixed(2)}. Add at least 10 Units (about $${(Number(usdPerUnit) * 10).toFixed(2)}) with crypto:\n\n1️⃣ Open Wallet in the app and tap <b>Pay with crypto</b>.\n2️⃣ Choose your Units and your coin (USDT, TON, BTC, ETH and more).\n3️⃣ Your Units are added automatically once the payment is confirmed.\n\nThen play: challenge a friend, join a round, or try the <b>free Daily Quiz</b>.\nNo more reminders? Send /stop. (18+ only. Play responsibly.)`,
  nudgeStopped: "✅ Done. I will not send you these reminders any more. You can still use /deposit and play any time.",
  browserLogin: "🌐 Tap below to open GebetaSoccer in your phone's or computer's web browser, already logged in. No password needed.",
  under18: "Sorry, GebetaSoccer is only for players aged <b>18 or older</b>, so I can't open an account for you.\n\nIf you tapped by mistake, send /start.",
  // ---- "Open Telegram app to log in"
  loginExpired: "⌛ This login has expired. Go back to GebetaSoccer and tap <b>Open Telegram app to log in</b> again.",
  loginUnknown: "I don't know this Telegram account yet. Send /start here to create your GebetaSoccer account in the chat (no password needed), then try the login again.",
  loginAsk: (name: string) => `🔐 <b>Log in to GebetaSoccer as ${name}?</b>\n\nTap the number that is shown on the website screen. If you did NOT just ask to log in, ignore this message.`,
  loginInvalid: "This login is no longer valid.",
  loginApproved: "✅ Approved. Go back to the website: you are being logged in.",
  loginApprovedShort: "Approved",
  loginWrong: "❌ That is not the number on the website. The login was cancelled for your safety.",
  loginWrongShort: "Wrong number",
  // ---- password reset and support
  resetCode: (name: string, code: string, minutes: number) =>
    `🔑 <b>GebetaSoccer password reset</b>\n\nYour reset code for <b>${name}</b> is:\n\n<b><code>${code}</code></b>\n\nType it on the website within ${minutes} minutes. Never share this code with anyone, not even someone saying they are GebetaSoccer staff.\n\nDidn't ask for it? Ignore this message; your password stays the same.`,
  supportReply: (id: number) => `💬 <b>GebetaSoccer support</b> (request #${id})`,
};

export type BotText = typeof en;

const am: BotText = {
  playButton: "⚽ ገበታሶከርን ይጫወቱ",
  playRoundButton: "⚽ ይህን ዙር ይጫወቱ",
  browserButton: "🌐 በድረ-ገጽ (ብራውዘር) ክፈት",
  openChallengeButton: (code) => `ቻሌንጅ ${code} ክፈት`,
  sharePhoneButton: "📱 ስልክ ቁጥሬን አጋራ",
  welcome: "👋 እንኳን ወደ <b>ገበታሶከር</b> በደህና መጡ!\n\nትልልቅ ጨዋታዎችን ይገምቱና ገንዳውን ያሸንፉ። እዚሁ ቴሌግራም ላይ ለመጫወት ቁልፉን ይንኩ 👇",
  challenged: "🤝 በ<b>ገበታሶከር</b> ተፈትነዋል! ጨዋታዎቹንና ውርርዱን ለማየት ከታች ይንኩ።",
  readyRound: "🎯 ለመገመት ተዘጋጅተዋል? ይህን ዙር እዚሁ ቴሌግራም ላይ ለመክፈት ከታች ይንኩ። አዲስ ከሆኑ በአንድ ንክኪ እናዘጋጅዎታለን።",
  linkExpired: "⌛ ይህ የማረጋገጫ ሊንክ ጊዜው አልፎበታል። ወደ ገበታሶከር ተመልሰው <b>Verify with Telegram</b>ን እንደገና ይንኩ።",
  confirmShare: "የገበታሶከር መለያዎን ለማረጋገጥ ከታች ያለውን ቁልፍ ነክተው ስልክ ቁጥርዎን ያጋሩ። 👇",
  unknownCommand: "ምን ማድረግ እንደምችል ለማየት /help ይላኩ።",
  tapToPlay: "ለመጫወት ይንኩ 👇",
  shareOwn: "እባክዎ ከታች ባለው ቁልፍ <b>የራስዎን</b> ቁጥር ያጋሩ።",
  notEthiopian: "እዚህ አዲስ አካውንት ለመክፈት የኢትዮጵያ ሞባይል ቁጥር (+251…) ያስፈልጋል። ከውጭ የሚጫወቱ በድረ-ገጹ ላይ አገራቸውን መርጠው ይመዝገቡ።",
  numberOnOtherTelegram: "❌ የዚህ ቁጥር መለያ ከሌላ ቴሌግራም አካውንት ጋር ተገናኝቷል። ስህተት ከሆነ ድጋፍን ያግኙ።",
  telegramTaken: "❌ ይህ ቴሌግራም አካውንት ከሌላ የገበታሶከር ተጫዋች ጋር ተገናኝቷል።",
  oneMoreThing: "👍 ቁጥርዎ ደርሶናል። መለያዎን ከመክፈታችን በፊት አንድ ተጨማሪ ነገር፦",
  accountReady: (name, ageKnown) =>
    `✅ እንኳን ወደ <b>ገበታሶከር</b> በደህና መጡ፣ ${name}! መለያዎ ተዘጋጅቷል፦ የይለፍ ቃል አያስፈልግም።\n\n${ageKnown ? "ዕድሜዎ ተረጋግጧል፣ አሁኑኑ መጫወት ይችላሉ።" : "መተግበሪያው የትውልድ ቀንዎን አንድ ጊዜ ይጠይቃል (18+ ብቻ)፣ ከዚያ መጫወት ይችላሉ።"}`,
  notAvailableHere: "ይቅርታ፣ ገበታሶከር እስካሁን በአገርዎ አይገኝም።",
  needUnitsAbroad: (support) =>
    `💰 <b>ለመጫወት ዩኒት ወደ ዋሌትዎ ያስገቡ።</b>

መተግበሪያውን ይክፈቱ → ዋሌት → በክሪፕቶ ይክፈሉ (USDT ወይም USDC)። ቢያንስ 10 ዩኒት። ትክክለኛው ዋጋ እዚያ ይታያል።

ጥያቄ ካለዎት ${support} በቴሌግራም ያግኙ።`,
  needUnits: (support, telebirr, cbe, holder) =>
    `💰 <b>ለመጫወት ዋሌትዎ ውስጥ ገንዘብ ያስፈልጋል</b> (ዝቅተኛው 1,000 ብር = 5 ዩኒት)።\n\n1️⃣ ገንዘቡን ከእነዚህ ወደ አንዱ ይላኩ፦\n📱 ቴሌብር፦ <code>${telebirr}</code>\n🏦 የንግድ ባንክ (CBE) ሒሳብ፦ <code>${cbe}</code>${holder ? `\nስም፦ <b>${holder}</b>` : ""}\n\n2️⃣ የደረሰኙን ስክሪንሾት በፎቶ ለቦታችን @GebetaSoccerbot ይላኩ። በግል ለአስተዳዳሪያችን ይደርሳል።\nየሰው እርዳታ፦ ${support}\n\n3️⃣ አስተዳዳሪው አረጋግጦ ገንዘቡን ይጨምርልዎታል። ወዲያው መልዕክት እልክልዎታለሁ።\n\nከላይ ላሉት ቁጥሮች ብቻ ይላኩ። ፒን ወይም የይለፍ ቃልዎን በጭራሽ አንጠይቅም።`,
  pictureReceived: (hasAccount) =>
    `✅ ፎቶዎ ለቡድናችን ደርሷል።\n\nየክፍያ ደረሰኝ ከሆነ አረጋግጠን ገንዘቡን እንጨምርልዎታለን፤ ሲጠናቀቅ መልዕክት እልክልዎታለሁ።${hasAccount ? "" : "\n\nገና መለያ የለዎትም፦ ለመክፈት /start ይላኩ።"}`,
  pictureOnly: "እባክዎ ደረሰኙን በ<b>ፎቶ</b> (ስክሪንሾት) ወይም በPDF ይላኩ።",
  pictureTooMany: (support) => `ብዙ ፎቶዎች ልከዋል። ከአንድ ሰዓት በኋላ ይሞክሩ ወይም ለአስተዳዳሪው ይጻፉ፦ ${support}`,
  pictureFailed: (support) => `ይቅርታ፣ ፎቶዎን ማስተላለፍ አልቻልኩም። እባክዎ ለአስተዳዳሪያችን ራስዎ ይላኩት፦ ${support}`,
  createFailed: "ይቅርታ፣ አሁን መለያዎን መክፈት አልቻልኩም። ከአንድ ደቂቃ በኋላ እንደገና ይሞክሩ ወይም ለድጋፍ ይጻፉ።",
  phoneTakenOver: (name) =>
    `✅ ስልክዎ ተረጋግጦ ከ<b>${name}</b> ጋር ተገናኝቷል። ከአሁን በኋላ መተግበሪያው በቀጥታ ወደ መለያዎ ይከፈታል።\n\nለደህንነት ሲባል የቀድሞው የይለፍ ቃል ተወግዷል። በፕሮፋይል ውስጥ አዲስ ማዘጋጀት ወይም “Forgot password” መጠቀም ይችላሉ (ኮዱ እዚህ ቴሌግራም ላይ ይደርሳል)።`,
  linkedTo: (name) => `✅ ከ<b>${name}</b> ጋር ተገናኝቷል። ከአሁን በኋላ መተግበሪያው በቀጥታ ወደ መለያዎ ይከፈታል።`,
  numberMismatch: (telegram, account) =>
    `❌ የዚህ ቴሌግራም አካውንት ቁጥር${telegram ? ` (${telegram})` : ""} በገበታሶከር መለያዎ ላይ ካለው ቁጥር${account ? ` (${account})` : ""} ጋር አይመሳሰልም።\n\nበተመሳሳይ ስልክ ቁጥር የተመዘገበውን ቴሌግራም ይጠቀሙ ወይም ድጋፍን ያግኙ።`,
  verified: (name) => `✅ <b>ተረጋግጧል!</b> እንኳን ደህና መጡ፣ ${name}።`,
  readyToPlay: "ለመጫወት ዝግጁ ነዎት — እዚህ ቴሌግራም ላይ ወይም በድረ-ገጹ። 👇",
  connected: "✅ ቴሌግራም ከገበታሶከር መለያዎ ጋር ተገናኝቷል። ውጤቶች፣ ያሸነፉት ሽልማትና የዋሌት ለውጦች እዚህ ይደርስዎታል።",
  lastStep: "✅ የገበታሶከር መለያዎ ተዘጋጅቷል።\n\nየመጨረሻው ደረጃ፦ ቁጥሩ የእርስዎ መሆኑን ለማረጋገጥ ከታች <b>ስልክ ቁጥሬን አጋራ</b>ን ይንኩ። 👇",
  askAge:
    "👋 እንኳን ወደ <b>ገበታሶከር</b> በደህና መጡ! መለያ ለመክፈት ሁለት አጭር ደረጃዎች ብቻ ነው።\n\n1️⃣ ገበታሶከር ለአዋቂዎች ብቻ ነው። <b>ዕድሜዎ 18 ወይም ከዚያ በላይ ነው?</b> ከታች ያለውን ቁልፍ ይንኩ 👇\n\nFor English send /english",
  adultButton: "✅ አዎ፣ 18 ወይም ከዚያ በላይ ነኝ",
  minorButton: "❌ አይ፣ ከ18 በታች ነኝ",
  askPhone: "✅ እናመሰግናለን!\n\n2️⃣ አሁን ከታች ያለውን ትልቁን ቁልፍ <b>📱 ስልክ ቁጥሬን አጋራ</b> ይንኩ፤ ከዚያ <b>Share contact</b> ይንኩ። ቁጥሩ የእርስዎ መሆኑን ቴሌግራም ያረጋግጣል፣ የይለፍ ቃል አያስፈልግም።",
  remindPhone: "ሊጠናቀቅ ነው፦ ከታች ያለውን <b>📱 ስልክ ቁጥሬን አጋራ</b> ቁልፍ ይንኩ። ቁጥሩን መጻፍ አይሰራም።\n\nቁልፉ አይታይም? ከመልዕክት መጻፊያው አጠገብ ያለውን ትንሽ አራት ማዕዘን ምልክት ይንኩ።",
  remindAge: "መለያዎን ለመጨረስ <b>ዕድሜዎ 18 ወይም ከዚያ በላይ ነው?</b> ከታች ያለውን ቁልፍ ይንኩ።",
  signupReminder: "👋 የ<b>ገበታሶከር</b> መለያዎ ገና አልተጠናቀቀም። አንድ ደቂቃ ብቻ ይወስዳል። ያልገባዎት ነገር ካለ እዚሁ ይጠይቁኝ።",
  depositNudge: (contact = "@sofoniasmengistu") =>
    `👋 ሰላም! <b>ገበታሶከርን</b> ተቀላቅለዋል፣ ግን ገና ዩኒት አላስገቡም።\n\n1 ዩኒት = 200 ብር። ለመጀመር ቢያንስ 1,000 ብር (5 ዩኒት) ያስገቡ።\n\nዩኒት ለመጨመር እባክዎ በቴሌግራም <b>${contact}</b> ያነጋግሩ፤ የገበታሶከር የተጠቃሚ ስምዎን ይንገሩን፣ እኛም እንረዳዎታለን።\n\nከዚያ ይጫወቱ፦ ጓደኛዎን ይፈትኑ፣ ዙር ይቀላቀሉ ወይም <b>ነጻውን ዕለታዊ ጥያቄ</b> ይሞክሩ።\nማስታወሻ አይፈልጉም? /stop ይላኩ። (ከ18 ዓመት በላይ ብቻ። በኃላፊነት ይጫወቱ።)`,
  depositNudgeUsd: (usdPerUnit) =>
    `👋 ሰላም! <b>ገበታሶከርን</b> ተቀላቅለዋል፣ ግን ገና ዩኒት አላስገቡም።\n\n1 ዩኒት = $${Number(usdPerUnit).toFixed(2)}። ቢያንስ 10 ዩኒት (ወደ $${(Number(usdPerUnit) * 10).toFixed(2)}) በክሪፕቶ ያስገቡ፦\n\n1️⃣ በመተግበሪያው ዋሌትን ከፍተው <b>Pay with crypto</b> ይጫኑ።\n2️⃣ ዩኒትዎን እና ኮይንዎን (USDT፣ TON፣ BTC፣ ETH እና ሌሎች) ይምረጡ።\n3️⃣ ክፍያው ሲረጋገጥ ዩኒቶችዎ በራስ-ሰር ይጨመራሉ።\n\nከዚያ ይጫወቱ፦ ጓደኛዎን ይሞግቱ፣ ዙር ይቀላቀሉ፣ ወይም <b>ነጻውን የዕለት ጥያቄ</b> ይሞክሩ።\nማስታወሻ አይፈልጉም? /stop ይላኩ። (ከ18 ዓመት በላይ ብቻ። በኃላፊነት ይጫወቱ።)`,
  nudgeStopped: "✅ ተጠናቀቀ። ከዚህ በኋላ እነዚህን ማስታወሻዎች አልልክልዎትም። አሁንም በማንኛውም ጊዜ /deposit ተጠቅመው መጫወት ይችላሉ።",
  browserLogin: "🌐 ገበታሶከርን በስልክዎ ወይም በኮምፒውተርዎ ብራውዘር፣ ገብተው ለመክፈት ከታች ይንኩ። የይለፍ ቃል አያስፈልግም።",
  under18: "ይቅርታ፣ ገበታሶከር ዕድሜያቸው <b>18 እና ከዚያ በላይ</b> ለሆኑ ብቻ ስለሆነ መለያ ልከፍትልዎ አልችልም።\n\nበስህተት ከነኩ /start ይላኩ።",
  loginExpired: "⌛ ይህ መግቢያ ጊዜው አልፎበታል። ወደ ገበታሶከር ተመልሰው <b>Open Telegram app to log in</b>ን እንደገና ይንኩ።",
  loginUnknown: "ይህን ቴሌግራም አካውንት ገና አላውቀውም። እዚህ ውይይት ውስጥ የገበታሶከር መለያ ለመክፈት /start ይላኩ (የይለፍ ቃል አያስፈልግም)፣ ከዚያ እንደገና ይግቡ።",
  loginAsk: (name) => `🔐 <b>እንደ ${name} ወደ ገበታሶከር ይግቡ?</b>\n\nበድረ-ገጹ ስክሪን ላይ የሚታየውን ቁጥር ይንኩ። መግባት ካልጠየቁ ይህን መልዕክት ችላ ይበሉ።`,
  loginInvalid: "ይህ መግቢያ ከአሁን በኋላ አይሰራም።",
  loginApproved: "✅ ጸድቋል። ወደ ድረ-ገጹ ይመለሱ፦ እየገቡ ነው።",
  loginApprovedShort: "ጸድቋል",
  loginWrong: "❌ ይህ በድረ-ገጹ ላይ ያለው ቁጥር አይደለም። ለደህንነትዎ ሲባል መግቢያው ተሰርዟል።",
  loginWrongShort: "የተሳሳተ ቁጥር",
  resetCode: (name, code, minutes) =>
    `🔑 <b>የገበታሶከር የይለፍ ቃል መቀየሪያ</b>\n\nለ<b>${name}</b> የመቀየሪያ ኮድዎ፦\n\n<b><code>${code}</code></b>\n\nበ${minutes} ደቂቃ ውስጥ ድረ-ገጹ ላይ ያስገቡት። የገበታሶከር ሰራተኛ ነኝ ለሚል ሰው እንኳ ይህን ኮድ አያጋሩ።\n\nእርስዎ አልጠየቁም? ይህን መልዕክት ችላ ይበሉ፤ የይለፍ ቃልዎ አይቀየርም።`,
  supportReply: (id) => `💬 <b>የገበታሶከር ድጋፍ</b> (ጥያቄ #${id})`,
};

export const BOT_TEXT: Record<Lang, BotText> = { en, am };
