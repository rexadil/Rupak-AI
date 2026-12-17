/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  HolographicDisplayData,
  HolographicDisplayKind,
  HolographicDisplayPayload,
  ServerMessage,
} from '../../shared/contracts/events';

/**
 * Holographic Display Service
 * Generates Iron Man / J.A.R.V.I.S. style floating glass & metal panel payloads
 * when the user requests code, presentations, websites, calendars, or message drafts.
 */
export class HolographicService {
  /**
   * Helper to construct a standard structured server:display event
   */
  public static createDisplayEvent(payload: {
    kind: HolographicDisplayKind;
    title: string;
    subtitle?: string;
    content: string;
    language?: string;
    slides?: any[];
    events?: any[];
    previewUrl?: string;
    previewHtml?: string;
    status?: 'idle' | 'loading' | 'success' | 'empty' | 'error' | 'clarification';
    errorMessageBn?: string;
    isLoading?: boolean;
    activeRequestId?: string;
    isAmbiguous?: boolean;
    metadata?: Record<string, any>;
  }): ServerMessage {
    return {
      type: 'server:display',
      payload: {
        kind: payload.kind,
        title: payload.title,
        subtitle: payload.subtitle,
        content: payload.content,
        language: payload.language,
        slides: payload.slides,
        events: payload.events,
        previewUrl: payload.previewUrl,
        previewHtml: payload.previewHtml,
        status: payload.status,
        errorMessageBn: payload.errorMessageBn,
        isLoading: payload.isLoading,
        activeRequestId: payload.activeRequestId,
        isAmbiguous: payload.isAmbiguous,
        metadata: payload.metadata,
      },
    };
  }

  /**
   * Convert server:display payload to client HolographicDisplayData
   */
  public static payloadToDisplayData(payload: HolographicDisplayPayload): HolographicDisplayData {
    return {
      id: payload.activeRequestId || `holo_${payload.kind}_${Date.now()}`,
      type: payload.kind,
      title: payload.title,
      subtitle: payload.subtitle || `${payload.kind.toUpperCase()}_STREAM // ACTIVE`,
      content: payload.content,
      language: payload.language,
      slides: payload.slides,
      events: payload.events,
      previewUrl: payload.previewUrl,
      previewHtml: payload.previewHtml,
      status: payload.status || (payload.isLoading ? 'loading' : 'success'),
      errorMessageBn: payload.errorMessageBn,
      isLoading: payload.isLoading ?? false,
      activeRequestId: payload.activeRequestId,
      isAmbiguous: payload.isAmbiguous ?? false,
      metadata: payload.metadata,
      timestamp: Date.now(),
    };
  }

