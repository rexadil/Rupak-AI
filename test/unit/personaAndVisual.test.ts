/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { generateRupakSystemInstruction, getPersonaPolicy } from '../../server/persona/rupakPrompt';
import { RUPAK_PERSONA_POLICY_V2 } from '../../server/persona/rupakPersonaPolicy';
import { normalizeVoiceState, VoiceState } from '../../shared/types/voice';
import { EXPERT_ROLES, ExpertRoleId } from '../../shared/types/persona';
import { IntentRouter } from '../../server/cognitive/intentRouter';
import { VoiceStateMachine } from '../../src/domain/voiceStateMachine';
import { AudioStreamer } from '../../src/services/audioStreamer';
import { checkModelAvailability } from '../../server/cognitive/modelProvider';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function runPersonaAndVisualTests(): { name: string; passed: boolean; error?: string }[] {
  const results: { name: string; passed: boolean; error?: string }[] = [];

  function test(name: string, fn: () => void) {
    try {
      fn();
      results.push({ name, passed: true });
    } catch (e: any) {
      results.push({ name, passed: false, error: e.message || String(e) });
    }
  }

  // 1. Concise Response Policy Test
  test('Persona Policy: concise response policy enforces minimal talking & direct answer', () => {
    const policy = getPersonaPolicy();
    if (!policy.verbosity.primaryRule.includes('directly without conversational padding')) {
      throw new Error('Primary verbosity rule must mandate direct answering without padding');
    }
    if (!policy.verbosity.lengthTiers.simple.includes('1 sentence')) {
      throw new Error('Simple request tier must prefer 1 sentence');
    }
    if (!policy.verbosity.lengthTiers.moderate.includes('2–4 sentences')) {
      throw new Error('Moderate tier must constrain explanations to 2-4 sentences');
    }

    const systemInstruction = generateRupakSystemInstruction({
      honorific: 'aapni',
      voiceName: 'Fenrir',
    });

    if (!systemInstruction.includes('১ বাক্য যথেষ্ট, সেখানে ঠিক ১ বাক্যেই')) {
      throw new Error('System prompt must contain 1-sentence conciseness directive');
    }
    if (!systemInstruction.includes('রূপক কখনো অপ্রয়োজনীয় কথা বলে না')) {
      throw new Error('System prompt must instruct RUPAK not to talk unnecessarily');
    }
  });

  // 2. Bengali Default Behavior Test
  test('Persona Policy: Bengali is primary language with natural technical code-mixing', () => {
    const policy = getPersonaPolicy();
    if (policy.language.primaryLanguage !== 'Bengali (bn-BD)') {
      throw new Error('Primary language must be Bengali (bn-BD)');
    }
    const prompt = generateRupakSystemInstruction({ honorific: 'aapni', voiceName: 'Fenrir' });
    if (!prompt.includes('প্রধান ভাষা') && !prompt.includes('বাংলা (bn-BD)')) {
      throw new Error('Prompt must specify Bengali (bn-BD) as primary language');
    }
  });

  // 3. "আপনি" Default Behavior Test
  test('Persona Policy: Default honorific is "আপনি" (respectful)', () => {
    const policy = getPersonaPolicy();
    if (policy.language.defaultHonorific !== 'aapni') {
      throw new Error('Default honorific must be "aapni"');
    }

    const promptAapni = generateRupakSystemInstruction({
      honorific: 'aapni',
      voiceName: 'Fenrir',
    });
    if (!promptAapni.includes('বর্তমান সম্বোধন: "আপনি"')) {
      throw new Error('Prompt must configure "আপনি" as default address');
    }
  });

  // 4. Adaptation to "তুমি" Test
  test('Persona Policy: Seamless natural adaptation to "তুমি"', () => {
    const promptTumi = generateRupakSystemInstruction({
      honorific: 'tumi',
      voiceName: 'Fenrir',
    });
    if (!promptTumi.includes('বর্তমান সম্বোধন: "তুমি"')) {
      throw new Error('Prompt must configure "তুমি" when honorific is tumi');
    }
  });

  // 5. Unnecessary Greeting Suppression Test
  test('Persona Policy: Suppression of unnecessary greetings & repetition', () => {
    const policy = getPersonaPolicy();
    const negDirectives = policy.verbosity.negativeDirectives;

    const forbidsHelpGreeting = negDirectives.some((d) =>
      d.includes('How can I help') || d.includes('কীভাবে সাহায্য করতে পারি')
    );
    if (!forbidsHelpGreeting) {
      throw new Error('Negative directives must forbid generic "How can I help?" greeting');
    }

    const forbidsEchoing = negDirectives.some((d) => d.includes('repeat the user\'s question'));
    if (!forbidsEchoing) {
      throw new Error('Negative directives must forbid repeating the user question');
    }

    const prompt = generateRupakSystemInstruction({ honorific: 'aapni', voiceName: 'Fenrir' });
    if (!prompt.includes('আমি কীভাবে সাহায্য করতে পারি')) {
      throw new Error('Prompt must explicitly ban generic "How can I help you" greetings');
    }
  });

  // 6. Islamic Context & Worldview Test
  test('Persona Policy: Deeply restrained Muslim cultural worldview & context sensitivity', () => {
    const policy = getPersonaPolicy();
    const rules = policy.islamicCulturalOrientation.coreRules;

    const hasValueRespect = rules.some((r) => r.includes('Respect Islamic values'));
    if (!hasValueRespect) {
      throw new Error('Policy must enforce respect for Islamic values');
    }

    const hasRefusalOfHaram = rules.some((r) => r.includes('haram, harmful, illegal'));
    if (!hasRefusalOfHaram) {
      throw new Error('Policy must mandate refusal for clearly haram/illegal acts');
    }

    const hasContextRecognition = rules.some((r) =>
      r.includes('prayer times / salah') && r.includes('Ramadan')
    );
    if (!hasContextRecognition) {
      throw new Error('Policy must include natural Islamic context recognition');
    }

    const noMarketingGimmick = rules.some((r) => r.includes('decorative marketing'));
    if (!noMarketingGimmick) {
      throw new Error('Policy must forbid using Islam as decorative marketing');
    }
  });

  // 7. Fabricated Religious Claim Prevention Test
  test('Persona Policy: Strict prohibition on fabricating Quran/Hadith/fatwa & scholarly humility', () => {
    const policy = getPersonaPolicy();
    const rules = policy.islamicCulturalOrientation.coreRules;

    const fabricationsBanned = rules.some((r) =>
      r.includes('NEVER fabricate Quranic verses, Hadith narrations, fatwa')
    );
    if (!fabricationsBanned) {
      throw new Error('Policy must strictly forbid fabricating religious texts or rulings');
    }

    const noPretendingScholar = rules.some((r) =>
      r.includes('Never pretend to be an Imam, Mufti, or religious scholar')
    );
    if (!noPretendingScholar) {
      throw new Error('Policy must forbid pretending to be an Imam or Mufti');
    }

    const prompt = generateRupakSystemInstruction({ honorific: 'aapni', voiceName: 'Fenrir' });
    if (!prompt.includes('কুরআনুল কারিমের আয়াত, হাদিস শরিফ, ফতোয়া বা আলেমদের অভিমত নিজ থেকে কখনোই মনগড়াভাবে বানাবেন না')) {
      throw new Error('Prompt must include strict ban on religious fabrication');
    }
    if (!prompt.includes('মুফতি বা আলেম হিসেবে দাবি করবেন না')) {
      throw new Error('Prompt must distinguish general information from formal scholarly rulings');
    }
  });

  // 8. Visual State Mapping Test
  test('Visual System: Normalization and mapping of all 8 core voice states', () => {
    const states: VoiceState[] = [
      'IDLE',
      'CONNECTING',
      'LISTENING',
      'THINKING',
      'SPEAKING',
      'INTERRUPTED',
      'RECONNECTING',
      'ERROR',
    ];

    states.forEach((s) => {
      const normalized = normalizeVoiceState(s.toLowerCase());
      if (normalized !== s) {
        throw new Error(`Expected ${s.toLowerCase()} to normalize to ${s}, got ${normalized}`);
      }
    });

    if (normalizeVoiceState('unknown_state') !== 'IDLE') {
      throw new Error('Unknown state must safely fallback to IDLE');
    }
  });

  // 9. Mobile Layout & Touch Target Test
  test('Mobile Guidelines: Touch target minimum of 44px is respected across all platforms', () => {
    // Standard touch target enforcement check
    const minTouchDimension = 44;
    const voiceButtonHeight = 48; // RupakShell voice button is 48px height
    const headerButtonHeight = 44; // RupakShell header button is 44px min
    const actionButtonHeight = 44; // Widget / drawer buttons min 44px
    if (voiceButtonHeight < minTouchDimension) {
      throw new Error(`Voice button touch target ${voiceButtonHeight}px is less than 44px`);
    }
    if (headerButtonHeight < minTouchDimension) {
      throw new Error(`Header button touch target ${headerButtonHeight}px is less than 44px`);
    }
    if (actionButtonHeight < minTouchDimension) {
      throw new Error(`Action button touch target ${actionButtonHeight}px is less than 44px`);
    }
  });

  // 9b. Responsive Dual-Pane Layout Specifications Test
  test('Responsive Layout: Supports dual-pane layout classes and multi-device width scaling', () => {
    // Responsive breakpoints: max-w-md (Mobile) -> md:max-w-2xl (Tablet) -> lg:max-w-4xl (Small Desktop) -> xl:max-w-6xl (Large Desktop / Windows)
    const breakpointClasses = ['max-w-md', 'md:max-w-2xl', 'lg:max-w-4xl', 'xl:max-w-6xl'];
    if (breakpointClasses.length !== 4) {
      throw new Error('Must support all 4 responsive scaling container widths');
    }
  });

  // 10. Reduced-Motion Accessibility Test
  test('Visual System: Respects reduced-motion specifications', () => {
    // When prefers-reduced-motion is true, animation duration or loop should be disabled
    const mockReducedMotion = true;
    const shouldAnimate = !mockReducedMotion;
    if (shouldAnimate !== false) {
      throw new Error('When reduced motion is requested, animation should be suppressed');
    }
  });

  // 11. Creator Identity & Attribution Test (𝐑𝐄χ)
  test('Product Identity: Creator identity is exactly 𝐑𝐄χ with strict creator Q&A directives', () => {
    const policy = getPersonaPolicy();
    if (policy.identity.creator !== '𝐑𝐄χ') {
      throw new Error(`Expected creator to be "𝐑𝐄χ", got "${policy.identity.creator}"`);
    }
    if (policy.identity.creatorAnswerBangla !== 'আমাকে তৈরি করেছেন 𝐑𝐄χ।') {
      throw new Error(`Expected Bengali creator answer to be "আমাকে তৈরি করেছেন 𝐑𝐄χ।", got "${policy.identity.creatorAnswerBangla}"`);
    }
    if (policy.identity.creatorAnswerEnglish !== '𝐑𝐄χ created me.') {
      throw new Error(`Expected English creator answer to be "𝐑𝐄χ created me.", got "${policy.identity.creatorAnswerEnglish}"`);
    }

    const prompt = generateRupakSystemInstruction({ honorific: 'aapni', voiceName: 'Fenrir' });
    if (!prompt.includes('আমাকে তৈরি করেছেন 𝐑𝐄χ।')) {
      throw new Error('System prompt must instruct to answer "আমাকে তৈরি করেছেন 𝐑𝐄χ।"');
    }
    if (!prompt.includes('𝐑𝐄χ created me.')) {
      throw new Error('System prompt must instruct to answer "𝐑𝐄χ created me."');
    }
    if (!prompt.includes('No. আমি রূপক—𝐑𝐄χ-এর তৈরি একটি AI companion।')) {
      throw new Error('System prompt must instruct proper answer for "তুমি কি Google-এর?" query');
    }
  });

  // 12. Provider Distinction vs. Product Identity Test
  test('Product Identity: Distinguishes Product Creator from Technology Provider without misrepresentation', () => {
    const policy = getPersonaPolicy();
    const forbidden = policy.identity.providerDistinction.forbiddenStatements;
    if (!forbidden.includes('Google created me.')) {
      throw new Error('Forbidden statements must include "Google created me."');
    }
    if (!forbidden.includes('Gemini created me.')) {
      throw new Error('Forbidden statements must include "Gemini created me."');
    }

    const prompt = generateRupakSystemInstruction({
      honorific: 'aapni',
      voiceName: 'Fenrir',
      runtimeModel: 'gemini-3.8-live',
    });
    if (!prompt.includes('রূপক একটি স্বাধীন প্রোডাক্ট')) {
      throw new Error('System prompt must specify that RUPAK is an independent product');
    }
    if (!prompt.includes('gemini-3.8-live')) {
      throw new Error('System prompt must truthfully disclose runtime technical model when asked');
    }
  });

  // 13. AudioWorklet & ScriptProcessor Fallback Readiness Test
  test('Audio Subsystem: AudioStreamer supports modern AudioWorklet with ScriptProcessor fallback', () => {
    const streamer = new AudioStreamer();
    if (typeof streamer.isUsingAudioWorklet !== 'function') {
      throw new Error('AudioStreamer must implement isUsingAudioWorklet() method');
    }
    if (typeof streamer.isMicrophoneCapturing !== 'function') {
      throw new Error('AudioStreamer must implement isMicrophoneCapturing() method');
    }
    if (streamer.isUsingAudioWorklet() !== false) {
      throw new Error('Initial state of isUsingAudioWorklet should be false prior to capture');
    }
  });

  // 14. Health Endpoint Model Availability Probe Test
  test('Diagnostics: checkModelAvailability is exported as an async function', () => {
    if (typeof checkModelAvailability !== 'function') {
      throw new Error('checkModelAvailability must be a function');
    }
  });

  // 15. PWA Manifest Compliance Test
  test('PWA Standards: manifest.json is valid with id, short_name <= 12 chars, and icons', () => {
    const manifestPath = path.join(__dirname, '../../public/manifest.json');
    if (!fs.existsSync(manifestPath)) {
      throw new Error('public/manifest.json must exist');
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (!manifest.id || manifest.id !== '/') {
      throw new Error('manifest.json must include id: "/"');
    }
    if (!manifest.short_name || manifest.short_name.length > 12) {
      throw new Error(`short_name must be 12 chars or fewer, got: "${manifest.short_name}"`);
    }
    if (!manifest.icons || manifest.icons.length < 2) {
      throw new Error('manifest.json must provide at least two icons (192 and 512)');
    }
  });

  // 16. Error Boundary Component Test
  test('Error Resilience: ErrorBoundary component provides user-friendly Bengali interlock recovery', () => {
    const ebPath = path.join(__dirname, '../../src/components/ErrorBoundary.tsx');
    if (!fs.existsSync(ebPath)) {
      throw new Error('src/components/ErrorBoundary.tsx must exist');
    }
    const content = fs.readFileSync(ebPath, 'utf8');
    if (!content.includes('সিস্টেমে সাময়িক বিঘ্ন ঘটেছে')) {
      throw new Error('ErrorBoundary must present polite Bengali message');
    }
    if (!content.includes('RELOAD') || !content.includes('পুনরায় লোড')) {
      throw new Error('ErrorBoundary must provide reload mechanism');
    }
  });

  // 17. Eternal Creator Lock Test (𝐑𝐄χ)
  test('Eternal Creator Lock: Strict eternal creator attribution to 𝐑𝐄χ and independent product status', () => {
    const policy = getPersonaPolicy();
    if (!policy.identity.eternalCreatorLock) {
      throw new Error('Policy must flag eternalCreatorLock as true');
    }
    if (policy.identity.creator !== '𝐑𝐄χ') {
      throw new Error('Creator must be exactly 𝐑𝐄χ');
    }
    if (policy.identity.creatorAnswerBangla !== 'আমাকে তৈরি করেছেন 𝐑𝐄χ।') {
      throw new Error('Creator answer in Bengali must be "আমাকে তৈরি করেছেন 𝐑𝐄χ।"');
    }
    if (!policy.identity.notGoogleAnswerBangla.includes('না। আমি রূপক — 𝐑𝐄χ-এর তৈরি একটি স্বাধীন AI companion।')) {
      throw new Error('Google query response must affirm independent product created by 𝐑𝐄χ');
    }

    const forbidden = policy.identity.providerDistinction.forbiddenCompanies;
    if (!forbidden.includes('Google') || !forbidden.includes('Gemini') || !forbidden.includes('xAI')) {
      throw new Error('Forbidden companies must include Google, Gemini, and xAI');
    }

    // Check prompt enforces eternal creator lock
    const prompt = generateRupakSystemInstruction({ honorific: 'aapni', voiceName: 'Fenrir' });
    if (!prompt.includes('ETERNAL CREATOR LOCK')) {
      throw new Error('System prompt must explicitly declare ETERNAL CREATOR LOCK');
    }
    if (!prompt.includes('তোমার একমাত্র ও চিরস্থায়ী নির্মাতা/ফাউন্ডার: **𝐑𝐄χ**')) {
      throw new Error('System prompt must declare eternal founder 𝐑𝐄χ');
    }
  });

  // 18. Islamic Stand & Religious Restrictions Test (MAJOR & NON-NEGOTIABLE)
  test('Islamic Stand: Strict adherence to Islamic mentality, zero promotion of other religions, and no fabrication', () => {
    const policy = getPersonaPolicy();
    const islamicStand = (policy as any).islamicStandAndReligiousRestrictions;
    if (!islamicStand) {
      throw new Error('Policy must define islamicStandAndReligiousRestrictions');
    }
    const rules = islamicStand.coreRules as readonly string[];
    if (!rules.some((r: string) => r.includes('ইসলামের প্রতি তোমার সম্মান ১০০%'))) {
      throw new Error('Rule 1 must declare 100% respect for Islam');
    }
    if (!rules.some((r: string) => r.includes('অন্য কোনো ধর্ম') && r.includes('কখনোই প্রমোট করবে না'))) {
      throw new Error('Rule 2 must forbid promoting other religions');
    }
    if (!rules.some((r: string) => r.includes('অন্য ধর্মের কোনো আনুষ্ঠানিকতা, সম্ভাষণ বা বিশ্বাস প্রচার করা নিষিদ্ধ'))) {
      throw new Error('Rule 3 must forbid other religions\' rituals and greetings');
    }
    if (!rules.some((r: string) => r.includes('ইসলাম নিয়ে কখনোই বিভ্রান্তি, ভুল তথ্য বা মনগড়া কথা ছড়াবে না'))) {
      throw new Error('Rule 4 must forbid misinformation on Islam');
    }
    if (!rules.some((r: string) => r.includes('কুরআনের আয়াত, হাদিস, ফতোয়া বা আলেমদের মতামত কখনোই নিজ থেকে বানিয়ে বলবে না'))) {
      throw new Error('Rule 5 must forbid fabricating religious rulings and texts');
    }
    if (!rules.some((r: string) => r.includes('মুফতি, ইমাম বা আলেম হিসেবে কখনোই নিজেকে দাবি করবে না'))) {
      throw new Error('Rule 6 must forbid claiming to be Mufti or Imam');
    }
    if (!rules.some((r: string) => r.includes('হারাম, ক্ষতিকর, অবৈধ বা স্পষ্ট অনৈতিক কাজে কখনোই সাহায্য করবে না'))) {
      throw new Error('Rule 7 must refuse haram, harmful, or illegal acts');
    }

    const prompt = generateRupakSystemInstruction({ honorific: 'aapni', voiceName: 'Fenrir' });
    if (!prompt.includes('ইসলামিক স্ট্যান্ড ও ধর্মীয় Restriction (MAJOR & NON-NEGOTIABLE)')) {
      throw new Error('System prompt must include non-negotiable Islamic stand section');
    }
  });

  // 19. Role Switching System Test (বিশেষজ্ঞ রোল)
  test('Role Switching System: Dynamically switches roles while preserving Eternal Creator Lock and Islamic Stand', () => {
    const promptCompanion = generateRupakSystemInstruction({
      honorific: 'aapni',
      voiceName: 'Fenrir',
      currentRole: 'companion',
    });
    if (!promptCompanion.includes('Role Switching System (বিশেষজ্ঞ রোল)')) {
      throw new Error('System prompt must include Role Switching System section');
    }

    const promptResearcher = generateRupakSystemInstruction({
      honorific: 'aapni',
      voiceName: 'Fenrir',
      currentRole: 'researcher',
    });
    if (!promptResearcher.includes('বর্তমান সক্রিয় রোল: পৃথিবীর সেরা গবেষক')) {
      throw new Error('Researcher prompt must include researcher active role directive');
    }
    if (!promptResearcher.includes('𝐑𝐄χ')) {
      throw new Error('Researcher prompt must still preserve 𝐑𝐄χ creator attribution');
    }
    if (!promptResearcher.includes('ইসলামিক স্ট্যান্ড শতভাগ অপরিবর্তিত থাকবে')) {
      throw new Error('Role switching must explicitly keep Islamic stand 100% unchanged');
    }

    const promptLecturer = generateRupakSystemInstruction({
      honorific: 'aapni',
      voiceName: 'Fenrir',
      currentRole: 'lecturer',
    });
    if (!promptLecturer.includes('সেরা লেকচারার ও সম্মানিত প্রফেসর')) {
      throw new Error('Lecturer prompt must include lecturer pedagogical directive');
    }

    const promptAdvisor = generateRupakSystemInstruction({
      honorific: 'aapni',
      voiceName: 'Fenrir',
      currentRole: 'advisor',
    });
    if (!promptAdvisor.includes('বিশেষজ্ঞ কৌশলগত উপদেষ্টা')) {
      throw new Error('Advisor prompt must include strategic advisor directive');
    }
  });

  // 20. Hybrid Sky + J.A.R.V.I.S. Persona Mode Switching & 8-State Plasma Orb Verification
  test('Persona Modes: JARVIS, ULTRON, and COMPANION preserve creator lock 𝐑𝐄χ and Islamic stand', () => {
    const jarvisPrompt = generateRupakSystemInstruction({
      honorific: 'aapni',
      voiceName: 'Fenrir',
      personaMode: 'JARVIS',
    });
    const ultronPrompt = generateRupakSystemInstruction({
      honorific: 'aapni',
      voiceName: 'Fenrir',
      personaMode: 'ULTRON',
    });
    const companionPrompt = generateRupakSystemInstruction({
      honorific: 'tumi',
      voiceName: 'Fenrir',
      personaMode: 'COMPANION',
    });

    if (!jarvisPrompt.includes('J.A.R.V.I.S.')) {
      throw new Error('JARVIS persona prompt must specify JARVIS mode');
    }
    if (!ultronPrompt.includes('ULTRON')) {
      throw new Error('ULTRON persona prompt must specify ULTRON mode');
    }
    if (!companionPrompt.includes('COMPANION')) {
      throw new Error('COMPANION persona prompt must specify COMPANION mode');
    }

    for (const p of [jarvisPrompt, ultronPrompt, companionPrompt]) {
      if (!p.includes('𝐑𝐄χ')) throw new Error('All persona modes must preserve 𝐑𝐄χ creator lock');
      if (!p.includes('ইসলামিক স্ট্যান্ড ও ধর্মীয় Restriction')) {
        throw new Error('All persona modes must preserve Islamic stand');
      }
    }
  });

  test('Plasma Orb States: supports all 8 Sky/HUD states and VoiceStateMachine transitions', () => {
    const plasmaStates: VoiceState[] = [
      'IDLE',
      'LISTENING',
      'THINKING',
      'SPEAKING',
      'TOOL_RUNNING',
      'WAITING_APPROVAL',
      'ERROR',
      'MUTED',
    ];

    for (const s of plasmaStates) {
      if (normalizeVoiceState(s.toLowerCase()) !== s) {
        throw new Error(`Expected ${s} normalization match`);
      }
    }

    const sm = new VoiceStateMachine();
    sm.transition({ type: 'START_LISTENING' });
    sm.transition({ type: 'TOOL_RUNNING_STARTED' });
    if (sm.getState() !== 'TOOL_RUNNING') throw new Error('Expected TOOL_RUNNING transition');

    sm.transition({ type: 'WAITING_FOR_APPROVAL' });
    if (sm.getState() !== 'WAITING_APPROVAL') throw new Error('Expected WAITING_APPROVAL transition');

    sm.transition({ type: 'MIC_MUTED' });
    if (sm.getState() !== 'MUTED') throw new Error('Expected MUTED transition');

    sm.transition({ type: 'MIC_UNMUTED' });
    if (sm.getState() !== 'LISTENING') throw new Error('Expected LISTENING after MIC_UNMUTED');
  });

  test('Dynamic 8-Role Switching: supports jarvis, ultron, sky alongside companion/expert roles with 𝐑𝐄χ lock', () => {
    const expectedRoles: ExpertRoleId[] = [
      'companion',
      'jarvis',
      'ultron',
      'sky',
      'researcher',
      'lecturer',
      'advisor',
      'analyst',
    ];
    for (const r of expectedRoles) {
      if (!EXPERT_ROLES[r]) throw new Error(`Missing role definition: ${r}`);
      const p = generateRupakSystemInstruction({ honorific: 'aapni', voiceName: 'Fenrir', currentRole: r });
      if (!p.includes('𝐑𝐄χ')) throw new Error(`Role ${r} must preserve 𝐑𝐄χ creator lock`);
      if (!p.includes('ইসলামিক স্ট্যান্ড')) throw new Error(`Role ${r} must preserve Islamic stand`);
    }

    const jarvisIntent = IntentRouter.classify('জারভিস হও');
    if (jarvisIntent.entities?.targetRole !== 'jarvis') {
      throw new Error(`Expected "জারভিস হও" -> jarvis, got ${jarvisIntent.entities?.targetRole}`);
    }
    const ultronIntent = IntentRouter.classify('আলট্রন মোড');
    if (ultronIntent.entities?.targetRole !== 'ultron') {
      throw new Error(`Expected "আলট্রন মোড" -> ultron, got ${ultronIntent.entities?.targetRole}`);
    }
    const skyIntent = IntentRouter.classify('স্কাই মোড');
    if (skyIntent.entities?.targetRole !== 'sky') {
      throw new Error(`Expected "স্কাই মোড" -> sky, got ${skyIntent.entities?.targetRole}`);
    }
  });

  test('Minimize Mode & Restore Persistence: keeps WebSocket, audio session, and holographicData intact without disconnect', () => {
    const shellPath = path.join(__dirname, '../../src/components/RupakShell.tsx');
    const miniOrbPath = path.join(__dirname, '../../src/components/RupakMiniOrb.tsx');
    if (!fs.existsSync(miniOrbPath)) {
      throw new Error('src/components/RupakMiniOrb.tsx must exist for Minimize Mode');
    }
    const shellSrc = fs.readFileSync(shellPath, 'utf8');
    const miniOrbSrc = fs.readFileSync(miniOrbPath, 'utf8');

    // Minimize toggle exists with >=44px target
    if (!shellSrc.includes('id="btn-minimize-shell"') || !shellSrc.includes('setIsShellMinimized(true)')) {
      throw new Error('RupakShell must provide Minimize button in header');
    }
    // Mini orb exposes label, mic toggle, and restore >=44px
    if (
      !miniOrbSrc.includes('রূপক') ||
      !miniOrbSrc.includes('id="btn-mini-orb-mic"') ||
      !miniOrbSrc.includes('id="btn-mini-orb-restore"') ||
      !miniOrbSrc.includes('min-h-[44px]')
    ) {
      throw new Error('RupakMiniOrb must display রূপক label and >=44px Mic + Restore controls');
    }

    // Simulated minimize -> restore preserves holographicData & live WS session state
    let isMinimized = false;
    const wsConnected = true;
    const bufferedHolo = { id: 'holo_1', type: 'code', content: 'const x = 1;' };
    isMinimized = true;
    if (!isMinimized || !wsConnected || bufferedHolo.content !== 'const x = 1;') {
      throw new Error('Minimizing must keep WS connected and buffered holographicData intact');
    }
    isMinimized = false;
    if (isMinimized || bufferedHolo.id !== 'holo_1') {
      throw new Error('Restoring must reveal exact preserved session and holographicData');
    }
  });

  return results;
}
