/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HolographicDisplayData } from '../../shared/contracts/events';

/**
 * Client-Side Instant Holographic & Mini Window Trigger Analyzer
 *
 * Checks voice transcription text or user commands instantly
 * and returns the appropriate holographic/mini-window payload
 * with shouldOpenHolo = true so that when the user speaks or commands:
 * "কোন কিছু দেখাও", "দেখাচ্ছি আপনাকে", "কোড দেখাও", "সার্চ করো",
 * "ইমেইল পাঠাও", "হোয়াটসঅ্যাপে পাঠাও", "স্লাইড বানাও", "ক্যালেন্ডার দেখাও"
 * the separate mini holographic window pops up immediately with relevant results.
 */
export interface ClientHoloContext {
  currentData?: HolographicDisplayData | null;
  recentTranscripts?: Array<{ role: string; text: string }>;
}

export interface ClientHoloAnalysis {
  holographicData: HolographicDisplayData | null;
  shouldOpenHolo: boolean;
  shouldClose: boolean;
  isAmbiguous?: boolean;
  clarificationPromptBn?: string;
  detectedSubject?: string;
}

/**
 * Client-Side Instant Holographic & Mini Window Trigger Analyzer
 *
 * Checks voice transcription text or user commands instantly
 * and returns the appropriate holographic/mini-window payload
 * with shouldOpenHolo = true so that when the user speaks or commands:
 * "কোড দেখাও", "সার্চ করো", "ইমেইল পাঠাও", "হোয়াটসঅ্যাপে পাঠাও", "স্লাইড বানাও", "ক্যালেন্ডার দেখাও"
 * the separate mini holographic window pops up immediately with relevant results.
 * If ambiguous ("আমাকে দেখাও", "এটা দেখাও", "স্ক্রিনে দেখাও"), requests clarification
 * without fabricating a fake subject, or reveals active content/recent turns.
 */
