import type { FirstAidTopic, LanguageCode } from './types.ts';

export interface LanguageOption {
  code: LanguageCode;
  nativeLabel: string;
  englishLabel: string;
  speechLang: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', nativeLabel: 'English', englishLabel: 'English', speechLang: 'en-IN' },
  { code: 'hi', nativeLabel: 'हिन्दी', englishLabel: 'Hindi', speechLang: 'hi-IN' },
  { code: 'kn', nativeLabel: 'ಕನ್ನಡ', englishLabel: 'Kannada', speechLang: 'kn-IN' },
  { code: 'te', nativeLabel: 'తెలుగు', englishLabel: 'Telugu', speechLang: 'te-IN' },
];

export interface UiCopy {
  appName: string;
  tagline: string;
  prototypeBanner: string;
  call112: string;
  reportEmergencyBtn: string;
  shakeLabel: string;
  shakeEnabled: string;
  openDashboardLink: string;
  reportHeading: string;
  reportSubheading: string;
  micStart: string;
  micStop: string;
  reportPlaceholder: string;
  patientNameLabel: string;
  ageLabel: string;
  submitTriageBtn: string;
  triagingBtn: string;
  quickPresetLabel: string;
  triageHeading: string;
  aiDisclaimer: string;
  retryBtn: string;
  findHospitalsBtn: string;
  hospitalsHeading: string;
  simulatedNote: string;
  nextAlertsBtn: string;
  alertsHeading: string;
  contactLabel: string;
  contactPlaceholder: string;
  alertFamilyBtn: string;
  sendPreAlertBtn: string;
  preAlertSentLabel: string;
  whileYouWaitBtn: string;
  firstAidHeading: string;
  staticGuideNote: string;
  backBtn: string;
  severityLabels: {
    critical: string;
    serious: string;
    moderate: string;
  };
}

