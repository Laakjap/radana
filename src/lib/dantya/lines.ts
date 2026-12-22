// Everything Dantya can say. Fixed lines, so it can never diagnose, suggest medicine or
// promise a time that our own code didn't check.
import { clock, istDate, addDays } from "../clinic/time";
import { DANTYA, type Lang } from "./config";

const utc = (d: string, o: Intl.DateTimeFormatOptions, loc: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(loc, { ...o, timeZone: "UTC" });

const en = {
  greet: `Hello, this is ${DANTYA.name}, the AI receptionist at ${DANTYA.clinic}. I can book a visit for you. What is your name?`,
  askName: "What is the patient's name?",
  askPhone: "What is your 10-digit mobile number?",
  badPhone: "I didn't get a full mobile number. Please say all 10 digits.",
  askProblem: "What problem should the dentist look at?",
  askWhen: "Which day and time would you like?",
  day: (d: string, now: Date) => {
    const t = istDate(now), full = `${utc(d, { weekday: "long" }, "en-IN")} ${utc(d, { day: "numeric", month: "long" }, "en-IN")}`;
    return d === t ? `today, ${full}` : d === addDays(t, 1) ? `tomorrow, ${full}` : full;
  },
  time: clock,
  or: "or",
  offer: (day: string, times: string) => `I have ${day}, at ${times}. Which one suits you?`,
  notFree: "That time isn't free.",
  closed: "We're closed that day.",
  full: "There's nothing free then.",
  tooFar: "I can book up to 30 days ahead.",
  past: "That time has already passed.",
  none: "I can't find a free time in the next two weeks. Please call reception.",
  confirm: (b: { name: string; phone: string; problem: string; day: string; time: string }) => `Let me check. ${b.name}, mobile ${b.phone}, for ${b.problem}, ${b.day}, at ${b.time}. Shall I book it? Please say yes or no.`,
  yesOrNo: "I haven't booked it yet. Please say yes to book, or tell me what to change.",
  change: "No problem, nothing is booked. What should I change?",
  taken: "Sorry, someone just took that time.",
  booked: (name: string, day: string, time: string) => `Done, ${name}. You're booked for ${day}, at ${time}. See you then.`,
  medical: "I can't advise on that or on medicine. The dentist will check it at your visit.",
  offTopic: "I can only help with booking a visit.",
  urgent: "This sounds urgent, so I won't book a normal visit. Please call the clinic now. If breathing is hard or bleeding is heavy, call 108. I have alerted reception.",
  urgentName: "What is your name?",
  urgentPhone: "What is your mobile number, so they can call you back?",
  urgentDone: "Thank you, reception has your details. Please don't wait for them. Call the clinic now, or 108 if it is severe.",
  again: "Sorry, I didn't catch that.",
};
export type Lines = typeof en;

const H = DANTYA.hindi;
const hi: Lines = {
  greet: `नमस्ते, मैं ${H.name} हूँ, ${H.clinic} की एआई रिसेप्शनिस्ट। मैं आपका अपॉइंटमेंट बुक कर सकती हूँ। आपका नाम क्या है?`,
  askName: "मरीज़ का नाम क्या है?",
  askPhone: "आपका 10 अंकों का मोबाइल नंबर क्या है?",
  badPhone: "मुझे पूरा मोबाइल नंबर नहीं मिला। कृपया पूरे 10 अंक बोलिए।",
  askProblem: "दाँतों में क्या तकलीफ़ है?",
  askWhen: "आप किस दिन और किस समय आना चाहेंगे?",
  day: (d, now) => {
    const t = istDate(now), full = `${utc(d, { weekday: "long" }, "hi-IN")}, ${utc(d, { day: "numeric", month: "long" }, "hi-IN")}`;
    return d === t ? `आज, ${full}` : d === addDays(t, 1) ? `कल, ${full}` : full;
  },
  time: (t) => {
    const h = Number(t.slice(0, 2)), m = t.slice(3), part = h < 12 ? "सुबह" : h < 16 ? "दोपहर" : h < 20 ? "शाम" : "रात";
    return `${part} ${((h + 11) % 12) + 1}${m === "00" ? "" : `:${m}`} बजे`;
  },
  or: "या",
  offer: (day, times) => `${day} को ये समय खाली हैं: ${times}। आपको कौन सा ठीक रहेगा?`,
  notFree: "वह समय खाली नहीं है।",
  closed: "उस दिन क्लिनिक बंद है।",
  full: "उस दिन कोई समय खाली नहीं है।",
  tooFar: "मैं अगले 30 दिनों तक का ही अपॉइंटमेंट बुक कर सकती हूँ।",
  past: "वह समय निकल चुका है।",
  none: "अगले दो हफ़्तों में कोई समय खाली नहीं मिला। कृपया रिसेप्शन पर कॉल करें।",
  confirm: (b) => `एक बार जाँच लेते हैं। नाम ${b.name}, मोबाइल ${b.phone}, तकलीफ़ ${b.problem}, ${b.day}, ${b.time}। क्या मैं बुक कर दूँ? कृपया हाँ या नहीं बोलिए।`,
  yesOrNo: "अभी बुक नहीं हुआ है। बुक करने के लिए हाँ बोलिए, या बताइए क्या बदलना है।",
  change: "कोई बात नहीं, अभी कुछ बुक नहीं हुआ है। क्या बदलना है?",
  taken: "माफ़ कीजिए, वह समय अभी किसी और ने ले लिया।",
  booked: (name, day, time) => `हो गया, ${name} जी। आपका अपॉइंटमेंट ${day}, ${time} का है। धन्यवाद।`,
  medical: "मैं इलाज या दवा की सलाह नहीं दे सकती। डॉक्टर आपको देखकर बताएँगे।",
  offTopic: "मैं सिर्फ़ अपॉइंटमेंट बुक करने में मदद कर सकती हूँ।",
  urgent: "यह गंभीर लग रहा है, इसलिए मैं सामान्य अपॉइंटमेंट बुक नहीं करूँगी। कृपया अभी क्लिनिक को कॉल करें। साँस लेने में दिक्कत हो या खून ज़्यादा बह रहा हो, तो 108 पर कॉल करें। मैंने रिसेप्शन को बता दिया है।",
  urgentName: "आपका नाम क्या है?",
  urgentPhone: "आपका मोबाइल नंबर क्या है, ताकि वे आपको कॉल कर सकें?",
  urgentDone: "धन्यवाद, रिसेप्शन के पास आपकी जानकारी है। उनके कॉल का इंतज़ार न करें। अभी क्लिनिक को कॉल करें, या हालत गंभीर हो तो 108 पर।",
  again: "माफ़ कीजिए, मैं समझ नहीं पाई।",
};
export const LINES: Record<Lang, Lines> = { en, hi };
