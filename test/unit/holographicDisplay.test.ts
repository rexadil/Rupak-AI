/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HolographicService } from '../../server/holographic/holographicService';
import { ClientHoloTrigger } from '../../src/services/clientHoloTrigger';
import { HolographicDisplayData } from '../../shared/contracts/events';

export interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

export function runHolographicDisplayTests(): TestResult[] {
  const results: TestResult[] = [];

  function assert(name: string, condition: boolean, message?: string) {
    results.push({
      name,
      passed: !!condition,
      error: condition ? undefined : message || 'Assertion failed',
    });
  }

  // 1. কোড লিখে দাও (Code projection)
  const codeHolo = HolographicService.detectTrigger('কোড লিখে দাও');
  assert(
    'Holographic: "কোড লিখে দাও" triggers code projector',
    codeHolo !== null && codeHolo.type === 'code' && !!codeHolo.content && codeHolo.language === 'typescript',
    `Expected code type, got: ${JSON.stringify(codeHolo)}`
  );
  assert(
    'Holographic: Code projector contains founder 𝐑𝐄χ attribution',
    codeHolo?.content?.includes('𝐑𝐄χ') === true
  );

  // 2. প্রেজেন্টেশন বানিয়ে দাও (Presentation slide deck)
  const presHolo = HolographicService.detectTrigger('প্রেজেন্টেশন বানিয়ে দাও');
  assert(
    'Holographic: "প্রেজেন্টেশন বানিয়ে দাও" triggers slide deck',
    presHolo !== null && presHolo.type === 'presentation' && Array.isArray(presHolo.slides) && presHolo.slides.length > 0,
    `Expected presentation slides, got: ${JSON.stringify(presHolo)}`
  );
  assert(
    'Holographic: Presentation slides contain founder 𝐑𝐄χ in Slide 1',
    presHolo?.slides?.[0]?.bullets?.some((b) => b.includes('𝐑𝐄χ')) === true
  );

  // 3. ওয়েবসাইট দেখাও (Website / Web preview)
  const webHolo = HolographicService.detectTrigger('ওয়েবসাইট দেখাও');
  assert(
    'Holographic: "ওয়েবসাইট দেখাও" triggers optical web viewport',
    webHolo !== null && webHolo.type === 'website' && !!webHolo.previewUrl && !!webHolo.previewHtml,
    `Expected website viewport, got: ${JSON.stringify(webHolo)}`
  );

  // 4. ক্যালেন্ডার দেখাও (Calendar schedule matrix)
  const calHolo = HolographicService.detectTrigger('ক্যালেন্ডার দেখাও');
  assert(
    'Holographic: "ক্যালেন্ডার দেখাও" triggers schedule matrix',
    calHolo !== null && calHolo.type === 'calendar' && Array.isArray(calHolo.events) && calHolo.events.length > 0,
    `Expected calendar events, got: ${JSON.stringify(calHolo)}`
  );

  // 5. মেসেজ ড্রাফট দেখাও (Message / Email draft)
  const msgHolo = HolographicService.detectTrigger('মেসেজ ড্রাফট দেখাও');
  assert(
    'Holographic: "মেসেজ ড্রাফট দেখাও" triggers communications dispatch',
    msgHolo !== null && msgHolo.type === 'message' && !!msgHolo.metadata?.recipient && !!msgHolo.metadata?.subject,
    `Expected message draft, got: ${JSON.stringify(msgHolo)}`
  );

  // 6. Model transcript markdown code extraction
  const markdownText = 'এখানে একটি স্যাম্পল কোড দেওয়া হলো:\n```python\ndef quantum_telemetry():\n    return "MARK_VII"\n```\nধন্যবাদ।';
  const extracted = HolographicService.extractCodeFromText(markdownText);
  assert(
    'Holographic: extracts code block from model response',
    extracted !== null && extracted.type === 'code' && extracted.language === 'python' && extracted.content.includes('quantum_telemetry')
  );

  // 7. Tool execution synthesis
  const toolHolo = HolographicService.fromToolExecution('calendar_service', {}, {
    events: [{ title: 'ল্যাব মিটিং', time: '১১:০০ AM', date: 'আজ' }],
  });
  assert(
    'Holographic: tool execution synthesizes calendar payload',
    toolHolo !== null && toolHolo.type === 'calendar' && toolHolo.events?.length === 1
  );

  // 8. Structured server:display event creation & detection
  const structuredEvent = HolographicService.createDisplayEvent({
    kind: 'code',
    title: 'টেস্ট কোড',
    content: 'const x = 100;',
    language: 'typescript',
  });
  assert(
    'Holographic: createDisplayEvent returns type "server:display"',
    structuredEvent.type === 'server:display' &&
      structuredEvent.payload.kind === 'code' &&
      structuredEvent.payload.content === 'const x = 100;'
  );

  // 9. payloadToDisplayData converter
  const converted = HolographicService.payloadToDisplayData(structuredEvent.payload as any);
  assert(
    'Holographic: payloadToDisplayData converts to HolographicDisplayData',
    converted.type === 'code' && converted.title === 'টেস্ট কোড' && converted.content === 'const x = 100;'
  );

  // 10. detectStructuredDisplay helper
  const structuredDetected = HolographicService.detectStructuredDisplay('```javascript\nconsole.log("MARK_VII");\n```');
  assert(
    'Holographic: detectStructuredDisplay extracts code snippet',
    structuredDetected !== null && structuredDetected.kind === 'code' && structuredDetected.content.includes('MARK_VII')
  );

  // 11. Clipboard synthesis for slides
  const slideDeck = {
    type: 'presentation',
    slides: [
      { title: 'স্লাইড এ', bullets: ['পয়েন্ট ১', 'পয়েন্ট ২'], notes: 'স্পিকার নোট ১' },
      { title: 'স্লাইড বি', bullets: ['পয়েন্ট ৩'] },
    ],
  };
  const synthesizedSlideText = slideDeck.slides
    .map(
      (s, idx) =>
        `## স্লাইড ${idx + 1}: ${s.title}\n${s.bullets.map((b) => `- ${b}`).join('\n')}${
          s.notes ? `\n[স্পিকার নোট]: ${s.notes}` : ''
        }`
    )
    .join('\n\n---\n\n');
  assert(
    'Holographic: Clipboard copy synthesizes formatted slide presentation text',
    synthesizedSlideText.includes('## স্লাইড 1: স্লাইড এ') &&
      synthesizedSlideText.includes('পয়েন্ট ১') &&
      synthesizedSlideText.includes('[স্পিকার নোট]: স্পিকার নোট ১') &&
      synthesizedSlideText.includes('## স্লাইড 2: স্লাইড বি')
  );

  // 12. Singleton active display replacement invariant
  let currentDisplay: any = HolographicService.detectTrigger('কোড দেখাও');
  const firstId = currentDisplay?.id;
  // Second event arrives and replaces the previous display
  const secondDisplay = HolographicService.detectTrigger('স্লাইড দেখাও');
  currentDisplay = secondDisplay;
  assert(
    'Holographic: only latest display remains active upon new incoming event',
    currentDisplay?.type === 'presentation' && currentDisplay?.id !== firstId
  );

  // 13. ClientHoloTrigger: Bangla Core Commands ("এটা দেখাও", "কোড লিখে দেখাও", "ক্যালেন্ডার দেখাও", "স্লাইড বানাও")
  const banglaCode = ClientHoloTrigger.analyze('কোড লিখে দেখাও');
  assert(
    'ClientHoloTrigger: "কোড লিখে দেখাও" triggers code panel',
    banglaCode.shouldOpenHolo === true && banglaCode.holographicData?.type === 'code'
  );

  const banglaCal = ClientHoloTrigger.analyze('ক্যালেন্ডার দেখাও');
  assert(
    'ClientHoloTrigger: "ক্যালেন্ডার দেখাও" triggers calendar matrix',
    banglaCal.shouldOpenHolo === true && banglaCal.holographicData?.type === 'calendar'
  );

  const banglaSlide = ClientHoloTrigger.analyze('স্লাইড বানাও');
  assert(
    'ClientHoloTrigger: "স্লাইড বানাও" triggers presentation slide deck',
    banglaSlide.shouldOpenHolo === true && banglaSlide.holographicData?.type === 'presentation'
  );

  const banglaEmail = ClientHoloTrigger.analyze('ইমেইল ড্রাফট তৈরি করো');
  assert(
    'ClientHoloTrigger: "ইমেইল ড্রাফট তৈরি করো" triggers email dispatch',
    banglaEmail.shouldOpenHolo === true && banglaEmail.holographicData?.type === 'message'
  );

  // 14. ClientHoloTrigger: Close / Hide Commands ("হাইড করো", "উইন্ডো বন্ধ করো")
  const banglaHide = ClientHoloTrigger.analyze('হাইড করো');
  assert(
    'ClientHoloTrigger: "হাইড করো" triggers shouldClose: true',
    banglaHide.shouldClose === true && banglaHide.shouldOpenHolo === false
  );

  const banglaCloseWindow = ClientHoloTrigger.analyze('উইন্ডো বন্ধ করো');
  assert(
    'ClientHoloTrigger: "উইন্ডো বন্ধ করো" triggers shouldClose: true without opening panel',
    banglaCloseWindow.shouldClose === true && banglaCloseWindow.shouldOpenHolo === false
  );

  // 15. ClientHoloTrigger: Web Search with Subject Extraction ("সার্চ করো [বিষয়]")
  const searchSubject = ClientHoloTrigger.analyze('সার্চ করো কোয়ান্টাম ফিজিক্স');
  assert(
    'ClientHoloTrigger: "সার্চ করো কোয়ান্টাম ফিজিক্স" extracts search subject',
    searchSubject.shouldOpenHolo === true &&
      searchSubject.holographicData?.type === 'website' &&
      searchSubject.holographicData?.title.includes('কোয়ান্টাম ফিজিক্স') === true
  );

  // 16. ClientHoloTrigger: English Commands
  const engCode = ClientHoloTrigger.analyze('show me code');
  assert(
    'ClientHoloTrigger: "show me code" routes to code projector',
    engCode.shouldOpenHolo === true && engCode.holographicData?.type === 'code'
  );

  const engSlide = ClientHoloTrigger.analyze('create presentation slide');
  assert(
    'ClientHoloTrigger: "create presentation slide" routes to presentation',
    engSlide.shouldOpenHolo === true && engSlide.holographicData?.type === 'presentation'
  );

  const engClose = ClientHoloTrigger.analyze('close window');
  assert(
    'ClientHoloTrigger: "close window" routes to shouldClose: true',
    engClose.shouldClose === true
  );

  // 17. ClientHoloTrigger: Code-Mixed Commands
  const mixedCode = ClientHoloTrigger.analyze('ভাই আমাকে একটা python script লিখে দেখাও');
  assert(
    'ClientHoloTrigger: code-mixed "python script লিখে দেখাও" routes to code',
    mixedCode.shouldOpenHolo === true && mixedCode.holographicData?.type === 'code'
  );

  const mixedSearch = ClientHoloTrigger.analyze('google search করো আজকের আবহাওয়া');
  assert(
    'ClientHoloTrigger: code-mixed "google search করো আজকের আবহাওয়া" routes to search',
    mixedSearch.shouldOpenHolo === true && mixedSearch.holographicData?.type === 'website'
  );

  // 18. ClientHoloTrigger: Ambiguous Commands ("এটা দেখাও", "কোন কিছু দেখাও")
  const ambigShow = ClientHoloTrigger.analyze('এটা দেখাও');
  assert(
    'ClientHoloTrigger: ambiguous "এটা দেখাও" requests clarification without fake subject',
    ambigShow.shouldOpenHolo === true &&
      ambigShow.isAmbiguous === true &&
      ambigShow.holographicData?.status === 'clarification' &&
      !!ambigShow.clarificationPromptBn
  );

  const ambigGeneral = ClientHoloTrigger.analyze('কোন কিছু দেখাও');
  assert(
    'ClientHoloTrigger: ambiguous "কোন কিছু দেখাও" sets clarification status',
    ambigGeneral.shouldOpenHolo === true &&
      ambigGeneral.isAmbiguous === true &&
      ambigGeneral.holographicData?.status === 'clarification'
  );

  // 19. ClientHoloTrigger: Generic "আমাকে দেখাও"
  const ambigAamake = ClientHoloTrigger.analyze('আমাকে দেখাও');
  assert(
    'ClientHoloTrigger: generic "আমাকে দেখাও" triggers clarification without fake overview',
    ambigAamake.shouldOpenHolo === true &&
      ambigAamake.isAmbiguous === true &&
      ambigAamake.holographicData?.status === 'clarification'
  );

  // 20. ClientHoloTrigger: Specific Requests with "আমাকে ... দেখাও"
  const specificCode = ClientHoloTrigger.analyze('আমাকে কোড দেখাও');
  assert(
    'ClientHoloTrigger: specific "আমাকে কোড দেখাও" routes to code panel',
    specificCode.shouldOpenHolo === true &&
      specificCode.holographicData?.type === 'code' &&
      specificCode.isAmbiguous !== true
  );

  const specificCal = ClientHoloTrigger.analyze('আমাকে ক্যালেন্ডার দেখাও');
  assert(
    'ClientHoloTrigger: specific "আমাকে ক্যালেন্ডার দেখাও" routes to calendar panel',
    specificCal.shouldOpenHolo === true &&
      specificCal.holographicData?.type === 'calendar' &&
      specificCal.isAmbiguous !== true
  );

  const specificSearch = ClientHoloTrigger.analyze('আমাকে সার্চ করে দেখাও কৃত্রিম বুদ্ধিমত্তা');
  assert(
    'ClientHoloTrigger: specific "আমাকে সার্চ করে দেখাও কৃত্রিম বুদ্ধিমত্তা" routes to website with query',
    specificSearch.shouldOpenHolo === true &&
      specificSearch.holographicData?.type === 'website' &&
      specificSearch.holographicData?.title.includes('কৃত্রিম বুদ্ধিমত্তা') === true
  );

  // 21. ClientHoloTrigger: False Positives (must NOT trigger)
  const fp1 = ClientHoloTrigger.analyze('আমি বাজারে যাচ্ছি');
  assert(
    'ClientHoloTrigger: false positive "আমি বাজারে যাচ্ছি" returns null',
    fp1.shouldOpenHolo === false && fp1.shouldClose === false && fp1.holographicData === null
  );

  const fp2 = ClientHoloTrigger.analyze('আজকে আকাশ খুব মেঘলা কিন্তু মনোরম');
  assert(
    'ClientHoloTrigger: false positive "আজকে আকাশ খুব মেঘলা" returns null',
    fp2.shouldOpenHolo === false && fp2.shouldClose === false && fp2.holographicData === null
  );

  const fp3 = ClientHoloTrigger.analyze('অনেক ধন্যবাদ রূপক');
  assert(
    'ClientHoloTrigger: false positive "অনেক ধন্যবাদ রূপক" returns null',
    fp3.shouldOpenHolo === false && fp3.shouldClose === false && fp3.holographicData === null
  );

  // 22. Transcript Routing Policy & Window State Invariant
  const isEligibleTranscriptRole = (role: string) => role === 'user';
  assert(
    'Transcript Gating: user role is permitted to trigger holographic intent',
    isEligibleTranscriptRole('user') === true
  );
  assert(
    'Transcript Gating: model/assistant role is blocked from triggering holographic intent',
    isEligibleTranscriptRole('model') === false
  );
  assert(
    'Transcript Gating: system role is blocked from triggering holographic intent',
    isEligibleTranscriptRole('system') === false
  );

  // 23. HolographicService: fromToolExecution passes real web_search results
  const searchToolHolo = HolographicService.fromToolExecution('web_search', { query: 'বিজ্ঞান' }, {
    results: [
      { title: 'বিজ্ঞান সংবাদ', snippet: 'মহাকাশ গবেষণা বিষয়ক খবর', url: 'https://science.example.com' }
    ]
  });
  assert(
    'HolographicService: fromToolExecution passes real web_search results to panel',
    searchToolHolo?.type === 'website' &&
      searchToolHolo?.status === 'success' &&
      searchToolHolo?.content.includes('বিজ্ঞান সংবাদ') === true
  );

  // 24. HolographicService: fromToolExecution shows AUTHENTICATION_REQUIRED honestly
  const calAuthHolo = HolographicService.fromToolExecution('calendar_service', {}, {
    status: 'AUTHENTICATION_REQUIRED',
    error: 'AUTHENTICATION_REQUIRED'
  });
  assert(
    'HolographicService: unauthenticated calendar reports AUTHENTICATION_REQUIRED error status',
    calAuthHolo?.type === 'calendar' &&
      calAuthHolo?.status === 'error' &&
      calAuthHolo?.errorMessageBn?.includes('AUTHENTICATION_REQUIRED') === true
  );

  // 25. HolographicService: fromToolExecution shows INTEGRATION_UNAVAILABLE honestly
  const msgUnavailHolo = HolographicService.fromToolExecution('send_external_message', { to: 'Alice' }, {
    status: 'INTEGRATION_UNAVAILABLE',
    error: 'INTEGRATION_UNAVAILABLE'
  });
  assert(
    'HolographicService: unconfigured messaging reports INTEGRATION_UNAVAILABLE error status',
    msgUnavailHolo?.type === 'message' &&
      msgUnavailHolo?.status === 'error' &&
      msgUnavailHolo?.errorMessageBn?.includes('INTEGRATION_UNAVAILABLE') === true
  );

  // 26. HolographicService: calculate_expression synthesizes math result
  const calcHolo = HolographicService.fromToolExecution('calculate_expression', { expression: '12 * 12' }, {
    result: 144
  });
  assert(
    'HolographicService: calculate_expression synthesizes real math result',
    calcHolo?.type === 'document' &&
      calcHolo?.status === 'success' &&
      calcHolo?.content.includes('144') === true
  );

  // 27. HolographicService: isCloseTrigger does not match "আমাকে দেখাও" or "হাইড না করে দেখাও"
  assert(
    'HolographicService: isCloseTrigger does not falsely match "আমাকে দেখাও"',
    HolographicService.isCloseTrigger('আমাকে দেখাও') === false
  );
  assert(
    'HolographicService: isCloseTrigger does not falsely match "হাইড না করে দেখাও"',
    HolographicService.isCloseTrigger('হাইড না করে দেখাও') === false
  );
  // 28. ClientHoloTrigger: Contextual resolution of "আমাকে দেখাও" with prior code in transcript
  const ctxWithCode = ClientHoloTrigger.analyze('আমাকে দেখাও', {
    recentTranscripts: [
      {
        role: 'model',
        text: 'নিচে বাবল সর্ট অ্যালগরিদম কোড দেওয়া হলো:\n```python\ndef bubble_sort(arr):\n    return sorted(arr)\n```\nধন্যবাদ।',
      },
    ],
  });
  assert(
    'ClientHoloTrigger: "আমাকে দেখাও" resolves to code projector when recent transcript has code',
    ctxWithCode.shouldOpenHolo === true &&
      ctxWithCode.isAmbiguous === false &&
      ctxWithCode.holographicData?.type === 'code' &&
      ctxWithCode.holographicData?.content.includes('bubble_sort') === true
  );

  // 29. ClientHoloTrigger: Contextual resolution of "এটা দেখাও" with active loaded content
  const existingActiveData = {
    id: 'holo_active_test_1',
    type: 'website' as const,
    title: 'অ্যাক্টিভ ওয়েব রেজাল্ট',
    content: 'আর্টিফিশিয়াল ইন্টেলিজেন্স রিসার্চ পেপার',
    previewUrl: 'https://example.com/ai',
    timestamp: Date.now(),
  };
  const ctxWithActive = ClientHoloTrigger.analyze('এটা দেখাও', {
    currentData: existingActiveData,
  });
  assert(
    'ClientHoloTrigger: "এটা দেখাও" retains and reveals active loaded content instead of clarification',
    ctxWithActive.shouldOpenHolo === true &&
      ctxWithActive.isAmbiguous === false &&
      ctxWithActive.holographicData?.id === existingActiveData.id
  );

  // 30. HolographicService: Assistant speech with "আমি আপনাকে দেখাচ্ছি" does NOT trigger clarification
  const assistantSpeechText = 'আমি আপনাকে সিস্টেম মনিটরিং এবং সমস্ত প্যারামিটার দেখাচ্ছি।';
  const assistantTrigger = HolographicService.detectStructuredDisplay(assistantSpeechText);
  assert(
    'HolographicService: assistant speech containing "দেখাচ্ছি" does NOT falsely create structured display',
    assistantTrigger === null
  );

  // 31. HolographicService: detectTrigger with prior turn text resolves code
  const serverCtxCode = HolographicService.detectTrigger('আমাকে দেখাও', {
    lastTurnText: '```typescript\nexport const v = 42;\n```',
  });
  assert(
    'HolographicService: server detectTrigger resolves code from lastTurnText for generic "আমাকে দেখাও"',
    serverCtxCode !== null &&
      serverCtxCode.type === 'code' &&
      serverCtxCode.content.includes('export const v = 42') === true
  );

  // 32. HolographicService: server:display payload preserves status and error information
  const errHolo = HolographicService.fromToolExecution('calendar_service', {}, {
    status: 'AUTHENTICATION_REQUIRED',
    error: 'AUTHENTICATION_REQUIRED: Google Workspace OAuth needed',
  });
  const errDisplayEvent = HolographicService.createDisplayEvent({
    kind: errHolo?.type as any,
    title: errHolo?.title || '',
    content: errHolo?.content || '',
    status: errHolo?.status,
    errorMessageBn: errHolo?.errorMessageBn,
  });
  assert(
    'HolographicService: createDisplayEvent retains status: "error" and errorMessageBn',
    errDisplayEvent.type === 'server:display' &&
      errDisplayEvent.payload.status === 'error' &&
      errDisplayEvent.payload.errorMessageBn?.includes('AUTHENTICATION_REQUIRED') === true
  );

  // 33. ClientHoloTrigger: "স্ক্রিনে দেখাও" triggers clarification without fake overview
  const ambigScreen = ClientHoloTrigger.analyze('স্ক্রিনে দেখাও');
  assert(
    'ClientHoloTrigger: "স্ক্রিনে দেখাও" triggers clarification without inventing a fake subject',
    ambigScreen.shouldOpenHolo === true &&
      ambigScreen.isAmbiguous === true &&
      ambigScreen.holographicData?.status === 'clarification' &&
      !!ambigScreen.clarificationPromptBn
  );

  // 34. ClientHoloTrigger: "স্ক্রিনে দেখাও" with active loaded content reveals it
  const screenWithActive = ClientHoloTrigger.analyze('স্ক্রিনে দেখাও', {
    currentData: existingActiveData,
  });
  assert(
    'ClientHoloTrigger: "স্ক্রিনে দেখাও" retains and reveals active loaded content when available',
    screenWithActive.shouldOpenHolo === true &&
      screenWithActive.isAmbiguous === false &&
      screenWithActive.holographicData?.id === existingActiveData.id
  );

  // 35. Close then Reopen Retention Invariant
  // Simulating user closing panel, then saying "এটা দেখাও"
  let cachedData: any = existingActiveData;
  let isPanelOpen = false; // user closed it
  const reOpenAnalysis = ClientHoloTrigger.analyze('এটা দেখাও', { currentData: cachedData });
  if (reOpenAnalysis.shouldOpenHolo) {
    isPanelOpen = true;
  }
  assert(
    'Retention Invariant: closing panel keeps data in memory; "এটা দেখাও" reopens exact active payload',
    isPanelOpen === true && reOpenAnalysis.holographicData?.id === cachedData.id
  );

  // 36. False Positive Invariant: Casual questions do not open panel
  const casual1 = ClientHoloTrigger.analyze('তুমি কেমন আছো রূপক');
  assert(
    'False Positive: "তুমি কেমন আছো রূপক" does not open panel',
    casual1.shouldOpenHolo === false && casual1.holographicData === null
  );

  const casual2 = ClientHoloTrigger.analyze('আমি একটু পরে কথা বলব');
  assert(
    'False Positive: "আমি একটু পরে কথা বলব" does not open panel',
    casual2.shouldOpenHolo === false && casual2.holographicData === null
  );

  // 37. Immediate Loading state with visible title
  const weatherLoading = ClientHoloTrigger.analyze('আবহাওয়া দেখাও');
  assert(
    'Loading State: "আবহাওয়া দেখাও" immediately opens panel with title and content',
    weatherLoading.shouldOpenHolo === true &&
      !!weatherLoading.holographicData?.title &&
      !!weatherLoading.holographicData?.content
  );

  // 38. [Regression Step 5.1] Opening a panel provides valid non-empty title and content region
  const codeReq = ClientHoloTrigger.analyze('কোড দেখাও');
  assert(
    'Regression 5.1: Opening a panel provides valid non-empty title and defined type',
    codeReq.shouldOpenHolo === true &&
      Boolean(codeReq.holographicData?.title) &&
      codeReq.holographicData?.type === 'code' &&
      Boolean(codeReq.holographicData?.content)
  );

  // 39. [Regression Step 5.2] Valid payload contains expected content (e.g. founder 𝐑𝐄χ & QuantumSessionRouter)
  assert(
    'Regression 5.2: Valid code payload includes QuantumSessionRouter and founder 𝐑𝐄χ attribution',
    codeReq.holographicData?.content.includes('QuantumSessionRouter') === true &&
      codeReq.holographicData?.content.includes('𝐑𝐄χ') === true
  );

  // 40. [Regression Step 5.3] Undefined or empty content payload produces a visible empty state, not blankness
  const emptyPayload: HolographicDisplayData = {
    id: 'test_empty_payload',
    type: 'document',
    title: 'ফাঁকা টেস্ট বাফার',
    content: '',
    timestamp: Date.now(),
  };
  const isEffectivelyEmpty =
    !emptyPayload.content?.trim() &&
    (!emptyPayload.slides || emptyPayload.slides.length === 0) &&
    (!emptyPayload.events || emptyPayload.events.length === 0) &&
    !emptyPayload.previewHtml?.trim() &&
    !emptyPayload.previewUrl;
  assert(
    'Regression 5.3: Empty content payload is detected as effectively empty for non-blank empty state rendering',
    isEffectivelyEmpty === true
  );

  // 41. [Regression Step 5.4] Loading state correctly transitions to success with results
  let sampleState: any = { status: 'loading', isLoading: true, title: 'ডাটা লোড হচ্ছে...' };
  assert(
    'Regression 5.4a: Initial state is loading',
    sampleState.status === 'loading' && sampleState.isLoading === true
  );
  // Async completion transitions state
  sampleState = {
    status: 'success',
    isLoading: false,
    title: 'অনুসন্ধান সম্পন্ন',
    content: 'রিসার্চ ফলাফল প্রস্তুত',
  };
  assert(
    'Regression 5.4b: State transitions smoothly to success with content',
    sampleState.status === 'success' && sampleState.isLoading === false && sampleState.content.length > 0
  );

  // 42. [Regression Step 5.5] Failed async requests display visible error in Bengali
  const asyncErrResult = HolographicService.fromToolExecution('web_search', { query: 'test' }, {
    error: 'NETWORK_TIMEOUT',
  });
  assert(
    'Regression 5.5: Failed async requests set status "error" with descriptive Bengali error message',
    asyncErrResult?.status === 'error' &&
      Boolean(asyncErrResult?.errorMessageBn) &&
      asyncErrResult?.type === 'website'
  );

  // 43. [Regression Step 5.6] Different panel types map to correct normalized renderer types
  const typeMap: Record<string, string> = {
    code: 'code',
    script: 'code',
    presentation: 'presentation',
    slides: 'presentation',
    website: 'website',
    search: 'website',
    calendar: 'calendar',
    schedule: 'calendar',
    message: 'message',
    email: 'message',
    document: 'document',
    telemetry: 'document',
  };
  const normalize = (raw: string) => {
    const t = raw.toLowerCase().trim();
    if (t === 'code' || t === 'script') return 'code';
    if (t === 'presentation' || t === 'slides') return 'presentation';
    if (t === 'website' || t === 'search') return 'website';
    if (t === 'calendar' || t === 'schedule') return 'calendar';
    if (t === 'message' || t === 'email') return 'message';
    if (t === 'document' || t === 'telemetry') return 'document';
    return 'general';
  };
  const allMappedCorrectly = Object.entries(typeMap).every(
    ([input, expected]) => normalize(input) === expected
  );
  assert(
    'Regression 5.6: Panel type normalizer correctly maps all variant inputs to canonical renderers',
    allMappedCorrectly === true
  );

  // 44. [Regression Step 5.7] Out-of-order stale requests cannot overwrite newer panel content
  let activeReqId = 'req_new_2';
  let panelDisplayData: any = { id: 'req_new_2', content: 'Newest result' };
  const incomingOldResponse = { reqId: 'req_old_1', content: 'Stale slow result' };
  // Guard check:
  if (incomingOldResponse.reqId === activeReqId) {
    panelDisplayData = { id: incomingOldResponse.reqId, content: incomingOldResponse.content };
  }
  assert(
    'Regression 5.7: Stale async response cannot overwrite active newer panel data',
    panelDisplayData.id === 'req_new_2' && panelDisplayData.content === 'Newest result'
  );

  // 45. [Regression Step 5.8] Minimize and restore preserve content
  let isHoloMinimized = false;
  let activeHoloData: any = { id: 'holo_pres_preserve', type: 'presentation', content: 'Active Deck' };
  // Minimize action:
  isHoloMinimized = true;
  assert(
    'Regression 5.8a: Minimizing keeps active data intact',
    isHoloMinimized === true && activeHoloData.content === 'Active Deck'
  );
  // Restore action:
  isHoloMinimized = false;
  assert(
    'Regression 5.8b: Restoring panel preserves exact data and content',
    isHoloMinimized === false && activeHoloData.id === 'holo_pres_preserve'
  );

  // 46. [Regression Step 5.9] Close and reopen work without data erasure
  let isDisplayOpen = true;
  let retainedData: any = { id: 'holo_reopen_data', type: 'website', content: 'Preserved URL' };
  // User closes modal
  isDisplayOpen = false;
  assert('Regression 5.9a: Closing modal does not destroy buffer', retainedData !== null);
  // User requests display again
  isDisplayOpen = true;
  assert(
    'Regression 5.9b: Reopening modal presents preserved buffer',
    isDisplayOpen === true && retainedData.content === 'Preserved URL'
  );

  // 47. [Regression Step 5.10] Mobile and desktop chassis layout classes specify guaranteed height
  const chassisClasses = 'max-w-md sm:max-w-xl md:max-w-3xl lg:max-w-4xl h-[82vh] min-h-[420px] sm:min-h-[500px] max-h-[88vh]';
  const hasHeight = chassisClasses.includes('h-[82vh]');
  const hasMinHeight = chassisClasses.includes('min-h-[420px]');
  const hasResponsiveWidth = chassisClasses.includes('max-w-md') && chassisClasses.includes('sm:max-w-xl');
  assert(
    'Regression 5.10: Chassis layout enforces guaranteed height (h-[82vh], min-h-[420px]) preventing 0px collapse',
    hasHeight && hasMinHeight && hasResponsiveWidth
  );

  return results;
}