export const UI_COPY: Record<LanguageCode, UiCopy> = {
  en: {
    appName: 'RakshaAI',
    tagline: 'Intelligent Emergency Response',
    prototypeBanner: 'Prototype: hospital data is simulated. Call 112 for real emergencies.',
    call112: 'Call 112',
    reportEmergencyBtn: 'Report Emergency',
    shakeLabel: 'Enable Shake-to-Report',
    shakeEnabled: 'Shake-to-Report Active (shake phone to open)',
    openDashboardLink: 'Open Hospital Dashboard',
    reportHeading: 'Report Emergency',
    reportSubheading: 'Speak or type what happened. Stay calm.',
    micStart: 'Tap to Speak',
    micStop: 'Stop Listening',
    reportPlaceholder: 'Example: Sudden chest pain going to left arm, sweating heavily...',
    patientNameLabel: 'Patient Name (optional)',
    ageLabel: 'Age (optional)',
    submitTriageBtn: 'Analyze Emergency',
    triagingBtn: 'Analyzing with AI...',
    quickPresetLabel: 'Quick test reports:',
    triageHeading: 'AI Triage Summary',
    aiDisclaimer: 'AI assistance only, not a diagnosis.',
    retryBtn: 'Retry Analysis',
    findHospitalsBtn: 'Find Best Hospitals & Route',
    hospitalsHeading: 'Top Bengaluru Hospitals',
    simulatedNote: 'Simulated Bengaluru hospital data · Stable per session',
    nextAlertsBtn: 'Continue to Family & Hospital Alerts',
    alertsHeading: 'Send Emergency Alerts',
    contactLabel: 'Emergency Contact Number (Family)',
    contactPlaceholder: '+91 98765 43210',
    alertFamilyBtn: 'Alert Family (WhatsApp & SMS)',
    sendPreAlertBtn: 'Send Pre-Alert to Hospital',
    preAlertSentLabel: 'Pre-Alert Sent to Hospital Dashboard',
    whileYouWaitBtn: 'While You Wait: First Aid',
    firstAidHeading: 'While You Wait: First Aid',
    staticGuideNote: 'Curated static guidance · Not AI-generated',
    backBtn: 'Back',
    severityLabels: {
      critical: 'CRITICAL',
      serious: 'SERIOUS',
      moderate: 'MODERATE',
    },
  },
  hi: {
    appName: 'RakshaAI',
    tagline: 'तत्काल आपातकालीन सहायता',
    prototypeBanner: 'प्रोटोटाइप: अस्पताल डेटा सिमुलेटेड है। वास्तविक आपातकाल में 112 पर कॉल करें।',
    call112: '112 कॉल करें',
    reportEmergencyBtn: 'आपातकाल रिपोर्ट करें',
    shakeLabel: 'शेक-टू-रिपोर्ट चालू करें',
    shakeEnabled: 'शेक-टू-रिपोर्ट चालू है (फोन हिलाएं)',
    openDashboardLink: 'अस्पताल डैशबोर्ड खोलें',
    reportHeading: 'आपातकाल बताएं',
    reportSubheading: 'बोलें या लिखें कि क्या हुआ है। शांत रहें।',
    micStart: 'बोलने के लिए दबाएं',
    micStop: 'सुनना रोकें',
    reportPlaceholder: 'उदाहरण: अचानक सीने में तेज दर्द, बाएं हाथ में दर्द और पसीना...',
    patientNameLabel: 'मरीज का नाम (वैकल्पिक)',
    ageLabel: 'उम्र (वैकल्पिक)',
    submitTriageBtn: 'AI जांच शुरू करें',
    triagingBtn: 'AI विश्लेषण कर रहा है...',
    quickPresetLabel: 'त्वरित उदाहरण:',
    triageHeading: 'AI ट्राइएज सारांश',
    aiDisclaimer: 'केवल AI सहायता, यह चिकित्सकीय निदान नहीं है।',
    retryBtn: 'पुनः प्रयास करें',
    findHospitalsBtn: 'नजदीकी अस्पताल और रास्ता देखें',
    hospitalsHeading: 'शीर्ष बेंगलुरु अस्पताल',
    simulatedNote: 'सिमुलेटेड बेंगलुरु अस्पताल डेटा · सत्र के लिए स्थिर',
    nextAlertsBtn: 'परिवार और अस्पताल अलर्ट भेजें',
    alertsHeading: 'आपातकालीन अलर्ट भेजें',
    contactLabel: 'परिवार का संपर्क नंबर',
    contactPlaceholder: '+91 98765 43210',
    alertFamilyBtn: 'परिवार को अलर्ट भेजें (WhatsApp / SMS)',
    sendPreAlertBtn: 'अस्पताल को प्री-अलर्ट भेजें',
    preAlertSentLabel: 'अस्पताल डैशबोर्ड पर प्री-अलर्ट भेजा गया',
    whileYouWaitBtn: 'एम्बुलेंस आने तक: प्राथमिक चिकित्सा',
    firstAidHeading: 'एम्बुलेंस आने तक: प्राथमिक चिकित्सा',
    staticGuideNote: 'स्थिर प्राथमिक चिकित्सा मार्गदर्शिका · AI द्वारा निर्मित नहीं',
    backBtn: 'वापस',
    severityLabels: {
      critical: 'गंभीर (CRITICAL)',
      serious: 'अत्यावश्यक (SERIOUS)',
      moderate: 'मध्यम (MODERATE)',
    },
  },
  kn: {
    appName: 'RakshaAI',
    tagline: 'ಬುದ್ಧಿವಂತ ತುರ್ತು ಸ್ಪಂದನೆ',
    prototypeBanner: 'ಮಾದರಿ: ಆಸ್ಪತ್ರೆ ಡೇಟಾ ಸಿಮ್ಯುಲೇಟೆಡ್ ಆಗಿದೆ. ನಿಜವಾದ ತುರ್ತು ಪರಿಸ್ಥಿತಿಗೆ 112 ಕರೆ ಮಾಡಿ.',
    call112: '112 ಕರೆ ಮಾಡಿ',
    reportEmergencyBtn: 'ತುರ್ತು ಪರಿಸ್ಥಿತಿ ವರದಿ ಮಾಡಿ',
    shakeLabel: 'ಶೇಕ್-ಟು-ರಿಪೋರ್ಟ್ ಸಕ್ರಿಯಗೊಳಿಸಿ',
    shakeEnabled: 'ಶೇಕ್-ಟು-ರಿಪೋರ್ಟ್ ಸಕ್ರಿಯವಾಗಿದೆ',
    openDashboardLink: 'ಆಸ್ಪತ್ರೆ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಿರಿ',
    reportHeading: 'ತುರ್ತು ವರದಿ',
    reportSubheading: 'ಏನಾಯಿತು ಎಂದು ಮಾತನಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
    micStart: 'ಮಾತನಾಡಲು ಒತ್ತಿರಿ',
    micStop: 'ನಿಲ್ಲಿಸಿ',
    reportPlaceholder: 'ಉದಾಹರಣೆ: ಎದೆ ನೋವು, ಎಡ ಕೈಗೆ ನೋವು ಮತ್ತು ಬೆವರು...',
    patientNameLabel: 'ರೋಗಿಯ ಹೆಸರು (ಐಚ್ಛಿಕ)',
    ageLabel: 'ವಯಸ್ಸು (ಐಚ್ಛಿಕ)',
    submitTriageBtn: 'AI ವಿಶ್ಲೇಷಣೆ ನಡೆಸಿ',
    triagingBtn: 'AI ವಿಶ್ಲೇಷಿಸುತ್ತಿದೆ...',
    quickPresetLabel: 'ತ್ವರಿತ ಉದಾಹರಣೆಗಳು:',
    triageHeading: 'AI ತುರ್ತು ಸಾರಾಂಶ',
    aiDisclaimer: 'AI ಸಹಾಯ ಮಾತ್ರ, ವೈದ್ಯಕೀಯ ರೋಗನಿರ್ಣಯವಲ್ಲ.',
    retryBtn: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
    findHospitalsBtn: 'ಉತ್ತಮ ಆಸ್ಪತ್ರೆ ಮತ್ತು ಮಾರ್ಗ ನೋಡಿ',
    hospitalsHeading: 'ಬೆಂಗಳೂರು ಪ್ರಮುಖ ಆಸ್ಪತ್ರೆಗಳು',
    simulatedNote: 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಬೆಂಗಳೂರು ಆಸ್ಪತ್ರೆ ಡೇಟಾ',
    nextAlertsBtn: 'ಕುಟುಂಬ ಮತ್ತು ಆಸ್ಪತ್ರೆ ಎಚ್ಚರಿಕೆಗೆ ಮುಂದುವರಿಯಿರಿ',
    alertsHeading: 'ತುರ್ತು ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಿ',
    contactLabel: 'ಕುಟುಂಬದ ತುರ್ತು ದೂರವಾಣಿ ಸಂಖ್ಯೆ',
    contactPlaceholder: '+91 98765 43210',
    alertFamilyBtn: 'ಕುಟುಂಬಕ್ಕೆ ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಿ',
    sendPreAlertBtn: 'ಆಸ್ಪತ್ರೆಗೆ ಪೂರ್ವ-ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಿ',
    preAlertSentLabel: 'ಆಸ್ಪತ್ರೆ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ಗೆ ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಲಾಗಿದೆ',
    whileYouWaitBtn: 'ನೀವು ಕಾಯುವಾಗ: ಪ್ರಥಮ ಚಿಕಿತ್ಸೆ',
    firstAidHeading: 'ನೀವು ಕಾಯುವಾಗ: ಪ್ರಥಮ ಚಿಕಿತ್ಸೆ',
    staticGuideNote: 'ಸ್ಥಿರ ಪ್ರಥಮ ಚಿಕಿತ್ಸೆ ಮಾರ್ಗದರ್ಶಿ',
    backBtn: 'ಹಿಂದೆ',
    severityLabels: {
      critical: 'ಅತ್ಯಂತ ಗಂಭೀರ (CRITICAL)',
      serious: 'ಗಂಭೀರ (SERIOUS)',
      moderate: 'ಮಧ್ಯಮ (MODERATE)',
    },
  },
  te: {
    appName: 'RakshaAI',
    tagline: 'తక్షణ అత్యవసర స్పందన',
    prototypeBanner: 'నమూనా: ఆసుపత్రి డేటా సిమ్యులేట్ చేయబడింది. నిజమైన అత్యవసర పరిస్థితిలో 112 కు కాల్ చేయండి.',
    call112: '112 కు కాల్ చేయండి',
    reportEmergencyBtn: 'అత్యవసర పరిస్థితి నివేదించండి',
    shakeLabel: 'షేక్-టు-రిపోర్ట్ ఆన్ చేయండి',
    shakeEnabled: 'షేక్-టు-రిపోర్ట్ యాక్టివ్‌గా ఉంది',
    openDashboardLink: 'ఆసుపత్రి డ్యాష్‌బోర్డ్ తెరవండి',
    reportHeading: 'అత్యవసర నివేదిక',
    reportSubheading: 'ఏం జరిగిందో మాట్లాడండి లేదా టైప్ చేయండి.',
    micStart: 'మాట్లాడటానికి నొక్కండి',
    micStop: 'ఆపండి',
    reportPlaceholder: 'ఉదాహరణ: ఆకస్మిక ఛాతీ నొప్పి, ఎడమ చేతికి నొప్పి, చెమటలు...',
    patientNameLabel: 'రోగి పేరు (ఐచ్ఛికం)',
    ageLabel: 'వయస్సు (ఐచ్ఛికం)',
    submitTriageBtn: 'AI విశ్లేషణ ప్రారంభించండి',
    triagingBtn: 'AI విశ్లేషిస్తోంది...',
    quickPresetLabel: 'త్వరిత ఉదాహరణలు:',
    triageHeading: 'AI ట్రయాజ్ సారాంశం',
    aiDisclaimer: 'AI సహాయం మాత్రమే, వైద్య నిర్ధారణ కాదు.',
    retryBtn: 'మళ్ళీ ప్రయత్నించండి',
    findHospitalsBtn: 'ఉత్తమ ఆసుపత్రులు & మార్గం చూడండి',
    hospitalsHeading: 'బెంగళూరు ప్రధాన ఆసుపత్రులు',
    simulatedNote: 'సిమ్యులేట్ చేసిన బెంగళూరు ఆసుపత్రి డేటా',
    nextAlertsBtn: 'కుటుంబం & ఆసుపత్రి అలర్ట్‌కు వెళ్ళండి',
    alertsHeading: 'అత్యవసర అలర్ట్ పంపండి',
    contactLabel: 'కుటుంబ అత్యవసర ఫోన్ నంబర్',
    contactPlaceholder: '+91 98765 43210',
    alertFamilyBtn: 'కుటుంబానికి అలర్ట్ పంపండి',
    sendPreAlertBtn: 'ఆసుపత్రికి ప్రీ-అలర్ట్ పంపండి',
    preAlertSentLabel: 'ఆసుపత్రి డ్యాష్‌బోర్డ్‌కు పంపబడింది',
    whileYouWaitBtn: 'వేచి ఉండే సమయంలో: ప్రథమ చికిత్స',
    firstAidHeading: 'వేచి ఉండే సమయంలో: ప్రథమ చికిత్స',
    staticGuideNote: 'స్థిర ప్రథమ చికిత్స మార్గదర్శిని',
    backBtn: 'వెనుకకు',
    severityLabels: {
      critical: 'అత్యవసరం (CRITICAL)',
      serious: 'తీవ్రం (SERIOUS)',
      moderate: 'మధ్యస్థం (MODERATE)',
    },
  },
};

