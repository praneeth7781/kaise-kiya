import { createContext, useContext } from 'react'
import { stories } from './lesson.js'
import { methods } from './coaching.js'
import { phaseTitles } from './practice.js'
import { learners } from './workbook.js'

const labels = {
  pageTitle: ['आज का अभ्यास', 'Today’s practice'],
  description: ['हिंदी या Hinglish में बोलकर गणित का अपना तरीका समझाएँ।', 'Practise multiplication by explaining your method in English.'],
  home: ['Kaise Kiya? होम', 'Kaise Kiya? home'],
  install: ['ऐप इंस्टॉल करें', 'Install app'],
  installShare: ['Safari में शेयर बटन दबाएँ।', 'In Safari, tap Share.'],
  installHome: ['“होम स्क्रीन पर जोड़ें” चुनें।', 'Choose Add to Home Screen.'],
  installAdd: ['“वेब ऐप के रूप में खोलें” दिखे तो उसे चालू करें। फिर “जोड़ें” दबाएँ।', 'Turn on Open as Web App if shown, then tap Add.'],
  installMenu: ['ब्राउज़र का मेन्यू खोलकर “ऐप इंस्टॉल करें” चुनें।', 'Open the browser menu and choose Install app.'],
  soundOn: ['आवाज़ चालू करें', 'Turn sound on'],
  soundOff: ['आवाज़ बंद करें', 'Turn sound off'],
  books: ['मेरी कॉपी', 'My notebook'],
  storageError: ['इस डिवाइस पर अभ्यास सेव नहीं हो पाया।', 'We couldn’t save your practice on this device.'],
  offline: ['इंटरनेट बंद है। अभी लिखकर या एक-एक कदम में अभ्यास करो।', 'You’re offline. Type your answer or try a step at a time.'],
  back: ['वापस', 'Back'],
  heading: ['आज कहाँ चलें?', 'Where shall we go today?'],
  intro: ['हिंदी या Hinglish में बोलो। तुम्हारे तरीके से गणित सीखेंगे।', 'Explain your thinking in English. We’ll use your method to practise maths.'],
  listen: ['सवाल सुनो', 'Listen'],
  shuffle: ['सवाल बदलो', 'Shuffle'],
  custom: ['अपना सवाल', 'My question'],
  resume: ['जहाँ छोड़ा था, वहाँ से शुरू करो', 'Pick up where you left off'],
  newPractice: ['नया अभ्यास शुरू करो', 'Start a new round'],
  start: ['शुरू करें', 'Start'],
  teach: ['चीकू को सिखाओ', 'Teach Chiku'],
  writeStep: ['ये कदम कॉपी में कैसे लिखोगे?', 'How would you write this step?'],
  showStep: ['लिखकर दिखाओ', 'Show me the step'],
  stepShown: ['ऐप ने कदम लिखकर दिखाया।', 'The app showed this step.'],
  yourLine: ['तुमने लिखा', 'Your maths line'],
  tryAgain: [label => `नए सवाल में फिर वही तरीका आज़माओ। ${label}।`,
    label => `Try your last method on a new question. ${label}.`],
  countExtras: ['इस बार भी दाम बढ़ाकर देखो। हर बार कितने ज़्यादा गिने? और कुल कितने?', 'Try rounding up again. How much extra per item? How much in all?'],
  howToStart: ['मैं चीकू हूँ। चलो, मुझे बताओ तुम हिसाब कैसे करोगे!', 'I’m Chiku. Press Start, then tell me how you’d work it out.'],

  finishedPrompt: ['शाबाश! आज का अभ्यास पूरा हुआ।', 'Well done! You’ve finished today’s practice.'],
  retryPrompt: ['अभी तुम्हारी बात जाँच नहीं पाए। फिर कोशिश करो।', 'We couldn’t check your answer. Please try again.'],
  nextCue: ['आगे जाने के लिए अगला सवाल बोलो।', 'Say “next question” to continue.'],
  noMic: ['इस ब्राउज़र में माइक उपलब्ध नहीं है। जवाब लिखकर भी दे सकते हो।', 'This browser can’t use the mic. You can type your answer.'],
  unclearStory: ['एक दाम और एक गिनती बोलो, जैसे “तीस रुपये की चार कॉपियाँ”।', 'Say one price and one quantity, like “four notebooks at thirty rupees each”.'],
  methodFirst: ['पहले अपना तरीका बताओ।', 'Explain your method first.'],
  micStop: ['बोलना पूरा हुआ', 'Finish speaking'],
  micStart: ['माइक चालू करें', 'Turn on microphone'],
  listening: ['सुन रहे हैं…', 'Listening…'],
  sayAnother: ['“एक और सवाल” बोलो', 'Say “one more question”'],
  sayTeach: ['“चीकू को सिखाओ” या “एक और सवाल” बोलो', 'Say “teach Chiku” or “one more question”'],
  sameMethod: ['यही तरीका फिर आज़माओ', 'Try this method again'],
  onYourOwn: ['अब खुद करो', 'Try it on your own'],
  review: ['अपना अभ्यास देखो', 'Review your work'],
  sayNext: ['या बोलो “अगला सवाल”', 'Or say “next question”'],
  checking: ['तुम्हारा तरीका समझ रहे हैं…', 'Checking your method…'],
  finishing: ['बात सुन ली…', 'Got it…'],
  speak: ['बोलकर बताओ', 'Say your answer'],
  skipWait: ['इंतज़ार छोड़ो, एक-एक कदम सीखो', 'Skip the wait and try it step by step'],
  pause: ['बोलकर थोड़ा रुको या माइक दबाओ।', 'Pause or tap the mic when you finish.'],
  tapToStop: ['बात पूरी हो जाए तो माइक दबाओ।', 'Tap the mic when you finish.'],
  sayStep: ['माइक दबाओ और इस कदम का जवाब बोलो।', 'Tap the mic and give your answer for this step.'],
  explain: ['बोलकर या लिखकर अपना तरीका बताओ।', 'Explain how you worked it out by speaking or typing.'],
  youSaid: ['तुमने कहा', 'You said'],
  missingKey: ['ऑनलाइन शिक्षक के लिए सर्वर पर API key चाहिए। एक-एक कदम करके देखो।', 'The online tutor needs a server API key. Try solving it step by step.'],
  retry: ['फिर कोशिश करें', 'Try again'],
  replay: ['फिर से सुनें', 'Listen again'],
  hint: ['हिंट लो', 'Get a hint'],
  closeTyping: ['बंद करो', 'Close'],
  type: ['लिखकर बताएँ', 'Type answer'],
  typeLabel: ['अपना जवाब हिंदी या Hinglish में लिखो', 'Type your answer in English'],
  send: ['जवाब भेजें', 'Send answer'],
  check: ['जाँचो', 'Check'],
  eraseDigit: ['पिछला अक्षर मिटाओ', 'Delete previous character'],
  changeMethod: ['दूसरा तरीका', 'Another way'],
  stepByStep: ['एक-एक कदम सीखो', 'Learn step by step'],
  original: ['मूल सवाल सुनें', 'Hear the original question'],
  restart: ['फिर से करो', 'Start over'],

  customTitle: ['अपना सवाल बनाओ', 'Make a question'],
  methodTitle: ['कैसे करना है?', 'How would you like to solve it?'],
  eraseTitle: ['इस कॉपी का अभ्यास मिटाएँ?', 'Clear this notebook?'],
  replaceTitle: ['नया अभ्यास शुरू करें?', 'Start a new round?'],
  restartTitle: ['यह सवाल फिर से करें?', 'Start this question over?'],
  storyExample: ['दाम और गिनती बोलो। जैसे “पैंतीस रुपये की चार कॉपियाँ”।', 'Say the price and quantity, like “four notebooks at thirty-five rupees each”.'],
  speakStory: ['बोलकर सवाल बनाओ', 'Say your question'],
  item: ['सामान', 'Item'],
  price: ['दाम (₹)', 'Price (₹)'],
  quantity: ['गिनती', 'Quantity'],
  range: ['दाम 11 से 99 और गिनती 2 से 9 के बीच रखो।', 'Choose a price from 11 to 99 and a quantity from 2 to 9.'],
  selectStory: ['यह सवाल चुनो', 'Use this question'],
  methodIntro: ['इस सवाल को शुरू से, एक-एक कदम करके हल करेंगे।', 'We’ll start this question from the beginning and solve it one step at a time.'],
  eraseBody: ['इस डिवाइस पर इस कॉपी के सारे अभ्यास मिट जाएँगे।', 'This will erase all practice in this notebook on this device.'],
  replaceBody: ['अधूरा अभ्यास हट जाएगा। पुराने पूरे किए हुए सवाल सहेजे रहेंगे।', 'You’ll lose your unfinished practice. Completed work will stay in your notebook.'],
  restartBody: ['सिर्फ़ इस सवाल के कदम मिटेंगे।', 'Only the steps for this question will be erased.'],
  erase: ['मिटाएँ', 'Erase'],

  unitPrice: [
    (item, rate) => ({
      mangoes: `आम ₹${rate} किलो हैं।`, notebooks: `एक कॉपी ₹${rate} की है।`, tickets: `एक टिकट ₹${rate} का है।`
    })[item],
    (item, rate) => ({
      mangoes: `Mangoes cost ₹${rate} a kilo.`, notebooks: `One notebook costs ₹${rate}.`, tickets: `One ticket costs ₹${rate}.`
    })[item]
  ],
  chooseMethod: ['अपना तरीका चुनो', 'Choose your method'],
  guided: ['एक-एक कदम बोलकर बताओ।', 'Talk through one step at a time.'],
  solo: ['कॉपी में हल करो। फिर जवाब और तरीका बोलो।', 'Solve it on paper. Then share your answer and method.'],
  firstHint: ['जो मन में सोचा, वैसे ही बोलो', 'Tell us what you thought'],
  secondHint: ['तुम्हारे तरीके से नया सवाल', 'Use your method on a new question'],
  thirdHint: ['बिना इशारे के कोशिश करो', 'Try it without hints'],
  progressLabel: ['अभ्यास की प्रगति', 'Practice progress'],
  steps: ['अभ्यास के कदम', 'Practice steps'],
  progress: ['तुम्हारी प्रगति', 'Your progress'],
  completed: ['पूरे हुए सवाल', 'Questions completed'],
  commands: ['बोलकर भी कह सकते हो', 'You can also say'],
  repeatHint: ['“फिर से सुनाओ” · “हिंट दो”', '“Repeat” · “Give me a hint”'],
  changeNext: ['“दूसरा तरीका” · “अगला सवाल”', '“Another way” · “Next question”'],
  teachDouble: ['“डबल करके सिखाओ”', '“Teach me doubling”'],
  previous: ['पिछला तरीका देखो', 'See your previous method'],
  yourMethod: ['तुम्हारा तरीका', 'Your method'],
  yourWork: ['तुम्हारा हिसाब', 'Your work'],
  hearSteps: ['कदम सुनो', 'Hear steps'],
  answer: ['तुम्हारा जवाब', 'Your answer'],
  correction: ['सुधार', 'Correction'],
  unclear: ['यह कदम समझाओ।', 'Explain this step.'],
  retracted: ['तुमने यह कदम बदल दिया।', 'You changed this step.'],
  step: ['कदम', 'Step'],
  conversation: ['तुम्हारी बातचीत', 'Your conversation'],
  together: ['साथ में', 'Together'],
  retried: ['दोबारा करके', 'After a retry'],
  independent: ['खुद किया', 'On your own'],
  hints: ['मदद ली', 'Hints'],
  retries: ['फिर कोशिश की', 'Retries'],
  finished: ['आज का अभ्यास पूरा हुआ!', 'You’ve finished today’s practice!'],
  withHints: ['आखिरी सवाल में थोड़ी मदद ली। अगली बार खुद करके देखना।', 'You used a hint on the last question. Try it on your own next time.'],
  withSteps: ['इस बार आखिरी सवाल हमने साथ में किया।', 'We worked through the last question together.'],
  selfCorrected: ['आखिरी सवाल में तुमने अपनी गलती खुद सुधारी।', 'You spotted and fixed your mistake on the last question.'],
  withoutHelp: ['आखिरी सवाल तुमने बिना हिंट के हल किया।', 'You solved the last question without hints.'],
  another: ['एक और अभ्यास', 'Practise again'],
  goHome: ['घर वापस जाओ', 'Back home'],
  close: ['बंद करें', 'Close'],
  notebookIntro: ['हर किसी की अलग कॉपी। अभ्यास इसी डिवाइस पर सहेजे जाते हैं।', 'Everyone has their own notebook. Your work is saved on this device.'],
  autoStop: ['बोलने के बाद माइक अपने आप रोकें', 'Stop the mic automatically when I finish speaking'],
  past: ['पिछले अभ्यास', 'Past practice'],
  empty: ['पहला अभ्यास पूरा होने पर तुम्हारे कदम यहाँ दिखेंगे।', 'Your steps will appear here after your first practice.'],
  clear: ['इस कॉपी का अभ्यास मिटाएँ', 'Clear this notebook'],
  phaseTitles: [phaseTitles, ['Explain your method', 'Solve it together', 'Try it on your own']],
  methods: [methods, {
    round: 'Round up to the next ten', double: 'Double', split: 'Split tens and ones',
    add: 'Add repeatedly', groups: 'Make equal groups'
  }],
  learners: [learners, ['Sun', 'Star', 'Leaf']],
  stories: [stories, {
    mangoes: { title: 'Mango stall', unit: 'kg' },
    notebooks: { title: 'Notebook shop', unit: 'notebook' },
    tickets: { title: 'Bus ride', unit: 'ticket' }
  }],
  cost: [
    (item, count) => `${count} ${item === 'mangoes' ? 'किलो आम' : item === 'tickets' ? 'टिकटों' : 'कॉपियों'} के कितने रुपये होंगे?`,
    (item, count) => `How much do ${count} ${item === 'mangoes' ? 'kg of mangoes' : item} cost?`
  ],
  hear: [eq => eq + ' सुनो', eq => 'Listen to ' + eq],
  wrong: [n => `तुमने कहा ${n}। एक बार फिर देखो।`, n => `You said ${n}. Check it again.`],
  hintCount: [n => n + ' बार मदद ली', n => n === 1 ? '1 hint' : n + ' hints'],
  record: [
    (n, total) => `${total} में से ${n} बार आखिरी सवाल बिना हिंट के हल किया।`,
    (n, total) => total === 1
      ? (n ? 'You solved the last question without hints.' : 'You used a hint on the last question.')
      : `You solved the last question without hints in ${n} of ${total} rounds.`
  ]
}

function copyFor(language, index) {
  const strings = Object.fromEntries(Object.entries(labels).map(([key, pair]) => [key, pair[index]]))
  return { ...strings, language }
}

export const copy = { hi: copyFor('hi', 0), en: copyFor('en', 1) }
export const CopyContext = createContext(copy.hi)
export const useCopy = () => useContext(CopyContext)
