# RUPAK (রূপক) — Hybrid Executive Voice AI & Device Companion

> **প্রতিষ্ঠাতা ও নির্মাতা (Founder & Creator):** 𝐑𝐄χ  
> **আর্কিটেকচার:** Hybrid ChatGPT Sky + Iron Man (J.A.R.V.I.S. / Ultron) HUD  
> **সক্ষমতা:** রিয়েল-টাইম বাংলা ভয়েস (bn-BD), অন-ডিমান্ড হলোগ্রাফিক ডিসপ্লে, এবং Android + Windows ডিভাইস কন্ট্রোল

---

## দ্রুত সেটআপ (Quick Setup)

1. `.env.example` থেকে `.env` তৈরি করুন (অথবা Google AI Studio Secrets-এ যুক্ত করুন):
   - `GEMINI_API_KEY`: আপনার Google Gemini API Key
   - `LIVE_MODEL`: ডিফল্ট `gemini-4-live`
   - `FALLBACK_MODEL`: ডিফল্ট `gemini-4-hydrogen`
   - `RUPAK_BRIDGE_TOKEN`: আপনার Android ও Windows ডিভাইস এজেন্ট পেয়ার করার গোপন টোকেন
2. নির্ভরতা ইনস্টল ও ডেভেলপমেন্ট সার্ভার চালু করুন:
```bash
npm install
npm run dev
```

---

## মূল বৈশিষ্ট্যসমূহ

1. **হাইব্রিড স্কাই + জে.এ.আর.ভি.আই.এস. ইন্টারফেস:**
   - গভীর অবসিডিয়ান (`#030508`) ক্যানভাসে অডিও-রিঅ্যাক্টিভ **Plasma/Glass Orb** (`IDLE`, `LISTENING`, `THINKING`, `SPEAKING`, `TOOL_RUNNING`, `WAITING_APPROVAL`, `ERROR`, `MUTED`)।
   - ভয়েস কথোপকথনের সময় পর্দা পরিষ্কার থাকে এবং কোড, স্লাইড, ওয়েব সার্চ বা ডিভাইস কমান্ডের সময় অন-ডিমান্ড হলোগ্রাফিক প্যানেল ভেসে ওঠে।

2. **পারসোনা মোড (Persona Modes):**
   - **J.A.R.V.I.S.**: শান্ত, প্রোঅ্যাক্টিভ, এবং সংক্ষিপ্ত এক্সিকিউটিভ সহকারী।
   - **ULTRON**: তীক্ষ্ণ যুক্তিনির্ভর ও প্রত্যুৎপন্নমতিত্বপূর্ণ।
   - **COMPANION**: আন্তরিক ও সহমর্মী বাংলা কথোপকথন।

3. **Android ও Windows ডিভাইস ব্রিজ (`/bridge`):**
   - `GET /api/devices` ও `POST /api/devices/:deviceId/command` এন্ডপয়েন্ট।
   - Windows এজেন্ট চালাতে `bridge/windows-agent/` দেখুন।
   - Android Accessibility ও Foreground Service ইমপ্লিমেন্টেশনের জন্য `bridge/android-agent-spec/` দেখুন।
   - কোনো ডিভাইস যুক্ত না থাকলে মিথ্যা সাফল্য না দেখিয়ে স্পষ্ট `DEVICE_OFFLINE` বার্তা দেয়।

4. **স্মার্ট অটোমেশন নিরাপত্তা (Smart Automation):**
   - নিরাপদ কাজ (`open_app`, `media_control`, নিরাপদ `device_setting`, `system_info`) স্বয়ংক্রিয়ভাবে সম্পন্ন হয়।
   - সংবেদনশীল কাজ (`phone_call`, `send_sms_or_message`, `ui_automation`, `hotspot`) করার আগে অনুমতি চায় এবং ধ্বংসাত্মক কমান্ড (`factory reset`, `disable defender`, `rm -rf`) ব্লক করে।

---

## পরীক্ষা ও বিল্ড (Verification)

```bash
npm run lint
npm test
npm run build
```

---
**RUPAK AI Architecture** • Created by **𝐑𝐄χ**