export interface PresetSample {
  id: string;
  label: string;
  text: string;
  patientName: string;
  age: string;
}

export const SAMPLE_REPORTS: Record<LanguageCode, PresetSample[]> = {
  en: [
    {
      id: 'en-cardiac',
      label: 'Chest pain & sweating',
      text: '58-year-old male having sudden crushing chest pain radiating to the left arm with sweating and breathlessness.',
      patientName: 'Ramesh Rao',
      age: '58',
    },
    {
      id: 'en-bleeding',
      label: 'Road accident bleeding',
      text: 'Two-wheeler crash near Indiranagar, deep bleeding cut on right leg and dizziness.',
      patientName: 'Arjun Nair',
      age: '29',
    },
  ],
  hi: [
    {
      id: 'hi-cardiac',
      label: 'सीने में तेज दर्द',
      text: 'मेरे पिताजी को अचानक सीने में तेज दर्द हो रहा है, बाएं हाथ में दर्द जा रहा है और बहुत पसीना आ रहा है।',
      patientName: 'सुरेश शर्मा',
      age: '60',
    },
    {
      id: 'hi-burns',
      label: 'गरम तेल से जलना',
      text: 'रसोई में गरम तेल गिरने से हाथ और कलाई पर तेज जलन और छाले हो गए हैं।',
      patientName: 'मीना देवी',
      age: '34',
    },
  ],
  kn: [
    {
      id: 'kn-cardiac',
      label: 'ಎದೆ ನೋವು ಮತ್ತು ಬೆವರು',
      text: 'ನನ್ನ ತಂದೆಗೆ ಹಠಾತ್ತನೆ ತೀವ್ರ ಎದೆ ನೋವು ಬರುತ್ತಿದೆ, ಎಡಗೈಗೆ ನೋವು ಹರಡುತ್ತಿದೆ ಮತ್ತು ಹೆಚ್ಚು ಬೆವರು ಬರುತ್ತಿದೆ.',
      patientName: 'ಮಹೇಶ್',
      age: '57',
    },
    {
      id: 'kn-choking',
      label: 'ಉಸಿರಾಟ ತೊಂದರೆ / ಗಂಟಲು ತಡೆ',
      text: 'ಮಗುವಿಗೆ ಆಹಾರ ಗಂಟಲಲ್ಲಿ ಸಿಕ್ಕಿ ಉಸಿರಾಡಲು ತುಂಬಾ ಕಷ್ಟವಾಗುತ್ತಿದೆ.',
      patientName: 'ಅನನ್ಯಾ',
      age: '6',
    },
  ],
  te: [
    {
      id: 'te-cardiac',
      label: 'తీవ్రమైన ఛాతీ నొప్పి',
      text: 'మా నాన్నగారికి అకస్మాత్తుగా తీవ్రమైన ఛాతీ నొప్పి వస్తోంది, ఎడమ చేతికి నొప్పి వెళ్లి చెమటలు పడుతున్నాయి.',
      patientName: 'వెంకట్',
      age: '61',
    },
    {
      id: 'te-bleeding',
      label: 'ప్రమాదం వల్ల రక్తస్రావం',
      text: 'బైక్ ప్రమాదంలో కాలికి లోతైన గాయం అయి తీవ్రంగా రక్తం వస్తోంది.',
      patientName: 'కిరణ్',
      age: '27',
    },
  ],
};