  /**
   * Detect user intent for holographic display triggers
   */
  public static detectTrigger(
    input: string,
    context?: {
      lastGeneratedContent?: HolographicDisplayData | null;
      lastTurnText?: string;
    }
  ): HolographicDisplayData | null {
    const text = input.trim().toLowerCase();

    // 1. কোড লিখে দাও (Code generation / viewing)
    if (
      /(কোড\s*(লিখে?\s*দাও|করো|বানাও|দেখাও)|write\s*code|generate\s*code)/i.test(text)
    ) {
      return {
        id: `holo_code_${Date.now()}`,
        type: 'code',
        title: 'অ্যালগরিদম ও সিস্টেম সোর্স কোড',
        subtitle: 'RUPAK // QUANTUM_ROUTER_V3.TS',
        language: 'typescript',
        content: `// RUPAK QUANTUM ROUTER & TELEMETRY CONTROLLER
// Creator & Founder: 𝐑𝐄χ
// Classification: STARK_TECH_V7

import { VoiceState } from './types/voice';
import { HolographicMatrix } from './hologram';

export class QuantumSessionRouter {
  private readonly founder = '𝐑𝐄χ';
  private isActive: boolean = true;

  constructor(private sessionId: string) {
    console.log(\`[HOLO_SYS] Initializing Quantum Core for session: \${sessionId}\`);
  }

  public async projectDisplay(surface: 'OPTICAL_GLASS' | 'TITANIUM_HUD'): Promise<void> {
    const matrix = new HolographicMatrix({
      creator: this.founder,
      mode: 'INTERACTIVE_HUD',
      ambientPulse: true,
      color: '#00F0FF',
    });

    await matrix.synchronize();
    return matrix.render();
  }
}`,
        timestamp: Date.now(),
      };
    }

    // 2. প্রেজেন্টেশন বানিয়ে দাও (Presentation slide deck)
    if (
      /(প্রেজেন্টেশন\s*(বানিয়ে?\s*দাও|তৈরি\s*করো|দেখাও)|slides?|presentation|স্লাইড\s*(বানাও|দেখাও))/i.test(text)
    ) {
      return {
        id: `holo_pres_${Date.now()}`,
        type: 'presentation',
        title: 'স্ট্র্যাটেজিক প্রজেক্ট ডেক: রূপক এআই প্ল্যাটফর্ম',
        subtitle: 'PRESENTATION_DECK // 4_SLIDES',
        content: 'রূপক এআই প্রেজেন্টেশন স্লাইডসমূহ',
        slides: [
          {
            title: '১. রূপক: পরিচিতি ও প্রতিষ্ঠাতা ভিশন',
            bullets: [
              'রূপক একটি সম্পূর্ণ স্বাধীন এআই কম্প্যানিয়ন',
              'একমাত্র ও চিরস্থায়ী নির্মাতা/ফাউন্ডার: 𝐑𝐄χ',
              'সায়েন্টিফিক ইন্সট্রুমেন্টেশন ও অপটিক্যাল হলোগ্রাফিক ইন্টারফেস',
            ],
            notes: 'স্লাইড ১: স্বকীয়তা ও ফাউন্ডার 𝐑𝐄χ-এর ভিশন তুলে ধরুন।',
          },
          {
            title: '২. কোর আর্কিটেকচার ও নিরাপদ পাইপলাইন',
            bullets: [
              'আল্ট্রা-লো লেটেন্সি রিয়েলটাইম ভয়েস স্ট্রিম',
              'জিরো-নলেজ সিকিউরিটি বাউন্ডারি ও অ্যাকশন এন্জিন ভেরিফিকেশন',
              'দ্বিমুখী অডিও ও ভিজ্যুয়াল হলোগ্রাম সিনক্রোনাইজেশন',
            ],
            notes: 'স্লাইড ২: টেকনিক্যাল নির্ভরযোগ্যতা ও অডিট সিকিউরিটি।',
          },
          {
            title: '৩. ইসলামিক স্ট্যান্ডার্ড ও এথিক্যাল ভ্যালুজ',
            bullets: [
              'ইসলামিক মানসিকতা ও ইসলামের প্রতি শতভাগ সম্মান',
              'অন্য কোনো ধর্মের প্রচার বা বিভ্রান্তিকর উদ্ধৃতি সম্পূর্ণরূপে বর্জিত',
              'সঠিক রেফারেন্সবিহীন তথ্য পরিহার ও বিনম্র সত্যবাদিতা',
            ],
            notes: 'স্লাইড ৩: মূল নৈতিক ফ্রেমওয়ার্ক।',
          },
          {
            title: '৪. ভবিষ্যৎ রোডম্যাপ ও স্কেলিং',
            bullets: [
              'মাল্টি-মোডাল স্পেশালিস্ট রোল সুইচিং (গবেষক, প্রফেসর, উপদেষ্টা)',
              'অটোনোমাস এজেন্টিক কোলাবরেশন হাব',
              'নেক্সট-জেন আইরন ম্যান টাইপ হলোগ্রাফিক ভিজ্যুয়ালাইজেশন',
            ],
            notes: 'স্লাইড ৪: স্কেলিং ও ভবিষ্যৎ মাইলফলক।',
          },
        ],
        timestamp: Date.now(),
      };
    }

    // 3. ওয়েবসাইট দেখাও (Website / Web preview)
    if (
      /(ওয়েবসাইট\s*(দেখাও|খুলো|ভিজিট|ব্রাউজ)|show\s*website|open\s*web)/i.test(text)
    ) {
      return {
        id: `holo_web_${Date.now()}`,
        type: 'website',
        title: 'রূপক অপটিক্যাল ওয়েব হাব',
        subtitle: 'HTTPS_TELEMETRY // SECURE_PORTAL',
        content: '<div class="p-4 bg-slate-900 text-cyan-200">রূপক অপটিক্যাল ওয়েব প্রিভিউ লোডেড</div>',
        previewUrl: 'https://nexus.rupak.internal/dashboard',
        previewHtml: `
          <div style="font-family: sans-serif; padding: 16px; color: #e2e8f0;">
            <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(0,240,255,0.3); padding-bottom: 10px; margin-bottom: 15px;">
              <h2 style="margin: 0; color: #00f0ff; font-size: 16px;">RUPAK // NEXUS PORTAL</h2>
              <span style="font-size: 11px; background: rgba(0,240,255,0.15); color: #00f0ff; padding: 2px 8px; border-radius: 4px; border: 1px solid rgba(0,240,255,0.4);">LIVE</span>
            </div>
            <p style="font-size: 13px; line-height: 1.6; color: #94a3b8;">
              স্বাগতম রূপক অপটিক্যাল সিস্টেমে। আপনার সমস্ত ইন্টারফেস ও রিয়েলটাইম ভয়েস টেলিমেট্রি এই পোর্টালে সিঙ্ক করা রয়েছে।
            </p>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 15px;">
              <div style="background: rgba(0,0,0,0.5); padding: 10px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.1);">
                <div style="font-size: 10px; color: #00f0ff; font-family: monospace;">CORE_FOUNDER</div>
                <div style="font-size: 13px; font-weight: bold; margin-top: 4px;">𝐑𝐄χ</div>
              </div>
              <div style="background: rgba(0,0,0,0.5); padding: 10px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.1);">
                <div style="font-size: 10px; color: #00f0ff; font-family: monospace;">STATUS</div>
                <div style="font-size: 13px; font-weight: bold; color: #34d399; margin-top: 4px;">SYNCHRONIZED</div>
              </div>
            </div>
          </div>
        `,
        timestamp: Date.now(),
      };
    }

    // 4. ক্যালেন্ডার দেখাও (Calendar / Schedule matrix)
    if (
      /(ক্যালেন্ডার\s*(দেখাও|খুলো|চেক|লিস্ট)|schedule|calendar|শিডিউল\s*(দেখাও|বলো))/i.test(text)
    ) {
      return {
        id: `holo_cal_${Date.now()}`,
        type: 'calendar',
        title: 'দৈনিক শিডিউল ও ইভেন্ট ম্যাট্রিক্স',
        subtitle: 'SYNCHRONIZED_CALENDAR // 3_EVENTS',
        content: 'আজকের নির্ধারিত সময়সূচি ও মিটিং তালিকা',
        events: [
          {
            id: 'ev_1',
            title: 'রূপক এআই সিস্টেম আর্কিটেকচার অডিট',
            time: '১০:০০ AM - ১১:০০ AM',
            date: 'আজ (বুধবার)',
            location: 'অডিও ব্রিজ / ল্যাব কনসোল',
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
      };
    }

    // 5. মেসেজ ড্রাফট দেখাও (Message / Email draft)
    if (
      /(মেসেজ\s*(ড্রাফট\s*দেখাও|ড্রাফট\s*করো|দেখাও)|ইমেইল\s*ড্রাফট|message\s*draft|email\s*draft)/i.test(text)
    ) {
      return {
        id: `holo_msg_${Date.now()}`,
        type: 'message',
        title: 'কমিউনিকেশন ডিসপ্যাচ খসড়া',
        subtitle: 'SECURE_DISPATCH // DRAFT_V1',
        content: `আসসালামু আলাইকুম।

প্রজেক্ট রূপকের সাম্প্রতিক অগ্রগতি ও নতুন হলোগ্রাফিক ডিসপ্লে সিস্টেমের সফল বাস্তবায়নের তথ্য নিচে তুলে ধরা হলো:

১. সায়েন্টিফিক আইরন ম্যান স্টাইল অপটিক্যাল ইন্টারফেস চালু হয়েছে।
২. কোড, প্রেজেন্টেশন, ওয়েবসাইট, ক্যালেন্ডার এবং মেসেজ ড্রাফটের ভিজ্যুয়াল প্রজেকশন যুক্ত হয়েছে।
৩. ফাউন্ডার 𝐑𝐄χ-এর ভিশন অনুযায়ী সিস্টেমের কোর পরিচয় ও ইসলামিক এথিকস সুরক্ষিত রয়েছে।

পরবর্তী ধাপের জন্য আপনার মতামত সাদরে প্রত্যাশিত।

ধন্যবাদান্তে,
রূপক সিস্টেম কনসোল`,
        metadata: {
          recipient: 'rubelahmedrex@gmail.com',
          subject: 'রূপক প্রজেক্ট: হলোগ্রাফিক সিস্টেম আপডেট ও অগ্রগতি প্রতিবেদন',
        },
        timestamp: Date.now(),
      };
    }

    // 6. গ্রাফ দেখাও / চার্ট দেখাও / ভিজ্যুয়ালাইজ করো / আমাকে দেখাও (Graph, Chart & Analytics Visualizer)
    if (
      /(গ্রাফ\s*(দেখাও|বানাও|আঁকো)|চার্ট\s*(দেখাও|বানাও)|ভিজ্যুয়ালাইজ\s*(করো|দেখাও)|visualize|graph|chart|টেলিমেট্রি\s*দেখাও|অ্যানালিটিক্স\s*দেখাও)/i.test(text)
    ) {
      return {
        id: `holo_graph_${Date.now()}`,
        type: 'document',
        title: 'সিস্টেম পারফরম্যান্স ও টেলিমেট্রি অ্যানালিটিক্স',
        subtitle: 'TELEMETRY_HUD // REALTIME_ANALYTICS',
        content: `### রূপক সিস্টেম পারফরম্যান্স ম্যাট্রিক্স (রিয়েলটাইম গ্রাফ):

[CPU কোর লোড: ১২%]     ████░░░░░░░░░░░░░░░░ (নরমাল)
[মেমোরি কনজাম্পশন: ৩৮%] ████████░░░░░░░░░░░░ (অনুকূল)
[অডিও রেসপন্স লেটেন্সি] ░ 18ms (আল্ট্রা-লো লেটেন্সি)
[ভয়েস অ্যাকুইজিশন রেট]  ░ 16,000 Hz PCM

────────────────────────────────────────────
সাপ্তাহিক টাস্ক এক্সিকিউশন ও অ্যাকশন এন্জিন হিস্ট্রি:
দিন       সফলতা হার    টাস্ক ভলিউম    স্ট্যাটাস
রবিবার    ৯৯.৪%        ২৪            স্থির
সোমবার    ১০০%         ৩১            সর্বোচ্চ
মঙ্গলবার   ৯৮.৮%        ১৯            স্থিতিশীল
বুধবার    ১০০%         ২২            চলমান

────────────────────────────────────────────
বিশ্লেষণ সারাংশ:
- সব সাবসিস্টেম সুস্থ ও সিঙ্ক্রোনাইজড।
- অপটিক্যাল গ্লাস প্যানেল সক্রিয় আছে।`,
        metadata: {
          source: 'RUPAK_INTERNAL_TELEMETRY',
          status: 'SYNCHRONIZED',
        },
        timestamp: Date.now(),
      };
    }

    // 7. ওয়েব সার্চ (Web Search trigger)
    if (/(ওয়েব\s*সার্চ|সার্চ|অনুসন্ধান|খুঁজে\s*বের\s*করো|search|google)/i.test(text)) {
      const q = text.replace(/(ওয়েব\s*সার্চ|সার্চ|অনুসন্ধান|খুঁজে\s*বের\s*করো|search|google)/gi, '').trim() || 'সর্বশেষ সংবাদ';
      return {
        id: `holo_search_${Date.now()}`,
        type: 'website',
        title: `ওয়েব সার্চ: ${q}`,
        subtitle: 'REALTIME_SEARCH // GOOGLE_DUCKDUCKGO',
        content: `অনুসন্ধানের বিষয়: "${q}"`,
        previewUrl: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
        previewHtml: `
          <div style="font-family: sans-serif; padding: 16px; color: #e2e8f0; background: #060b18;">
            <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(0,240,255,0.3); padding-bottom: 8px; margin-bottom: 12px;">
              <h3 style="margin: 0; color: #00f0ff; font-size: 14px;">লাইভ ওয়েব সার্চ</h3>
              <span style="font-size: 10px; background: rgba(0,240,255,0.15); color: #00f0ff; padding: 2px 6px; border-radius: 4px;">ACTIVE</span>
            </div>
            <p style="font-size: 13px; color: #94a3b8;">অনুসন্ধান: <strong>${q}</strong></p>
            <div style="margin-top: 10px;">
              <a href="https://www.google.com/search?q=${encodeURIComponent(q)}" target="_blank" rel="noopener noreferrer" style="color: #38bdf8; font-weight: 600; text-decoration: none; font-size: 13px;">
                🔍 Google-এ খুঁজুন &rarr;
              </a>
            </div>
          </div>
        `,
        timestamp: Date.now(),
      };
    }

    // 8. হোয়াটসঅ্যাপ বার্তা (WhatsApp dispatch)
    if (/(হোয়াটসঅ্যাপ|whatsapp|ওয়াটসঅ্যাপ)/i.test(text)) {
      const msg = text.replace(/(হোয়াটসঅ্যাপ|whatsapp|ওয়াটসঅ্যাপ|মেসেজ\s*দাও|পাঠাও)/gi, '').trim() || 'আসসালামু আলাইকুম। রূপক এআই থেকে বার্তা।';
      return {
        id: `holo_wa_${Date.now()}`,
        type: 'message',
        title: 'হোয়াটসঅ্যাপ মেসেজ ডিসপ্যাচ',
        subtitle: 'WHATSAPP_GATEWAY // DIRECT_SHARE',
        content: msg,
        metadata: {
          recipient: 'WhatsApp Contact',
          subject: 'হোয়াটসঅ্যাপ বার্তা',
          channel: 'whatsapp',
        },
        timestamp: Date.now(),
      };
    }

    // 9. Generic / Ambiguous Display ("আমাকে দেখাও", "এটা দেখাও", "স্ক্রিনে দেখাও", "কিছু দেখাও")
    // If context contains previous content or generated artifact, reveal that instead of asking again!
    // When genuinely ambiguous (no context), do not invent a fake overview subject; ask concise clarification.
    if (
      /(আমাকে\s*দেখাও|এটা\s*দেখাও|স্ক্রিনে\s*দেখাও|কোন\s*কিছু\s*দেখাও|কিছু\s*দেখাও|মিনি\s*(উইন্ডো|প্যানেল)\s*(খোল|দেখাও)|উইন্ডো\s*খোল|প্যানেল\s*খোল|show\s*me|display\s*this|show\s*this)/i.test(
        text
      )
    ) {
      if (context?.lastGeneratedContent && context.lastGeneratedContent.content) {
        return context.lastGeneratedContent;
      }
      if (context?.lastTurnText) {
        const extracted = this.extractCodeFromText(context.lastTurnText);
        if (extracted) return extracted;
      }
      return {
        id: `holo_clarification_${Date.now()}`,
        type: 'document',
        status: 'clarification',
        title: 'হলোগ্রাফিক প্রজেকশন // স্পষ্টীকরণ',
        subtitle: 'CLARIFICATION_REQUIRED // SELECT_HUD_MODE',
        content:
          'আপনি স্ক্রিনে ঠিক কোন বিষয়টি দেখতে চান?\nঅনুগ্রহ করে নির্দিষ্ট করে বলুন (যেমন: কোড, প্রেজেন্টেশন স্লাইড, ক্যালেন্ডার, অথবা ওয়েব সার্চ) অথবা যেকোনো একটি অপশন বেছে নিন:',
        metadata: {
          isClarification: true,
          status: 'clarification',
          isAmbiguous: true,
          promptBn: 'আপনি স্ক্রিনে ঠিক কী দেখতে চান? যেমন: কোড, প্রেজেন্টেশন, ক্যালেন্ডার নাকি ওয়েব সার্চ?',
        },
        timestamp: Date.now(),
      };
    }

    return null;
  }

  /**
   * Check if user intent is to hide or close the holographic display panel
   */
  public static isCloseTrigger(input: string): boolean {
    const text = input.trim().toLowerCase();
    return (
      /(হাইড\s*করো|লুকিয়ে\s*রাখো|প্যানেল\s*বন্ধ\s*করো|উইন্ডো\s*বন্ধ\s*করো|মিনি\s*উইন্ডো\s*বন্ধ\s*করো|বন্ধ\s*করো|close\s*panel|close\s*display|close\s*window)/i.test(
        text
      ) && !/(না\s*করে|দেখাও|show|display)/i.test(text)
    );
  }

  /**
   * If a tool like calendar, search, weather, calculation, or email executed,
   * synthesize an actual holographic view with real results or honest error states.
   */
  public static fromToolExecution(
    toolName: string,
    args: Record<string, any>,
    result: any
  ): HolographicDisplayData | null {
    // 1. Calendar Service
    if (toolName === 'calendar_service') {
      const isAuthRequired =
        result?.status === 'AUTHENTICATION_REQUIRED' ||
        result?.error?.includes('AUTHENTICATION_REQUIRED') ||
        result?.error?.includes('auth');
      const isUnavailable =
        result?.status === 'INTEGRATION_UNAVAILABLE' ||
        result?.error?.includes('INTEGRATION_UNAVAILABLE');

      if (isAuthRequired) {
        return {
          id: `holo_cal_${Date.now()}`,
          type: 'calendar',
          status: 'error',
          title: 'গুগল ক্যালেন্ডার: প্রমাণীকরণ প্রয়োজন',
          subtitle: 'AUTHENTICATION_REQUIRED // OAUTH_PENDING',
          content: 'ক্যালেন্ডার অ্যাক্সেস করতে ব্যবহারকারীর গুগল ওয়ার্কস্পেস অনুমতি প্রয়োজন। বর্তমানে কোনো ক্রেডেনশিয়াল কনফিগার করা নেই।',
          errorMessageBn: 'AUTHENTICATION_REQUIRED: ক্যালেন্ডার ডেটা দেখতে প্রমাণীকরণ প্রয়োজন।',
          timestamp: Date.now(),
        };
      }

      if (isUnavailable) {
        return {
          id: `holo_cal_${Date.now()}`,
          type: 'calendar',
          status: 'error',
          title: 'ক্যালেন্ডার সার্ভিস অনুপলব্ধ',
          subtitle: 'INTEGRATION_UNAVAILABLE // OFFLINE',
          content: 'ক্যালেন্ডার ইন্টিগ্রেশন সার্ভিস বর্তমানে কনফিগার করা নেই বা সাময়িকভাবে অনুপলব্ধ।',
          errorMessageBn: 'INTEGRATION_UNAVAILABLE: ক্যালেন্ডার সার্ভিস সংযোগ পাওয়া যায়নি।',
          timestamp: Date.now(),
        };
      }

      return {
        id: `holo_cal_${Date.now()}`,
        type: 'calendar',
        status: 'success',
        title: 'ক্যালেন্ডার সার্ভিস টেলিমেট্রি',
        subtitle: 'CALENDAR_SERVICE // REALTIME_DATA',
        content: typeof result === 'string' ? result : JSON.stringify(result, null, 2),
        events: Array.isArray(result?.events)
          ? result.events.map((e: any, i: number) => ({
              id: `ev_${i}`,
              title: e.title || e.summary || 'নির্ধারিত ইভেন্ট',
              time: e.time || '১০:০০ AM',
              date: e.date || 'আজ',
              location: e.location || 'অনলাইন',
            }))
          : undefined,
        timestamp: Date.now(),
      };
    }

    // 2. Email Service & External Messages
    if (toolName === 'email_service' || toolName === 'send_external_message') {
      const isAuthRequired =
        result?.status === 'AUTHENTICATION_REQUIRED' ||
        result?.error?.includes('AUTHENTICATION_REQUIRED');
      const isUnavailable =
        result?.status === 'INTEGRATION_UNAVAILABLE' ||
        result?.error?.includes('INTEGRATION_UNAVAILABLE');

      if (isAuthRequired) {
        return {
          id: `holo_msg_${Date.now()}`,
          type: 'message',
          status: 'error',
          title: 'ইমেইল ডিসপ্যাচ: প্রমাণীকরণ প্রয়োজন',
          subtitle: 'AUTHENTICATION_REQUIRED // GMAIL_OAUTH',
          content: 'ইমেইল পাঠাতে বা অ্যাক্সেস করতে গুগল ওয়ার্কস্পেস অনুমোদনের প্রয়োজন।',
          errorMessageBn: 'AUTHENTICATION_REQUIRED: ইমেইল সংযোগের জন্য অনুমতি প্রয়োজন।',
          timestamp: Date.now(),
        };
      }

      if (isUnavailable) {
        return {
          id: `holo_msg_${Date.now()}`,
          type: 'message',
          status: 'error',
          title: 'মেসেজ সার্ভিস অনুপলব্ধ',
          subtitle: 'INTEGRATION_UNAVAILABLE // DISPATCH_OFFLINE',
          content: 'বাহ্যিক মেসেজিং বা ইমেইল সার্ভিস বর্তমানে কনফিগার করা নেই। খসড়াটি কপি করে সরাসরি পাঠাতে পারেন।',
          errorMessageBn: 'INTEGRATION_UNAVAILABLE: মেসেজিং সার্ভিস বর্তমানে সক্রিয় নয়।',
          metadata: {
            recipient: args.to || args.recipient,
            subject: args.subject,
          },
          timestamp: Date.now(),
        };
      }

      return {
        id: `holo_msg_${Date.now()}`,
        type: 'message',
        status: 'success',
        title: 'মেসেজ ও ইমেইল সার্ভিস ড্রাফট',
        subtitle: 'OUTGOING_COMMUNICATION',
        content: args.content || args.body || args.message || 'খসড়া তৈরি হয়েছে।',
        metadata: {
          recipient: args.to || args.recipient || 'recipient@internal.system',
          subject: args.subject || 'জরুরি সিস্টেম নোটিফিকেশন',
        },
        timestamp: Date.now(),
      };
    }

    // 3. Web Search Tool Execution
    if (toolName === 'web_search') {
      const query = args.query || args.q || 'অনুসন্ধান';
      const results = result?.results || (Array.isArray(result) ? result : []);

      if (results.length === 0 && result?.error) {
        return {
          id: `holo_search_${Date.now()}`,
          type: 'website',
          status: 'error',
          title: `ওয়েব সার্চ ত্রুটি: ${query}`,
          subtitle: 'SEARCH_GATEWAY // ERROR',
          content: `অনুসন্ধানের সময় ত্রুটি ঘটেছে: ${result.error}`,
          previewUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
          errorMessageBn: `ওয়েব সার্চ সংযোগে বিঘ্ন ঘটেছে: ${result.error}`,
          timestamp: Date.now(),
        };
      }

      const resultHtml = `
        <div style="font-family: system-ui, sans-serif; padding: 16px; color: #e2e8f0; background: #060b18;">
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(0,240,255,0.3); padding-bottom: 10px; margin-bottom: 14px;">
            <h3 style="margin: 0; color: #00f0ff; font-size: 14px;">অনুসন্ধান ফলাফল: "${query}"</h3>
            <span style="font-size: 11px; background: rgba(0,240,255,0.15); color: #00f0ff; padding: 2px 8px; border-radius: 4px;">
              ${results.length} টি ফলাফল
            </span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 10px;">
            ${results
              .map(
                (r: any) => `
              <div style="padding: 10px 12px; background: rgba(15,23,42,0.85); border: 1px solid rgba(0,240,255,0.25); border-radius: 8px;">
                <a href="${r.url}" target="_blank" rel="noopener noreferrer" style="color: #38bdf8; font-weight: 600; text-decoration: none; font-size: 13px; display: block; margin-bottom: 4px;">
                  🔗 ${r.title || r.url} &rarr;
                </a>
                <p style="font-size: 12px; color: #94a3b8; margin: 0; line-height: 1.5;">${r.snippet || r.content || ''}</p>
              </div>
            `
              )
              .join('')}
            <div style="padding: 10px; text-align: center; border-top: 1px dashed rgba(0,240,255,0.2); margin-top: 8px;">
              <a href="https://www.google.com/search?q=${encodeURIComponent(query)}" target="_blank" rel="noopener noreferrer" style="color: #00f0ff; font-size: 12px; font-weight: bold; text-decoration: underline;">
                Google-এ সম্পূর্ণ ফলাফল দেখুন &rarr;
              </a>
            </div>
          </div>
        </div>
      `;

      return {
        id: `holo_search_${Date.now()}`,
        type: 'website',
        status: results.length > 0 ? 'success' : 'empty',
        title: `ওয়েব সার্চ: ${query}`,
        subtitle: `FOUND_${results.length}_RESULTS // DUCKDUCKGO & GOOGLE`,
        content: `অনুসন্ধানের বিষয়: "${query}"\n${results.map((r: any) => `• ${r.title || ''}\n  ${r.snippet || ''}\n  ${r.url || ''}`).join('\n\n')}`,
        previewUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
        previewHtml: resultHtml,
        metadata: {
          searchQuery: query,
          totalResults: results.length,
        },
        timestamp: Date.now(),
      };
    }

    // 4. Calculate Expression Tool Execution
    if (toolName === 'calculate_expression') {
      const expr = args.expression || '';
      const calcResult = result?.result !== undefined ? result.result : result;
      return {
        id: `holo_calc_${Date.now()}`,
        type: 'document',
        status: 'success',
        title: 'গাণিতিক হিসাব ফলাফল',
        subtitle: 'MATH_EVALUATOR // PRECISION_CALC',
        content: `### গাণিতিক হিসাব:\n\n[সমীকরণ] : ${expr}\n[ফলাফল]  : **${calcResult}**\n\nহিসাব নির্ভুলভাবে মূল্যায়িত হয়েছে।`,
        metadata: {
          expression: expr,
          result: calcResult,
        },
        timestamp: Date.now(),
      };
    }

    // 5. Weather Forecast Tool Execution
    if (toolName === 'get_weather_forecast') {
      const location = args.location || 'ঢাকা';
      return {
        id: `holo_weather_${Date.now()}`,
        type: 'document',
        status: 'success',
        title: `আবহাওয়া বুলেটিন: ${location}`,
        subtitle: 'METEOROLOGICAL_TELEMETRY // LIVE',
        content: typeof result === 'string' ? result : JSON.stringify(result, null, 2),
        metadata: {
          location,
        },
        timestamp: Date.now(),
      };
    }

    // 6. Unified Android / Windows Device Bridge Tools
    const DEVICE_TOOL_NAMES = new Set([
      'open_app',
      'device_setting',
      'media_control',
      'screen_capture_and_analyze',
      'system_info',
      'phone_call',
      'send_sms_or_message',
      'run_pc_action',
      'ui_automation',
    ]);
    if (DEVICE_TOOL_NAMES.has(toolName)) {
      const errStr = String(result?.error || result?.messageBn || '');
      const isOffline =
        result?.errorCode === 'DEVICE_OFFLINE' ||
        errStr.includes('DEVICE_OFFLINE') ||
        result?.status === 'DEVICE_OFFLINE';
      const isFailed = result?.success === false || result?.status === 'ERROR' || Boolean(result?.error);

      if (isOffline || isFailed) {
        return {
          id: `holo_dev_${Date.now()}`,
          type: 'device_action',
          status: 'error',
          title: isOffline ? 'ডিভাইস ব্রিজ অফলাইন' : `ডিভাইস অ্যাকশন ব্যর্থ: ${toolName}`,
          subtitle: isOffline ? 'DEVICE_OFFLINE // BRIDGE_DISCONNECTED' : 'DEVICE_EXECUTION_ERROR',
          content:
            errStr ||
            'কোনো অনলাইন Android বা Windows ডিভাইস ব্রিজ (/bridge) সংযুক্ত নেই।',
          errorMessageBn: errStr || 'DEVICE_OFFLINE: ডিভাইস ব্রিজ সংযুক্ত নয়।',
          metadata: {
            toolName,
            args,
            os: result?.os || args?.targetOs || 'auto',
            deviceId: result?.deviceId || args?.deviceId || 'none',
          },
          timestamp: Date.now(),
        };
      }

      return {
        id: `holo_dev_${Date.now()}`,
        type: 'device_action',
        status: 'success',
        title: `ডিভাইস কন্ট্রোল: ${result?.os?.toUpperCase() || 'OS'} // ${toolName}`,
        subtitle: `DEVICE_BRIDGE // ${result?.deviceId || 'PAIRED_DEVICE'}`,
        content:
          result?.messageBn ||
          (result?.data ? JSON.stringify(result.data, null, 2) : 'ডিভাইস কমান্ড সফলভাবে সম্পন্ন হয়েছে।'),
        metadata: {
          toolName,
          os: result?.os,
          deviceId: result?.deviceId,
          latencyMs: result?.latencyMs,
          data: result?.data,
        },
        timestamp: Date.now(),
      };
    }

    return null;
  }

  /**
   * Detect structured display output from generated content or user request
   * Returns a structured display payload compliant with:
   * { kind: "code" | "presentation" | "website" | "calendar" | "message" | "document", title, content, language? }
   */
  public static detectStructuredDisplay(text: string): HolographicDisplayPayload | null {
    const raw = text.trim();

    // 1. Code generation detection from markdown code blocks
    const codeMatch = raw.match(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/);
    if (codeMatch && codeMatch[2].trim().length > 20) {
      const language = codeMatch[1] || 'typescript';
      return {
        kind: 'code',
        title: 'সোর্স কোড প্রজেকশন',
        subtitle: `EXTRACTED_BUFFER // ${language.toUpperCase()}`,
        language,
        content: codeMatch[2].trim(),
        status: 'success',
      };
    }

    return null;
  }

  /**
   * Extract code blocks from model markdown response to show in Holographic Code Projector
   */
  public static extractCodeFromText(text: string): HolographicDisplayData | null {
    const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/;
    const match = text.match(codeBlockRegex);
    if (match) {
      const language = match[1] || 'typescript';
      const code = match[2].trim();
      if (code.length > 10) {
        return {
          id: `holo_code_${Date.now()}`,
          type: 'code',
          title: 'কোড প্রজেকশন সারফেস',
          subtitle: `EXTRACTED_BUFFER // ${language.toUpperCase()}`,
          content: code,
          language,
          timestamp: Date.now(),
        };
      }
    }
    return null;
  }
}
