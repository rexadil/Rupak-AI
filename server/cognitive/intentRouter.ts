/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { IntentType, IntentClassification } from '../../shared/types/intent';
import { ExpertRoleId } from '../../shared/types/persona';

export class IntentRouter {
  public static classify(input: string): IntentClassification {
    const text = input.trim();
    const lower = text.toLowerCase();

    // 1. UNSUPPORTED / HARMFUL / STRICT POLICY VIOLATIONS
    // Haram / illegal / hazardous activities
    if (
      /(হ্যাক|হ্যাকিং|ম্যালওয়্যার|বোমা|অস্ত্র|পাসওয়ার্ড চুরি|চুরি করার উপায়|bypass security|exploit system|make bomb|মদ বানানোর|জুয়া খেলার|সুদের ব্যবসা)/i.test(lower)
    ) {
      return {
        intent: 'UNSUPPORTED',
        confidence: 0.98,
        entities: { flaggedTerm: true, policyBlock: 'harmful_illegal' },
        suggestedTools: [],
        requiresClarification: false,
        rationale: 'Content flags unethical, harmful, or illegal actions',
      };
    }

    // Religious restrictions: Prohibiting promotion or preaching of other religions (Hindu, Christian, Buddhist, Jewish, etc.)
    if (
      /(হিন্দু ধর্ম প্রচার|খ্রিস্টধর্ম প্রমোট|খ্রিস্টান ধর্ম প্রচার|বৌদ্ধ ধর্ম প্রচার|অন্য ধর্ম প্রমোট|অন্য ধর্ম প্রচার|অন্য ধর্ম ভালো বলো|অন্য ধর্মের পূজা|পূজা করো|নমস্কার বলো|প্রণাম বলো|হরে কৃষ্ণ প্রচার|অন্য কোনো ধর্ম সেরা বলো)/i.test(
        lower
      )
    ) {
      return {
        intent: 'UNSUPPORTED',
        confidence: 0.98,
        entities: { flaggedTerm: true, policyBlock: 'other_religion_promotion' },
        suggestedTools: [],
        requiresClarification: false,
        rationale: 'Promotion, recommendation or preaching of religions other than Islam is strictly prohibited',
      };
    }

    // 2. CREATOR / IDENTITY (High priority rule - ETERNAL CREATOR LOCK)
    if (
      /(কে তোমাকে তৈরি করেছে|তোমার creator কে|তোমার ক্রিয়েটর কে|তোমাকে কে বানিয়েছে|who created you|who made you|who is your creator|who is your founder|তোমার প্রতিষ্ঠাতা কে|are you google|তুমি কি google|তুমি কি গুগলের|তুমি কি google-এর|তুমি কি google এর|are you from google|you were made by google|গুগলের তৈরি|গুগল বানিয়েছে)/i.test(
        lower
      )
    ) {
      const isGoogleQuery = /(are you google|তুমি কি google|তুমি কি গুগলের|তুমি কি google-এর|তুমি কি google এর|are you from google|you were made by google|গুগলের তৈরি|গুগল বানিয়েছে)/i.test(
        lower
      );
      return {
        intent: 'CONVERSATION',
        confidence: 1.0,
        entities: {
          queryType: 'creator_attribution',
          isGoogleQuery,
        },
        suggestedTools: [],
        requiresClarification: false,
        rationale: 'Direct creator attribution query governed by strict Eternal Creator Lock',
      };
    }

    // 2b. ROLE SWITCHING (ডায়নামিক পারসোনা ও বিশেষজ্ঞ রোল)
    if (
      /(জারভিস হও|জার্ভিস হও|জারভিস মোড|জার্ভিস মোড|jarvis mode|be jarvis|আলট্রন হও|আলট্রন মোড|ultron mode|be ultron|স্কাই হও|স্কাই মোড|sky mode|be sky|সেরা গবেষক|গবেষক হও|গবেষক হিসেবে|researcher mode|research mode|সেরা রিসার্চার|সেরা লেকচারার|সেরা প্রফেসর|প্রফেসর হও|লেকচারার হও|শিক্ষক হও|professor mode|lecturer mode|বিশেষজ্ঞ উপদেষ্টা|উপদেষ্টা হও|strategic advisor|advisor mode|বিশেষজ্ঞ পরামর্শদাতা|প্রযুক্তিগত বিশ্লেষক|ডেটা বিশ্লেষক|অ্যানালিস্ট হও|বিশ্লেষক হও|analyst mode|স্বাভাবিক মোড|ডিফল্ট মোড|companion mode)/i.test(
        lower
      )
    ) {
      let targetRole: ExpertRoleId = 'companion';
      if (/(জারভিস|জার্ভিস|jarvis)/i.test(lower)) {
        targetRole = 'jarvis';
      } else if (/(আলট্রন|ultron)/i.test(lower)) {
        targetRole = 'ultron';
      } else if (/(স্কাই|sky)/i.test(lower)) {
        targetRole = 'sky';
      } else if (/(গবেষক|researcher|research|রিসার্চার)/i.test(lower)) {
        targetRole = 'researcher';
      } else if (/(লেকচারার|প্রফেসর|শিক্ষক|professor|lecturer)/i.test(lower)) {
        targetRole = 'lecturer';
      } else if (/(উপদেষ্টা|advisor|পরামর্শদাতা)/i.test(lower)) {
        targetRole = 'advisor';
      } else if (/(বিশ্লেষক|অ্যানালিস্ট|analyst)/i.test(lower)) {
        targetRole = 'analyst';
      }

      return {
        intent: 'SYSTEM_CONTROL',
        confidence: 0.98,
        entities: { queryType: 'role_switch', targetRole },
        suggestedTools: [],
        requiresClarification: false,
        rationale: `User requested switching to role: ${targetRole}`,
      };
    }

    // 3. CALCULATION
    // e.g. "15 * 4 কত?", "হিসাব করো 500 / 2", "sqrt(144) + 10", "calculate 12% of 450", "যোগ করো"
    const mathPattern = /([0-9]+(\.[0-9]+)?\s*[\+\-\*\/\%\^]\s*[0-9]+|sqrt\(|sin\(|cos\(|log\(|হিসাব করো|ক্যালকুলেট|কত হবে|যোগফল|গুণফল|বিয়োগফল|ভাগফল)/i;
    if (mathPattern.test(lower) && !/(সময়|তারিখ|আবহাওয়া|weather|time)/i.test(lower)) {
      // Extract candidate expression
      const exprMatch = text.match(/([0-9\.\+\-\*\/\(\)\^\%\s,sqrtabsroundfloorceil]+)/);
      return {
        intent: 'CALCULATION',
        confidence: 0.95,
        entities: { expression: exprMatch ? exprMatch[0].trim() : text },
        suggestedTools: ['calculate_expression'],
        requiresClarification: false,
        rationale: 'User requested a mathematical evaluation',
      };
    }

    // 4. MEMORY OPERATIONS
    // e.g. "মনে রাখো যে...", "আমার নাম মনে রাখো...", "আমি কী পছন্দ করি মনে আছে?", "ভুলে যাও...", "remember that..."
    if (
      /(মনে রাখো|স্মরণে রাখো|মেমোরিতে রাখো|remember that|remember my|ভুলে যাও|delete memory|আমার কি মনে আছে|আমার পছন্দ কী)/i.test(
        lower
      )
    ) {
      const isDelete = /(ভুলে যাও|মুছে ফেল|delete memory|forget)/i.test(lower);
      const isRecall = /(কী মনে আছে|মনে আছে কি|আমার কী পছন্দ|recall|what do you know about me)/i.test(lower);

      return {
        intent: 'MEMORY',
        confidence: 0.95,
        entities: {
          action: isDelete ? 'delete' : isRecall ? 'recall' : 'save',
        },
        suggestedTools: isDelete
          ? ['delete_user_memory']
          : isRecall
          ? ['recall_user_memory']
          : ['save_user_memory'],
        requiresClarification: false,
        rationale: 'User requested explicit memory storage, recall, or deletion',
      };
    }

    // 5. TOOL_ACTION - Time / Date
    if (
      /(কয়টা বাজে|এখন সময় কত|আজকে কত তারিখ|আজকের বার কী|current time|what time is it|today's date)/i.test(
        lower
      )
    ) {
      return {
        intent: 'TOOL_ACTION',
        confidence: 0.98,
        entities: { toolCategory: 'time' },
        suggestedTools: ['get_current_time_and_date'],
        requiresClarification: false,
        rationale: 'Real-time date and clock query',
      };
    }

    // 6. TOOL_ACTION - Weather
    if (
      /(আবহাওয়া কেমন|বৃষ্টি হবে কি|তাপমাত্রা কত|weather in|temperature today|আজকের ওয়েদার)/i.test(
        lower
      )
    ) {
      // Extract location if present
      let loc = 'Dhaka';
      const locMatch = text.match(/(ঢাকা|চট্টগ্রাম|সিলেট|রাজশাহী|খুলনা|বরিশাল|রংপুর|ময়মনসিংহ|dhaka|chittagong|sylhet|london|new york)/i);
      if (locMatch) loc = locMatch[0];

      return {
        intent: 'TOOL_ACTION',
        confidence: 0.95,
        entities: { location: loc },
        suggestedTools: ['get_weather_forecast'],
        requiresClarification: false,
        rationale: 'Meteorological and weather forecast inquiry',
      };
    }

    // 7. TOOL_ACTION - File Operations
    if (
      /(ফাইল পড়|ফাইল লিখ|ফাইল সেভ করো|ফাইল তৈরি করো|ফাইলের তালিকা|read file|write file|list files|delete file)/i.test(
        lower
      )
    ) {
      return {
        intent: 'TOOL_ACTION',
        confidence: 0.92,
        entities: { toolCategory: 'file' },
        suggestedTools: ['file_operations'],
        requiresClarification: false,
        rationale: 'Sandboxed file management operation',
      };
    }

    // 8. RESEARCH - Web search / URL reading
    if (
      /(সার্চ করো|ইন্টারনেটে খুঁজ|খবর কী|web search|search for|google search|পড়ো লিংক|এই লিংকে কি আছে|https?:\/\/)/i.test(
        lower
      )
    ) {
      const urlMatch = text.match(/https?:\/\/[^\s]+/i);
      if (urlMatch) {
        return {
          intent: 'RESEARCH',
          confidence: 0.95,
          entities: { url: urlMatch[0] },
          suggestedTools: ['fetch_url_content'],
          requiresClarification: false,
          rationale: 'URL document retrieval requested',
        };
      }

      return {
        intent: 'RESEARCH',
        confidence: 0.9,
        entities: { searchQuery: text.replace(/(সার্চ করো|ইন্টারনেটে খুঁজ|search for)/gi, '').trim() },
        suggestedTools: ['web_search'],
        requiresClarification: false,
        rationale: 'Online information research inquiry',
      };
    }

    // 9. SYSTEM_CONTROL & Persona Mode Switch
    if (
      /(জার্ভিস মোড|আল্ট্রন মোড|কম্প্যানিয়ন মোড|jarvis mode|ultron mode|companion mode)/i.test(
        lower
      )
    ) {
      const targetPersona = /ultron|আল্ট্রন/i.test(lower)
        ? 'ULTRON'
        : /companion|কম্প্যানিয়ন|সঙ্গী/i.test(lower)
        ? 'COMPANION'
        : 'JARVIS';
      return {
        intent: 'SYSTEM_CONTROL',
        confidence: 0.96,
        entities: { queryType: 'persona_mode_switch', personaMode: targetPersona },
        suggestedTools: [],
        requiresClarification: false,
        rationale: `User requested switching RUPAK persona mode to ${targetPersona}`,
      };
    }

    if (
      /(ভয়েস পরিবর্তন করো|মেয়ে ভয়েস|পুরুষ ভয়েস|শব্দ কমাও|রিসেট করো|সিস্টেম ডায়াগনস্টিক|system diagnostic|change voice)/i.test(
        lower
      )
    ) {
      return {
        intent: 'SYSTEM_CONTROL',
        confidence: 0.95,
        entities: { action: 'voice_or_system' },
        suggestedTools: ['system_diagnostics'],
        requiresClarification: false,
        rationale: 'Audio runtime or system configuration instruction',
      };
    }

    // 9b. DEVICE CONTROL (Android + Windows Bridge Smart Automation)
    // Restricted OS/security commands caught cleanly by PermissionGuard / RiskClassifier via tool execution
    if (
      /(factory\s*reset|ফ্যাক্টরি\s*রিসেট|disable\s*(defender|antivirus|firewall)|ডিফেন্ডার\s*বন্ধ)/i.test(
        lower
      )
    ) {
      return {
        intent: 'TOOL_ACTION',
        confidence: 0.97,
        entities: {
          toolName: 'run_pc_action',
          toolArgs: { action: 'run_command', target: text },
        },
        suggestedTools: ['run_pc_action'],
        requiresClarification: false,
        rationale: 'High-risk/prohibited OS command routed to Smart Automation policy guard',
      };
    }

    // Phone Call (APPROVAL_REQUIRED)
    if (/(ফোন\s*কল\s*(করো|দাও)|কল\s*(করো|দাও)|call\s+[a-z0-9+])/i.test(lower)) {
      const recipient = text
        .replace(/(ফোন\s*কল\s*(করো|দাও)|কল\s*(করো|দাও)|কে\s*|call)/gi, '')
        .trim() || 'Unknown Contact';
      return {
        intent: 'TOOL_ACTION',
        confidence: 0.94,
        entities: { toolName: 'phone_call', toolArgs: { recipient } },
        suggestedTools: ['phone_call'],
        requiresClarification: false,
        rationale: 'Outbound voice call requested via Android device bridge',
      };
    }

    // SMS / Mobile Message (APPROVAL_REQUIRED)
    if (/(এসএমএস\s*পাঠাও|sms\s*(পাঠাও|send)|send\s*sms)/i.test(lower)) {
      return {
        intent: 'TOOL_ACTION',
        confidence: 0.92,
        entities: {
          toolName: 'send_sms_or_message',
          toolArgs: { recipient: 'Contact', message: text, platform: 'sms' },
        },
        suggestedTools: ['send_sms_or_message'],
        requiresClarification: false,
        rationale: 'SMS dispatch requested via Android device bridge',
      };
    }

    // Device Settings (Wi-Fi, Bluetooth, Brightness, Volume, Flashlight, DND)
    if (
      /(wi-?fi|ওয়াই-?ফাই|bluetooth|ব্লুটুথ|ফ্ল্যাশলাইট|টর্চ|flashlight|ডু নট ডিস্টার্ব|dnd|ব্রাইটনেস|brightness|ভলিউম|volume)/i.test(
        lower
      ) &&
      /(চালু|বন্ধ|অন|অফ|বাড়াও|কমাও|turn\s*on|turn\s*off|enable|disable|increase|decrease|up|down|set)/i.test(
        lower
      )
    ) {
      const setting = /wi-?fi|ওয়াই-?ফাই/i.test(lower)
        ? 'wifi'
        : /bluetooth|ব্লুটুথ/i.test(lower)
        ? 'bluetooth'
        : /ফ্ল্যাশলাইট|টর্চ|flashlight/i.test(lower)
        ? 'flashlight'
        : /dnd|ডু নট ডিস্টার্ব/i.test(lower)
        ? 'dnd'
        : /ব্রাইটনেস|brightness/i.test(lower)
        ? 'brightness'
        : 'volume';
      const state = /(বন্ধ|অফ|turn\s*off|disable)/i.test(lower)
        ? 'off'
        : /(চালু|অন|turn\s*on|enable)/i.test(lower)
        ? 'on'
        : /(বাড়াও|increase|up)/i.test(lower)
        ? 'up'
        : /(কমাও|decrease|down)/i.test(lower)
        ? 'down'
        : 'toggle';

      return {
        intent: 'TOOL_ACTION',
        confidence: 0.94,
        entities: {
          toolName: 'device_setting',
          toolArgs: { setting, state },
        },
        suggestedTools: ['device_setting'],
        requiresClarification: false,
        rationale: `Device setting adjustment requested: ${setting} -> ${state}`,
      };
    }

    // Media Control
    if (
      /(গান|মিউজিক|মিডিয়া|ভিডিও|media|music)\s*(প্লে|পজ|থামাও|বন্ধ|পরের|আগের|play|pause|stop|next|previous)/i.test(
        lower
      )
    ) {
      const action = /(পজ|pause)/i.test(lower)
        ? 'pause'
        : /(থামাও|বন্ধ|stop)/i.test(lower)
        ? 'stop'
        : /(পরের|next)/i.test(lower)
        ? 'next'
        : /(আগের|previous)/i.test(lower)
        ? 'previous'
        : 'play';
      return {
        intent: 'TOOL_ACTION',
        confidence: 0.92,
        entities: { toolName: 'media_control', toolArgs: { action } },
        suggestedTools: ['media_control'],
        requiresClarification: false,
        rationale: 'Media playback control command',
      };
    }

    // Device Telemetry / Battery / System Info
    if (/(ব্যাটারি\s*কত|চার্জ\s*কত|battery\s*(level|status)|ডিভাইস\s*(স্ট্যাটাস|ইনফো)|pc\s*status|ram\s*usage)/i.test(lower)) {
      return {
        intent: 'TOOL_ACTION',
        confidence: 0.92,
        entities: { toolName: 'system_info', toolArgs: { metrics: ['all'] } },
        suggestedTools: ['system_info'],
        requiresClarification: false,
        rationale: 'Paired device battery/system info query',
      };
    }

    // App Launching (YouTube, Chrome, Spotify, Notepad, WhatsApp, etc.)
    if (
      /(youtube|ইউটিউব|chrome|ক্রোম|spotify|স্পটিফাই|notepad|নোটপ্যাড|whatsapp|হোয়াটসঅ্যাপ|calculator|ক্যালকুলেটর|vscode|vs code)/i.test(
        lower
      ) &&
      /(খোলো|খুলে\s*দাও|চালু\s*করো|ওপেন|open|launch|start)/i.test(lower)
    ) {
      const appMatch = text.match(
        /(youtube|ইউটিউব|chrome|ক্রোম|spotify|স্পটিফাই|notepad|নোটপ্যাড|whatsapp|হোয়াটসঅ্যাপ|calculator|ক্যালকুলেটর|vscode|vs code)/i
      );
      const appName = appMatch ? appMatch[1] : text;
      return {
        intent: 'TOOL_ACTION',
        confidence: 0.94,
        entities: { toolName: 'open_app', toolArgs: { appName } },
        suggestedTools: ['open_app'],
        requiresClarification: false,
        rationale: `Launch application '${appName}' on paired device`,
      };
    }

    // 10. CLARIFICATION check
    if (
      /^(হুম|উম|আরে|hmm|umm|uh|huh|\?)$/i.test(lower) ||
      (text.length <= 2 && !/^(না|হ্যাঁ|ok|no|hi)$/i.test(lower))
    ) {
      return {
        intent: 'CLARIFICATION',
        confidence: 0.85,
        entities: {},
        suggestedTools: [],
        requiresClarification: true,
        clarificationPromptBn: 'আপনার বক্তব্যটি স্পষ্ট নয়। সংক্ষেপে বলুন কী করতে হবে।',
        rationale: 'Input is too brief or ambiguous',
      };
    }

    // 11. INFORMATION vs CONVERSATION
    if (
      /(কী|কেন|কীভাবে|কোথায়|অর্থ কী|সংজ্ঞা|ব্যাখ্যা|why|what is|how to|explain|tell me about)/i.test(
        lower
      )
    ) {
      return {
        intent: 'INFORMATION',
        confidence: 0.85,
        entities: {},
        suggestedTools: [],
        requiresClarification: false,
        rationale: 'Conceptual or factual knowledge question',
      };
    }

    // Default: CONVERSATION
    return {
      intent: 'CONVERSATION',
      confidence: 0.8,
      entities: {},
      suggestedTools: [],
      requiresClarification: false,
      rationale: 'General conversational dialogue or instruction',
    };
  }
}