export interface StaticFirstAidGuide {
  topic: FirstAidTopic;
  titles: Record<LanguageCode, string>;
  steps: Record<LanguageCode, string[]>;
  avoid: Record<LanguageCode, string>;
}

/**
 * Curated static first-aid guides authored explicitly (never AI-generated).
 */
export const STATIC_FIRST_AID_GUIDES: Record<FirstAidTopic, StaticFirstAidGuide> = {
  chest_pain: {
    topic: 'chest_pain',
    titles: {
      en: 'Chest Pain Guidance',
      hi: 'सीने में दर्द प्राथमिक सहायता',
      kn: 'ಎದೆ ನೋವು ಪ್ರಥಮ ಚಿಕಿತ್ಸೆ',
      te: 'ఛాతీ నొప్పి ప్రథమ చికిత్స',
    },
    steps: {
      en: [
        'Help the person sit upright in a comfortable resting position (half-sitting with knees slightly bent).',
        'Loosen tight collars, belts, or clothing around the chest and neck.',
        'Keep the person calm and quiet; do not let them walk or climb stairs.',
        'If they are conscious and have prescribed emergency heart medication (such as nitroglycerin), help them take it as previously directed by their doctor.',
      ],
      hi: [
        'व्यक्ति को आराम से बैठने की स्थिति में सहारा दें (घुटने हल्के मुड़े हुए रखें)।',
        'गले और सीने के पास के तंग कपड़े या बेल्ट ढीले कर दें।',
        'व्यक्ति को शांत रखें; उन्हें चलने या सीढ़ियाँ चढ़ने न दें।',
        'यदि डॉक्टर द्वारा पहले से दी गई हृदय की आपातकालीन दवा पास है और व्यक्ति होश में है, तो निर्देशानुसार लेने में मदद करें।',
      ],
      kn: [
        'ವ್ಯಕ್ತಿಯನ್ನು ಆರಾಮವಾಗಿ ಕುಳಿತುಕೊಳ್ಳಲು ಸಹಾಯ ಮಾಡಿ (ಮೊಣಕಾಲುಗಳನ್ನು ಸ್ವಲ್ಪ ಬಗ್ಗಿಸಿ).',
        'ಕುತ್ತಿಗೆ ಮತ್ತು ಎದೆಯ ಸುತ್ತಲಿನ ಬಿಗಿಯಾದ ಬಟ್ಟೆಗಳನ್ನು ಸಡಿಲಗೊಳಿಸಿ.',
        'ವ್ಯಕ್ತಿಯನ್ನು ಶಾಂತವಾಗಿರಿಸಿ; ನಡೆಯಲು ಅಥವಾ ಮೆಟ್ಟಿಲು ಹತ್ತಲು ಬಿಡಬೇಡಿ.',
        'ವೈದ್ಯರು ಮೊದಲೇ ಸೂಚಿಸಿದ ಹೃದಯದ ತುರ್ತು ಔಷಧಿ ಇದ್ದರೆ, ಎಚ್ಚರವಾಗಿದ್ದಾಗ ತೆಗೆದುಕೊಳ್ಳಲು ಸಹಾಯ ಮಾಡಿ.',
      ],
      te: [
        'వ్యక్తిని సౌకర్యవంతంగా కూర్చునే స్థితిలో ఉంచండి (మోకాళ్ళు కొద్దిగా వంచి).',
        'మెడ మరియు ఛాతీ చుట్టూ ఉన్న బిగుతు బట్టలను వదులు చేయండి.',
        'వ్యక్తిని ప్రశాంతంగా ఉంచండి; నడవడానికి లేదా మెట్లు ఎక్కడానికి అనుమతించవద్దు.',
        'డాక్టర్ ముందుగా సూచించిన గుండె అత్యవసర మందులు ఉంటే, స్పృహలో ఉన్నప్పుడు తీసుకోవడానికి సహాయపడండి.',
      ],
    },
    avoid: {
      en: 'Do not give food, coffee, or heavy liquids, and do not leave the person alone.',
      hi: 'खाने-पीने की कोई भारी चीज़ या चाय/कॉफी न दें, और व्यक्ति को अकेला न छोड़ें।',
      kn: 'ಆಹಾರ, ಕಾಫಿ ಅಥವಾ ಭಾರವಾದ ದ್ರವಗಳನ್ನು ನೀಡಬೇಡಿ ಮತ್ತು ವ್ಯಕ್ತಿಯನ್ನು ಒಂಟಿಯಾಗಿ ಬಿಡಬೇಡಿ.',
      te: 'ఆహారం లేదా కాఫీ వంటివి ఇవ్వవద్దు మరియు వ్యక్తిని ఒంటరిగా వదిలేయవద్దు.',
    },
  },
  bleeding: {
    topic: 'bleeding',
    titles: {
      en: 'Heavy Bleeding Guidance',
      hi: 'तेज रक्तस्राव प्राथमिक सहायता',
      kn: 'ತೀವ್ರ ರಕ್ತಸ್ರಾವ ಪ್ರಥಮ ಚಿಕಿತ್ಸೆ',
      te: 'తీవ్ర రక్తస్రావం ప్రథమ చికిత్స',
    },
    steps: {
      en: [
        'Apply firm, steady direct pressure onto the wound using a clean cloth, sterile gauze, or folded garment.',
        'If blood soaks through the first cloth, place a second clean cloth directly on top without removing the first one.',
        'If there is no suspected fracture, gently keep the injured limb supported and still.',
        'Keep the person lying down and warm with a light sheet while waiting for medical help.',
      ],
      hi: [
        'साफ कपड़े या पट्टी से घाव पर सीधा और लगातार दबाव बनाए रखें।',
        'यदि पहला कपड़ा खून से भीग जाए, तो उसे हटाएं नहीं—उसके ऊपर एक और साफ कपड़ा रखकर दबाएं।',
        'यदि हड्डी टूटने का संदेह न हो, तो घायल हिस्से को स्थिर और सहारा देकर रखें।',
        'व्यक्ति को लेटाकर रखें और हल्की चादर से शरीर को गर्म रखें।',
      ],
      kn: [
        'ಶುದ್ಧ ಬಟ್ಟೆ ಅಥವಾ ಗಾಜ್ ಬಳಸಿ ಗಾಯದ ಮೇಲೆ ನೇರವಾಗಿ ಮತ್ತು ಸ್ಥಿರವಾಗಿ ಒತ್ತಡ ಹಾಕಿ.',
        'ಮೊದಲ ಬಟ್ಟೆ ರಕ್ತದಿಂದ ಒದ್ದೆಯಾದರೆ ಅದನ್ನು ತೆಗೆಯಬೇಡಿ; ಅದರ ಮೇಲೆ ಇನ್ನೊಂದು ಶುದ್ಧ ಬಟ್ಟೆ ಇಟ್ಟು ಒತ್ತಿರಿ.',
        'ಮೂಳೆ ಮುರಿತದ ಶಂಕೆ ಇಲ್ಲದಿದ್ದರೆ ಗಾಯಗೊಂಡ ಅಂಗವನ್ನು ಸ್ಥಿರವಾಗಿ ಇರಿಸಿ.',
        'ಸಹಾಯ ಬರುವವರೆಗೆ ವ್ಯಕ್ತಿಯನ್ನು ಮಲಗಿಸಿ ಬೆಚ್ಚಗಿಡಿ.',
      ],
      te: [
        'శుభ్రమైన గుడ్డ లేదా గాజుతో గాయంపై గట్టిగా మరియు స్థిరంగా ఒత్తిడి పెట్టండి.',
        'మొదటి గుడ్డ రక్తంతో తడిసిపోతే దానిని తీయకుండా దాని పైనే మరొక శుభ్రమైన గుడ్డ ఉంచండి.',
        'ఎముక విరిగిన అనుమానం లేకపోతే గాయపడిన భాగాన్ని కదలకుండా ఉంచండి.',
        'వైద్య సహాయం వచ్చేవరకు వ్యక్తిని పడుకోబెట్టి వెచ్చగా ఉంచండి.',
      ],
    },
    avoid: {
      en: 'Do not pull out any embedded object from the wound or wash deep severe wounds forcefully.',
      hi: 'घाव में फंसी किसी भी चीज़ को बाहर न खींचें और गहरे घाव को जोर से न धोएं।',
      kn: 'ಗಾಯದಲ್ಲಿ ಸಿಲುಕಿರುವ ಯಾವುದೇ ವಸ್ತುವನ್ನು ಎಳೆಯಬೇಡಿ.',
      te: 'గాయంలో ఇరుక్కున్న వస్తువులను బయటకు లాగవద్దు.',
    },
  },
  burns: {
    topic: 'burns',
    titles: {
      en: 'Burns Guidance',
      hi: 'जलने पर प्राथमिक सहायता',
      kn: 'ಸುಟ್ಟ ಗಾಯಗಳ ಪ್ರಥಮ ಚಿಕಿತ್ಸೆ',
      te: 'కాలిన గాయాల ప్రథమ చికిత్స',
    },
    steps: {
      en: [
        'Cool the burn immediately under cool (not ice-cold) running water for 15 to 20 minutes.',
        'Gently remove rings, watches, or loose items near the burn before swelling starts.',
        'Cover the cooled burn loosely with a clean, non-fluffy cloth or sterile cling wrap.',
        'Keep the person calm and hydrated with small sips of water if fully alert.',
      ],
      hi: [
        'जले हुए हिस्से को तुरंत सामान्य ठंडे (बर्फ नहीं) बहते पानी के नीचे 15 से 20 मिनट तक रखें।',
        'सूजन आने से पहले जले हुए स्थान के पास की अंगूठी, घड़ी या ढीले आभूषण सावधानी से उतार दें।',
        'जले हुए हिस्से को साफ, बिना रेशे वाले कपड़े से हल्के से ढक दें।',
        'व्यक्ति को शांत रखें।',
      ],
      kn: [
        'ಸುಟ್ಟ ಜಾಗವನ್ನು ತಕ್ಷಣವೇ ತಂಪಾದ (ಮಂಜುಗಡ್ಡೆ ಅಲ್ಲ) ಹರಿಯುವ ನೀರಿನ ಕೆಳಗೆ 15-20 ನಿಮಿಷ ಇರಿಸಿ.',
        'ಊತ ಬರುವ ಮೊದಲು ಉಂಗುರ, ಗಡಿಯಾರ ಅಥವಾ ಬಿಗಿಯಾದ ಆಭರಣಗಳನ್ನು ನಿಧಾನವಾಗಿ ತೆಗೆಯಿರಿ.',
        'ಸುಟ್ಟ ಭಾಗವನ್ನು ಸ್ವಚ್ಛವಾದ, ನೂಲು ಇಲ್ಲದ ಬಟ್ಟೆಯಿಂದ ಸಡಿಲವಾಗಿ ಮುಚ್ಚಿ.',
        'ವ್ಯಕ್ತಿಯನ್ನು ಶಾಂತವಾಗಿರಿಸಿ.',
      ],
      te: [
        'కాలిన భాగాన్ని వెంటనే చల్లని (ఐస్ కాదు) ప్రవహించే నీటి కింద 15-20 నిమిషాలు ఉంచండి.',
        'వాపు రాకముందే ఉంగరాలు, వాచీ లేదా బిగుతు వస్తువులను జాగ్రత్తగా తీసివేయండి.',
        'చల్లార్చిన తర్వాత శుభ్రమైన గుడ్డతో వదులుగా కప్పండి.',
        'వ్యక్తిని ప్రశాంతంగా ఉంచండి.',
      ],
    },
    avoid: {
      en: 'Never apply ice, butter, toothpaste, oil, or turmeric to a burn, and do not pop blisters.',
      hi: 'जले पर कभी भी बर्फ, मक्खन, टूथपेस्ट, तेल या हल्दी न लगाएं, और छालों को न फोड़ें।',
      kn: 'ಸುಟ್ಟ ಗಾಯಕ್ಕೆ ಮಂಜುಗಡ್ಡೆ, ಬೆಣ್ಣೆ, ಟೂತ್‌ಪೇಸ್ಟ್ ಅಥವಾ ಎಣ್ಣೆ ಹಚ್ಚಬೇಡಿ; ಗುಳ್ಳೆಗಳನ್ನು ಒಡೆಯಬೇಡಿ.',
      te: 'కాలిన చోట ఐస్, వెన్న, టూత్‌పేస్ట్, నూనె లేదా పసుపు రాయవద్దు; బొబ్బలను చితకగొట్టవద్దు.',
    },
  },
  choking: {
    topic: 'choking',
    titles: {
      en: 'Choking Guidance',
      hi: 'दम घुटने पर प्राथमिक सहायता',
      kn: 'ಉಸಿರುಗಟ್ಟುವಿಕೆ ಪ್ರಥಮ ಚಿಕಿತ್ಸೆ',
      te: 'గొంతులో ఇరుక్కుంటే ప్రథమ చికిత్స',
    },
    steps: {
      en: [
        'If the person can cough forcefully or speak, encourage them to keep coughing without hitting their back.',
        'If they cannot breathe, speak, or cough, lean them forward and deliver up to 5 firm back blows between the shoulder blades with the heel of your hand.',
        'If back blows do not clear the airway, stand behind them and perform up to 5 inward-and-upward abdominal thrusts above the navel.',
        'Alternate 5 back blows and 5 abdominal thrusts until the airway clears or emergency responders arrive.',
      ],
      hi: [
        'यदि व्यक्ति जोर से खांस या बोल सकता है, तो उसे लगातार खांसने के लिए प्रोत्साहित करें।',
        'यदि वह सांस नहीं ले पा रहा या बोल नहीं पा रहा, तो उसे आगे झुकाकर कंधों के बीच पीठ पर हथेली से 5 बार मजबूती से थपथपाएं।',
        'यदि रास्ता न खुले, तो पीछे खड़े होकर नाभि के ऊपर पेट को अंदर और ऊपर की ओर 5 बार दबाएं।',
        'मदद आने या सांस की नली खुलने तक 5 पीठ के वार और 5 पेट के दबाव बारी-बारी से दोहराएं।',
      ],
      kn: [
        'ವ್ಯಕ್ತಿ ಜೋರಾಗಿ ಕೆಮ್ಮಲು ಸಾಧ್ಯವಾದರೆ, ಕೆಮ್ಮುವುದನ್ನು ಮುಂದುವರಿಸಲು ಪ್ರೋತ್ಸಾಹಿಸಿ.',
        'ಉಸಿರಾಡಲು ಅಥವಾ ಮಾತನಾಡಲು ಸಾಧ್ಯವಾಗದಿದ್ದರೆ, ಮುಂದಕ್ಕೆ ಬಾಗಿಸಿ ಭುಜಗಳ ನಡುವೆ ಬೆನ್ನಿಗೆ 5 ಬಾರಿ ಬಲವಾಗಿ ತಟ್ಟಿರಿ.',
        'ಸರಿಹೋಗದಿದ್ದರೆ, ಹಿಂದೆ ನಿಂತು ಹೊಕ್ಕುಳಿನ ಮೇಲೆ ಒಳಗೆ ಮತ್ತು ಮೇಲಕ್ಕೆ 5 ಬಾರಿ ಒತ್ತಿರಿ.',
        'ಸಹಾಯ ಬರುವವರೆಗೆ ಅಥವಾ ಉಸಿರಾಟ ಸರಿಹೋಗುವವರೆಗೆ ಇದನ್ನು ಪುನರಾವರ್ತಿಸಿ.',
      ],
      te: [
        'వ్యక్తి బలంగా దగ్గగలిగితే, దగ్గుతూ ఉండమని ప్రోత్సహించండి.',
        'శ్వాస తీసుకోలేకపోతే లేదా మాట్లాడలేకపోతే, ముందుకు వంచి భుజాల మధ్య వీపుపై అరచేతితో 5 సార్లు గట్టిగా తట్టండి.',
        'అయినా రాకపోతే వెనుక నిలబడి నాభి పైన లోపలికి, పైకి 5 సార్లు నొక్కండి.',
        'సహాయం వచ్చేవరకు లేదా శ్వాస మార్గం తెరుచుకునే వరకు 5 వీపు తట్టడాలు, 5 పొట్ట ఒత్తిడులు మార్చి మార్చి చేయండి.',
      ],
    },
    avoid: {
      en: 'Do not blindly sweep inside the mouth with your fingers or give water while the airway is blocked.',
      hi: 'गला अटका होने पर बिना देखे मुंह में उंगली न डालें और पानी न पिलाएं।',
      kn: 'ಉಸಿರುಗಟ್ಟಿದಾಗ ಬಾಯಿಯೊಳಗೆ ಬೆರಳು ಹಾಕಬೇಡಿ ಮತ್ತು ನೀರು ಕುಡಿಸಬೇಡಿ.',
      te: 'గొంతులో ఇరుక్కున్నప్పుడు నోటిలో వేళ్ళు పెట్టవద్దు మరియు నీరు తాగించవద్దు.',
    },
  },
};