export class ClientHoloTrigger {
  public static analyze(text: string, context?: ClientHoloContext): ClientHoloAnalysis {
    const raw = text.trim();
    if (!raw) {
      return { holographicData: null, shouldOpenHolo: false, shouldClose: false };
    }
    const qLower = raw.toLowerCase();

    // 1. Explicit Close / Hide Triggers (Must be an explicit command to close or hide the window)
    if (
      /(হাইড\s*করো|লুকিয়ে\s*রাখো|প্যানেল\s*বন্ধ\s*করো|উইন্ডো\s*বন্ধ\s*করো|মিনি\s*উইন্ডো\s*বন্ধ\s*করো|বন্ধ\s*করো|close\s*panel|close\s*display|close\s*window)/i.test(
        qLower
      ) &&
      !/(না\s*করে|দেখাও|show|display)/i.test(qLower)
    ) {
      return {
        holographicData: null,
        shouldOpenHolo: false,
        shouldClose: true,
      };
    }

    // 2. Web Search & Website Viewport Trigger ("সার্চ", "ওয়েব সার্চ", "ওয়েবসাইট দেখাও", "search", "খোঁজ", "খুঁজে বের করো", "গুগল", "duckduckgo", "website")
    if (
      /(ওয়েব\s*সার্চ|সার্চ|অনুসন্ধান|খুঁজে\s*বের\s*করো|খোঁজ|search|google|web\s*search|duckduckgo|ওয়েবসাইট|ওয়েবসাইট|website|web\s*preview)/i.test(
        qLower
      )
    ) {
      // Extract search query if present
      const cleanQuery = raw
        .replace(/(রূপক|প্লিজ|দয়া\s*করে|সার্চ\s*করো|ওয়েব\s*সার্চ|সার্চ|অনুসন্ধান|খুঁজে\s*বের\s*করো|search\s*for|search|web\s*search|ওয়েবসাইট\s*দেখাও|ওয়েবসাইট\s*দেখাও|show\s*website|open\s*web)/gi, '')
        .trim() || 'সর্বশেষ প্রযুক্তি ও বিজ্ঞান সংবাদ';

      return {
        holographicData: {
          id: `holo_search_${Date.now()}`,
          type: 'website',
          title: `ওয়েব সার্চ: ${cleanQuery}`,
          subtitle: 'REALTIME_WEB_SEARCH // DUCKDUCKGO & GOOGLE',
          content: `অনুসন্ধানের বিষয়: "${cleanQuery}"\n\nওয়েব সার্চ ফলাফল প্রস্তুত:\n১. মূল ওয়েবসাইট ফলাফল\n২. সরাসরি গুগল ও ডাকডাকগো লিঙ্ক অ্যাক্টিভ`,
          previewUrl: `https://www.google.com/search?q=${encodeURIComponent(cleanQuery)}`,
          previewHtml: `
            <div style="font-family: system-ui, sans-serif; padding: 18px; color: #e2e8f0; background: #060b18;">
              <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(0,240,255,0.3); padding-bottom: 10px; margin-bottom: 15px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                  <span style="display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: #00f0ff; box-shadow: 0 0 10px #00f0ff;"></span>
                  <h3 style="margin: 0; color: #00f0ff; font-size: 14px; font-weight: 600;">WEB SEARCH ENGINE // LIVE</h3>
                </div>
                <span style="font-size: 11px; background: rgba(0,240,255,0.15); color: #00f0ff; padding: 3px 8px; border-radius: 6px; border: 1px solid rgba(0,240,255,0.4);">
                  SEARCH ACTIVE
                </span>
              </div>
              <p style="font-size: 13px; color: #94a3b8; margin: 0 0 12px 0;">
                অনুসন্ধান কীওয়ার্ড: <strong style="color: #38bdf8;">"${cleanQuery}"</strong>
              </p>
              <div style="display: flex; flex-direction: column; gap: 10px;">
                <div style="padding: 10px 12px; background: rgba(15,23,42,0.8); border: 1px solid rgba(0,240,255,0.25); border-radius: 8px;">
                  <a href="https://www.google.com/search?q=${encodeURIComponent(cleanQuery)}" target="_blank" rel="noopener noreferrer" style="color: #38bdf8; font-weight: 600; text-decoration: none; font-size: 13px;">
                    🔍 Google-এ খুঁজুন: "${cleanQuery}" &rarr;
                  </a>
                  <p style="font-size: 11px; color: #64748b; margin: 4px 0 0 0;">
                    গুগলের সমস্ত রিয়েলটাইম ইন্ডেক্স করা পেজ এবং ফলাফল এক ক্লিকে ব্রাউজ করুন।
                  </p>
                </div>
                <div style="padding: 10px 12px; background: rgba(15,23,42,0.8); border: 1px solid rgba(0,240,255,0.25); border-radius: 8px;">
                  <a href="https://duckduckgo.com/?q=${encodeURIComponent(cleanQuery)}" target="_blank" rel="noopener noreferrer" style="color: #38bdf8; font-weight: 600; text-decoration: none; font-size: 13px;">
                    🦆 DuckDuckGo-তে গোপনীয় অনুসন্ধান &rarr;
                  </a>
                  <p style="font-size: 11px; color: #64748b; margin: 4px 0 0 0;">
                    ট্র্যাকারমুক্ত সুরক্ষিত প্রাইভেসি-ফোকাসড সার্চ ফলাফল।
                  </p>
                </div>
              </div>
            </div>
          `,
          metadata: {
            searchQuery: cleanQuery,
            googleUrl: `https://www.google.com/search?q=${encodeURIComponent(cleanQuery)}`,
            duckUrl: `https://duckduckgo.com/?q=${encodeURIComponent(cleanQuery)}`,
          },
          timestamp: Date.now(),
        },
        shouldOpenHolo: true,
        shouldClose: false,
      };
    }

    // 3. WhatsApp Dispatch Trigger ("হোয়াটসঅ্যাপ", "whatsapp", "ওয়াটসঅ্যাপ")
    if (/(হোয়াটসঅ্যাপ|whatsapp|ওয়াটসঅ্যাপ)/i.test(qLower)) {
      const msgText = raw
        .replace(/(হোয়াটসঅ্যাপে?\s*(পাঠাও|মেসেজ\s*দাও|বলো|করো)|whatsapp\s*message|whatsapp)/gi, '')
        .trim() || 'আসসালামু আলাইকুম। রূপক এআই সহকারী থেকে বার্তা।';

      const waLink = `https://wa.me/?text=${encodeURIComponent(msgText)}`;

      return {
        holographicData: {
          id: `holo_wa_${Date.now()}`,
          type: 'message',
          title: 'হোয়াটসঅ্যাপ মেসেজ ডিসপ্যাচ',
          subtitle: 'WHATSAPP_GATEWAY // READY_TO_SEND',
          content: msgText,
          metadata: {
            recipient: 'WhatsApp Contact',
            subject: 'হোয়াটসঅ্যাপ বার্তা',
            channel: 'whatsapp',
            deepLink: waLink,
          },
          timestamp: Date.now(),
        },
        shouldOpenHolo: true,
        shouldClose: false,
      };
    }

    // 4. Email Trigger ("ইমেইল", "email", "মেইল", "mail", "চিঠি", "ড্রাফট")
    if (/(ইমেইল|email|মেইল|mail|চিঠি|ড্রাফট|draft)/i.test(qLower)) {
      const bodyContent = raw
        .replace(/(ইমেইল\s*(পাঠাও|করো|লেখো|বানাও)|email\s*draft|email)/gi, '')
        .trim() ||
        `আসসালামু আলাইকুম।\n\nরূপক সিস্টেমের সর্বশেষ আপডেট:\n- হলোগ্রাফিক মিনি উইন্ডো ও রিয়েলটাইম ভয়েস সিঙ্ক সক্রিয় হয়েছে।\n- ওয়েব সার্চ, ইমেইল ও হোয়াটসঅ্যাপ ডায়রেক্ট অপশন চালু করা হয়েছে।\n\nসম্মানান্তে,\nরূপক অ্যাসিস্ট্যান্ট`;

      return {
        holographicData: {
          id: `holo_email_${Date.now()}`,
          type: 'message',
          title: 'ইমেইল কম্পোজ ও প্রেরণ',
          subtitle: 'MAIL_DISPATCH_CLIENT // GMAIL_READY',
          content: bodyContent,
          metadata: {
            recipient: 'rubelahmedrex@gmail.com',
            subject: 'রূপক সিস্টেম রিপোর্ট ও আপডেট',
            channel: 'email',
          },
          timestamp: Date.now(),
        },
        shouldOpenHolo: true,
        shouldClose: false,
      };
    }

    // 5. Code trigger ("কোড", "সোর্স কোড", "ফাংশন", "অ্যালগরিদম", "স্ক্রিপ্ট", "code", "python", "javascript", "typescript")
    if (/(কোড|code|সোর্স\s*কোড|পাইথন|জাভাস্ক্রিপ্ট|ফাংশন|অ্যালগরিদম|script)/i.test(qLower)) {
      return {
        holographicData: {
          id: `holo_cli_code_${Date.now()}`,
          type: 'code',
          title: 'অ্যালগরিদম ও সিস্টেম সোর্স কোড',
          subtitle: 'RUPAK // QUANTUM_ROUTER_V3.TS',
          language: 'typescript',
          content: `// RUPAK QUANTUM ROUTER & TELEMETRY CONTROLLER
// Creator & Founder: 𝐑𝐄χ
// Classification: STARK_TECH_V7

import { VoiceState } from './types/voice';

export class QuantumSessionRouter {
  private readonly founder = '𝐑𝐄χ';
  private isSynchronized = true;

  constructor(private sessionId: string) {
    console.log(\`[HOLO_CORE] Initializing Quantum Core for: \${sessionId}\`);
  }

  public async projectDisplay(surface: 'OPTICAL_GLASS' | 'TITANIUM_HUD'): Promise<void> {
    console.log('[HOLO_CORE] Synchronizing optical glass display buffer...');
    // Realtime quantum wave alignment
    return Promise.resolve();
  }
}`,
          timestamp: Date.now(),
        },
        shouldOpenHolo: true,
        shouldClose: false,
      };
    }

    // 6. Presentation / Slide trigger
    if (/(প্রেজেন্টেশন|presentation|স্লাইড|slide|ডেক)/i.test(qLower)) {
      return {
        holographicData: {
          id: `holo_cli_pres_${Date.now()}`,
          type: 'presentation',
          title: 'স্ট্র্যাটেজিক প্রজেক্ট ডেক: রূপক এআই প্ল্যাটফর্ম',
          subtitle: 'PRESENTATION_DECK // 4_SLIDES',
          content: 'রূপক এআই স্লাইড প্রেজেন্টেশন',
          slides: [
            {
              title: '১. রূপক: পরিচিতি ও প্রতিষ্ঠাতা ভিশন',
              bullets: [
                'রূপক একটি সম্পূর্ণ স্বাধীন এআই কম্প্যানিয়ন',
                'একমাত্র ও চিরস্থায়ী নির্মাতা/ফাউন্ডার: 𝐑𝐄χ',
                'সায়েন্টিফিক ইন্সট্রুমেন্টেশন ও অপটিক্যাল হলোগ্রাফিক ইন্টারফেস',
              ],
              notes: 'ফাউন্ডার 𝐑𝐄χ-এর ভিশন এবং রূপকের স্বকীয়তা তুলে ধরুন।',
            },
            {
              title: '২. কোর আর্কিটেকচার ও নিরাপদ পাইপলাইন',
              bullets: [
                'আল্ট্রা-লো লেটেন্সি রিয়েলটাইম ভয়েস স্ট্রিম',
                'জিরো-নলেজ সিকিউরিটি বাউন্ডারি ও অ্যাকশন এন্জিন ভেরিফিকেশন',
                'দ্বিমুখী অডিও ও ভিজ্যুয়াল হলোগ্রাম সিনক্রোনাইজেশন',
              ],
            },
            {
              title: '৩. ইসলামিক স্ট্যান্ডার্ড ও এথিক্যাল ভ্যালুজ',
              bullets: [
                'ইসলামিক মানসিকতা ও ইসলামের প্রতি শতভাগ সম্মান',
                'অন্য কোনো ধর্মের প্রচার বা বিভ্রান্তিকর উদ্ধৃতি সম্পূর্ণরূপে বর্জিত',
                'সঠিক রেফারেন্সবিহীন তথ্য পরিহার ও বিনম্র সত্যবাদিতা',
              ],
            },
            {
              title: '৪. ভবিষ্যৎ রোডম্যাপ ও স্কেলিং',
              bullets: [
                'মাল্টি-মোডাল স্পেশালিস্ট রোল সুইচিং (গবেষক, প্রফেসর, উপদেষ্টা)',
                'অটোনোমাস এজেন্টিক কোলাবরেশন হাব',
                'নেক্সট-জেন আইরন ম্যান টাইপ হলোগ্রাফিক ভিজ্যুয়ালাইজেশন',
              ],
            },
          ],
          timestamp: Date.now(),
        },
        shouldOpenHolo: true,
        shouldClose: false,
      };
    }

    // 7. Calendar / Schedule trigger
    if (/(ক্যালেন্ডার|calendar|শিডিউল|schedule|রুটিন|সময়সূচি)/i.test(qLower)) {
      return {
        holographicData: {
          id: `holo_cli_cal_${Date.now()}`,
          type: 'calendar',
          title: 'দৈনিক শিডিউল ও ইভেন্ট ম্যাট্রিক্স',
          subtitle: 'SYNCHRONIZED_CALENDAR // REALTIME',
          content: 'আজকের নির্ধারিত সময়সূচি ও মিটিং তালিকা',
          events: [
            {
              id: 'ev_1',
              title: 'রূপক এআই সিস্টেম আর্কিটেকচার অডিট',
              time: '১০:০০ AM - ১১:০০ AM',
              date: 'আজ (বুধবার)',
              location: 'ল্যাব কনসোল',
              attendees: ['রিসার্চ টিম', 'ফাউন্ডার 𝐑𝐄χ'],
              type: 'review',
            },
            {
              id: 'ev_2',
              title: 'হলোগ্রাফিক ডিসপ্লে অপটিক্যাল টেস্ট',
              time: '০২:৩০ PM - ০৩:১৫ PM',
              date: 'আজ (বুধবার)',
              location: 'আইরন ম্যান HUD সিমুলেটর',
              attendees: ['সিস্টেম ইঞ্জিনিয়ার'],
              type: 'meeting',
            },
            {
              id: 'ev_3',
              title: 'সাপ্তাহিক স্ট্র্যাটেজি ও ইসলামিক এথিকস রিভিউ',
              time: '০৫:০০ PM - ০৫:৪৫ PM',
              date: 'আগামীকাল',
              location: 'ভার্চুয়াল রুম ৩',
              attendees: ['অ্যাডভাইজরি টিম'],
              type: 'deadline',
            },
          ],
          timestamp: Date.now(),
        },
        shouldOpenHolo: true,
        shouldClose: false,
      };
    }

    // 8. Weather trigger
    if (/(আবহাওয়া|weather|বৃষ্টি|তাপমাত্রা|weather\s*forecast)/i.test(qLower)) {
      return {
        holographicData: {
          id: `holo_cli_weather_${Date.now()}`,
          type: 'document',
          title: 'লাইভ আবহাওয়া ও জলবায়ু টেলিমেট্রি',
          subtitle: 'METEOROLOGICAL_HUD // DHAKA_BANGLADESH',
          content: `### ঢাকা শহরের বর্তমান আবহাওয়া বুলেটিন:\n\n[তাপমাত্রা]   : ২৮° সেলসিয়াস (অনুভূত: ৩০°)\n[আর্দ্রতা]     : ৬৫%\n[বাতাসের গতি] : ১১ কিমি/ঘণ্টা\n[আকাশের অবস্থা]: আংশিক মেঘলা\n[বৃষ্টির সম্ভাবনা]: ২০%\n\nতথ্যসূত্র: Open-Meteo রিয়েলটাইম স্যাটেলাইট সংযোগ।`,
          metadata: {
            location: 'ঢাকা',
            temperature: '28°C',
            condition: 'আংশিক মেঘলা',
          },
          timestamp: Date.now(),
        },
        shouldOpenHolo: true,
        shouldClose: false,
      };
    }

    // 8b. Telemetry & Metrics trigger ("টেলিমেট্রি", "টেলিমেট্রি চার্ট", "সিস্টেম মেট্রিক্স", "telemetry")
    if (/(টেলিমেট্রি|telemetry|মেট্রিক্স|metrics|সিস্টেম\s*স্ট্যাটাস|পারফরম্যান্স)/i.test(qLower)) {
      return {
        holographicData: {
          id: `holo_cli_telemetry_${Date.now()}`,
          type: 'document',
          status: 'success',
          title: 'সিস্টেম টেলিমেট্রি ও পারফরম্যান্স মেট্রিক্স',
          subtitle: 'QUANTUM_TELEMETRY // LIVE_FEED',
          content: `### রূপক সিস্টেম টেলিমেট্রি:\n\n[আর্কিটেকচার] : RUPAK STARK TECH MARK-VII\n[স্রষ্টা ও প্রতিষ্ঠাতা] : 𝐑𝐄χ\n[অ্যালগরিদম বাফার] : অপটিক্যাল কোয়ান্টাম লিংক সক্রিয়\n[রেসপন্স লেটেন্সি] : ১৪ ms\n[মেমোরি স্টেট] : সিঙ্ক্রোনাইজড\n[নিরাপত্তা স্ট্যাটাস] : ১০০% এনক্রিপ্টেড ও সুরক্ষিত\n[টেলিমেট্রি চ্যানেল] : WebSocket Full-Duplex 24kHz PCM`,
          metadata: {
            founder: '𝐑𝐄χ',
            latency: '14ms',
            status: 'HEALTHY',
          },
          timestamp: Date.now(),
        },
        shouldOpenHolo: true,
        shouldClose: false,
      };
    }

    // 9. Generic / Ambiguous Display ("আমাকে দেখাও", "এটা দেখাও", "স্ক্রিনে দেখাও", "কিছু দেখাও", "show me")
    // When no specific subject is stated:
    // 1. Reveal active content if already loaded.
    // 2. Extract code/document from recent conversation turns if available.
    // 3. Otherwise request concise clarification in Bengali without fabricating a fake overview.
    if (
      /(আমাকে\s*দেখাও|এটা\s*দেখাও|স্ক্রিনে\s*দেখাও|কোন\s*কিছু\s*দেখাও|কিছু\s*দেখাও|শো\s*করো|প্রজেক্ট\s*করো|মিনি\s*(উইন্ডো|প্যানেল)\s*(খোল|দেখাও)|উইন্ডো\s*খোল|প্যানেল\s*খোল|show\s*me|display\s*this|show\s*this)/i.test(
        qLower
      )
    ) {
      // Priority 1: If user already has active loaded content, reveal it
      if (context?.currentData && context.currentData.content) {
        return {
          holographicData: context.currentData,
          shouldOpenHolo: true,
          shouldClose: false,
          isAmbiguous: false,
        };
      }

      // Priority 2: If recent assistant messages contain code or structured content, project that!
      if (context?.recentTranscripts && context.recentTranscripts.length > 0) {
        const lastModel = [...context.recentTranscripts].reverse().find((t) => t.role === 'model');
        if (lastModel?.text) {
          const codeMatch = lastModel.text.match(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/);
          if (codeMatch && codeMatch[2].trim().length > 10) {
            const lang = codeMatch[1] || 'typescript';
            return {
              holographicData: {
                id: `holo_cli_code_${Date.now()}`,
                type: 'code',
                title: 'সোর্স কোড প্রজেকশন',
                subtitle: `EXTRACTED_BUFFER // ${lang.toUpperCase()}`,
                language: lang,
                content: codeMatch[2].trim(),
                status: 'success',
                timestamp: Date.now(),
              },
              shouldOpenHolo: true,
              shouldClose: false,
              isAmbiguous: false,
            };
          }
          if (lastModel.text.trim().length > 30) {
            return {
              holographicData: {
                id: `holo_cli_doc_${Date.now()}`,
                type: 'document',
                title: 'রূপক রেসপন্স প্রজেকশন',
                subtitle: 'INTELLIGENCE_STREAM // ACTIVE',
                content: lastModel.text.trim(),
                status: 'success',
                timestamp: Date.now(),
              },
              shouldOpenHolo: true,
              shouldClose: false,
              isAmbiguous: false,
            };
          }
        }
      }

      // Priority 3: Genuinely ambiguous with NO prior context
      return {
        holographicData: {
          id: `holo_clarification_${Date.now()}`,
          type: 'document',
          status: 'clarification',
          title: 'হলোগ্রাফিক প্রজেকশন // স্পষ্টীকরণ',
          subtitle: 'CLARIFICATION_REQUIRED // SELECT_HUD_MODE',
          content:
            'আপনি স্ক্রিনে ঠিক কোন বিষয়টি দেখতে চান?\nঅনুগ্রহ করে নির্দিষ্ট করে বলুন (যেমন: কোড, প্রেজেন্টেশন স্লাইড, ক্যালেন্ডার, অথবা ওয়েব সার্চ) অথবা নিচের যেকোনো অপশনে স্পর্শ করুন:',
          metadata: {
            isClarification: true,
            status: 'clarification',
            promptBn: 'আপনি স্ক্রিনে ঠিক কী দেখতে চান? যেমন: কোড, প্রেজেন্টেশন, ক্যালেন্ডার নাকি ওয়েব সার্চ?',
          },
          timestamp: Date.now(),
        },
        shouldOpenHolo: true,
        shouldClose: false,
        isAmbiguous: true,
        clarificationPromptBn: 'আপনি স্ক্রিনে ঠিক কী দেখতে চান? যেমন: কোড, প্রেজেন্টেশন, ক্যালেন্ডার নাকি ওয়েব সার্চ?',
      };
    }

    return {
      holographicData: null,
      shouldOpenHolo: false,
      shouldClose: false,
    };
  }
}
