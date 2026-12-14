import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import { eventService, isSameDay, type EventDraft } from '../services/eventService';
import { cn } from '../lib/utils';

function safeExternalHref(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export interface GroundedEvent {
  id: string;
  title: string;
  date?: string;
  start_date?: string;
  end_date?: string | null;
  time?: string;
  start_time?: string;
  end_time?: string | null;
  location: string;
  category: string;
  image: string;
  description: string;
  coordinates?: { lat: number; lng: number };
  verified_real?: boolean;
  ticket_url?: string | null;
  price?: string | null;
  is_free?: boolean;
  sources?: { title: string; url: string; live?: boolean; status?: number | null }[];
  published_to_events?: boolean;
  created_at?: string;
}

interface AdminAiEventSearchProps {
  onRefetchEvents?: () => Promise<void>;
  setMsg?: (msg: { type: 'success' | 'error'; text: string }) => void;
  onEditEvent?: (event: GroundedEvent) => void;
  setDiscoveredEventTitle?: (title: string | null) => void;
}


const EXAMPLE_MARKDOWN = `## Valencia Sunset Jazz & Wine Night
- **Category:** Music, Gastronomy
- **Start Date:** 2026-12-18
- **End Date:** 2026-12-18
- **Start Time:** 19:30
- **End Time:** 22:30
- **Location:** La Marina de Valencia, Muelle de la Aduana, Valencia
- **Price:** 15€
- **Ticket URL:** https://example.com/tickets

### 📝 Description
An intimate open-air jazz quartet evening by the Mediterranean marina with curated Valencian wines and local tapas.

### ✨ What to expect
- 🎶 Live acoustic jazz quartet performing two 45-minute sets
- 🍷 Welcome glass of DO Valencia wine included with entry
- 🌅 Golden-hour views over the harbor promenade

### 🎯 Perfect for
- 🌍 International residents & newcomers looking to mingle
- 🎶 Live music & wine lovers
- 💑 Relaxed evening plans with friends or as a couple

### 💡 Good to know
- 🎟️ **Tickets:** 15€ online (limited capacity)
- ⏰ **Doors open:** 19:00
- 🚇 **Access:** Tram line 8 (Neptú) or EMT bus 19

### 🔗 More info
- 🌐 [Official Event Page](https://example.com/tickets)

---

## Mercado de Diseño & Crafts in Ruzafa
- **Category:** Art, Community, Outdoor
- **Start Date:** 2026-12-19
- **End Date:** 2026-12-20
- **Start Time:** 11:00
- **End Time:** 20:00
- **Location:** Calle Cádiz 42, Ruzafa, Valencia
- **Price:** Free

### 📝 Description
Weekend pop-up design market gathering over 35 independent ceramicists, illustrators, and sustainable fashion makers from Valencia.

### ✨ What to expect
- 🎨 Handmade ceramics, prints, jewelry, and home decor
- ☕ Specialty coffee & artisan pastries courtyard
- 🛠️ Live screen-printing corner on Saturday afternoon

### 🎯 Perfect for
- 🎨 Art & design enthusiasts
- 👨‍👩‍👧 Families & weekend strollers in Ruzafa

### 💡 Good to know
- 🎟️ **Entry:** Free admission all weekend
- 🚇 **Access:** Metro Ruzafa (Line 10) or Xàtiva (Lines 3, 5, 9)`;

const EMOJI_REGEX = /[\p{Extended_Pictographic}\u2600-\u27BF]/u;

export function enrichSectionTextWithEmojis(
  text: string,
  sectionType: 'fullDescription' | 'description' | 'expect' | 'perfectFor' | 'goodToKnow' | 'moreInfo'
): string {
  if (!text) return '';
  const lines = text.split('\n');
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;

      if (EMOJI_REGEX.test(trimmed.slice(0, 30))) {
        return cleanDuplicateEmojis(line);
      }

      const bulletMatch = line.match(/^(\s*[-*•]\s*)(.*)$/);
      const prefix = bulletMatch ? bulletMatch[1] : '';
      const body = bulletMatch ? bulletMatch[2] : line;
      const lower = body.toLowerCase();

      if (EMOJI_REGEX.test(body.slice(0, 30))) {
        return cleanDuplicateEmojis(line);
      }

      let emoji = '✨';

      if (sectionType === 'fullDescription' || sectionType === 'description') {
        emoji = '📝';
      } else if (sectionType === 'expect') {
        if (/music|concert|jazz|song|band|singer|orchestra|dj|acoustic/i.test(lower)) emoji = '🎶';
        else if (/art|paint|sculpture|exhibit|gallery|visual|museum|photo/i.test(lower)) emoji = '🎨';
        else if (/theat|drama|stage|actor|play|comedy|performance/i.test(lower)) emoji = '🎭';
        else if (/food|wine|tapas|gastro|tasting|beer|dinner|lunch|chef|culinary/i.test(lower)) emoji = '🍷';
        else if (/dance|flamenco|ballet/i.test(lower)) emoji = '💃';
        else if (/tech|digital|code|innovation|startup|ai|screen/i.test(lower)) emoji = '💻';
        else if (/sport|run|match|race|fitness|yoga|marathon/i.test(lower)) emoji = '🏃';
        else if (/workshop|class|learn|craft|talk|conference/i.test(lower)) emoji = '🛠️';
        else if (/garden|outdoor|park|beach|terrace|sunset/i.test(lower)) emoji = '🌅';
        else emoji = '✨';
      } else if (sectionType === 'perfectFor') {
        if (/family|child|kid|parent|baby/i.test(lower)) emoji = '👨‍👩‍👧';
        else if (/expat|international|newcomer|english|nomad|tourist/i.test(lower)) emoji = '🌍';
        else if (/music|concert|live music/i.test(lower)) emoji = '🎶';
        else if (/art|design|creative/i.test(lower)) emoji = '🎨';
        else if (/food|wine|tasting|foodie/i.test(lower)) emoji = '🍷';
        else if (/couple|date|romantic/i.test(lower)) emoji = '💑';
        else if (/student|youth|teen/i.test(lower)) emoji = '🎓';
        else if (/sport|runner|active|athletic/i.test(lower)) emoji = '👟';
        else emoji = '👥';
      } else if (sectionType === 'goodToKnow') {
        if (/ticket|price|fee|cost|admission|free|gratis|entry|€|euro/i.test(lower)) emoji = '🎟️';
        else if (/metro|bus|transport|train|tram|station|bike|valenbisi/i.test(lower)) emoji = '🚇';
        else if (/time|hour|door|schedule|start|duration|arrive|early/i.test(lower)) emoji = '⏰';
        else if (/park|car|garage|vehicle/i.test(lower)) emoji = '🅿️';
        else if (/wheelchair|access|reduced mobility|disabilit/i.test(lower)) emoji = '♿';
        else if (/dress|wear|clothes|jacket/i.test(lower)) emoji = '👔';
        else if (/language|english|spanish|valencian|audio/i.test(lower)) emoji = '🗣️';
        else if (/weather|rain|sun|outdoor|indoor/i.test(lower)) emoji = '☀️';
        else emoji = '💡';
      } else if (sectionType === 'moreInfo') {
        if (/ticket|book|buy|reserve|entry/i.test(lower)) emoji = '🎟️';
        else if (/site|web|http|url|official|link|page/i.test(lower)) emoji = '🌐';
        else if (/phone|call|contact|email|whatsapp/i.test(lower)) emoji = '📱';
        else if (/location|address|venue|map|google/i.test(lower)) emoji = '📍';
        else emoji = '🔗';
      }

      if (bulletMatch) {
        return `${prefix}${emoji} ${body}`;
      }
      return `${emoji} ${line}`;
    })
    .join('\n');
}

export function cleanDuplicateEmojis(text: string): string {
  if (!text) return '';
  let cleaned = text;

  cleaned = cleaned.replace(
    /([\p{Extended_Pictographic}\u2600-\u27BF](?:\uFE0F|\u200D[\p{Extended_Pictographic}\u2600-\u27BF]|[\u{1F3FB}-\u{1F3FF}])*)(?:[ \t]*\1)+/gu,
    '$1'
  );
  cleaned = cleaned.replace(
    /^([ \t]*[-*•]\s*)([\p{Extended_Pictographic}\u2600-\u27BF](?:\uFE0F|\u200D[\p{Extended_Pictographic}\u2600-\u27BF]|[\u{1F3FB}-\u{1F3FF}])*)(?:[ \t]+\2)+/gmu,
    '$1$2'
  );
  cleaned = cleaned.replace(
    /^([ \t]*)([\p{Extended_Pictographic}\u2600-\u27BF](?:\uFE0F|\u200D[\p{Extended_Pictographic}\u2600-\u27BF]|[\u{1F3FB}-\u{1F3FF}])*)(?:[ \t]+\2)+/gmu,
    '$1$2'
  );
  cleaned = cleaned.replace(
    /^([ \t]*[-*•]\s*)✨\s+([\p{Extended_Pictographic}\u2600-\u27BF])/gmu,
    '$1$2'
  );
  cleaned = cleaned.replace(/^(#{1,6}\s*)✨\s+✨/gmu, '$1✨');
  cleaned = cleaned.replace(/\s+✨(?=[.:,\n\s]|$)/g, '');
  cleaned = cleaned.replace(/:\s*:/g, ':');
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');

  return cleaned.trim();
}

const SECTION_EMOJI_CHAR_CLASS =
  '[\\p{Extended_Pictographic}\\u2600-\\u27BF\\u2139\\uFE0F\\u200D\\u{1F3FB}-\\u{1F3FF}]';
const SECTION_EMOJI_PREFIX = `(?:(?:${SECTION_EMOJI_CHAR_CLASS}|[ \\t\\u00A0])*)`;
const SECTION_LINE_START =
  '(?:^|\\n)[ \\t\\u00A0]*(?:>[ \\t\\u00A0]*)?(?:[-*•][ \\t\\u00A0]+)?(?:#{1,6}[ \\t\\u00A0]+)?(?:\\*{1,3}|_{1,3})?(?:\\d+[\\.\\)][ \\t\\u00A0]+)?' +
  SECTION_EMOJI_PREFIX +
  '(?:\\*{1,3}|_{1,3})?[ \\t\\u00A0]*';
const SECTION_LINE_END =
  '(?:[ \\t\\u00A0]*\\([^)\\n]{1,45}\\))?(?:(?:\\*{1,3}|_{1,3}|[:：]|[ \\t\\u00A0]|' +
  SECTION_EMOJI_CHAR_CLASS +
  ')*(?:\\n|$)|(?:\\*{1,3}|_{1,3})?[ \\t\\u00A0]*(?:[:：]|[ \\t\\u00A0]+[-–—][ \\t\\u00A0]+)(?:\\*{1,3}|_{1,3})?[ \\t\\u00A0]+)';

const SECTION_LABEL_PATTERNS = {
  fullDescription:
    '(?:Full\\s+Description|Description\\s+compl[eè]te|Description\\s+g[eé]n[eé]rale|Description|Pr[eé]sentation|About\\s+(?:the\\s+)?event|Overview|[ÀA]\\s+propos)',
  expect:
    "(?:What\\s+(?:can\\s+you\\s+|to\\s+|you\\s+can\\s+)?expect\\??|Event\\s+details|[ÀA]\\s+quoi\\s+s['’]attendre\\??|Ce\\s+[àa]\\s+quoi\\s+vous\\s+attendre\\??|Qu[eé]\\s+esperar\\??)",
  perfectFor:
    '(?:Perfect\\s+for|Ideal\\s+for|Who\\s+is\\s+(?:this|it)\\s+for\\??|Target\\s+audience|Who\\s+should\\s+attend\\??|Public\\s+cible|Id[eé]al\\s+pour|Para\\s+qui[eé]n)',
  goodToKnow:
    '(?:Good\\s+to\\s+know(?:\\s*(?:&|and|et|\\/)\\s*(?:Practical\\s+info|Tips|Details))?|Practical\\s+(?:info|information)|Need\\s+to\\s+know|Important\\s+info(?:rmation)?|Tickets\\s*&\\s*Timing|Infos\\s+pratiques|Bon\\s+[àa]\\s+savoir|Informaci[oó]n\\s+pr[aá]ctica)',
  moreInfo:
    "(?:More\\s+info(?:rmation)?(?:\\s*(?:&|\\/|\\+|and|et|[-–—])\\s*(?:Official\\s+)?(?:Links?|Tickets?|Webs?it?e?s?|Site|Booking|Contact|Details|Registration))?|More\\s+details|Useful\\s+links|Links?\\s*(?:&|\\/)\\s*More\\s+info|Tickets\\s*(?:&|\\/)\\s*(?:Info|Links)|Official\\s+links?|Plus\\s+d['’]infos?|Plus\\s+d['’]informations?|En\\s+savoir\\s+plus|Infos?\\s*(?:&|\\/)\\s*Liens?|M[aá]s\\s+informaci[oó]n|M[aá]s\\s+info|Enlaces\\s+[uú]tiles)",
} as const;

type DescriptionSectionKey = keyof typeof SECTION_LABEL_PATTERNS;

const CANONICAL_SECTION_HEADERS: Record<DescriptionSectionKey, string> = {
  fullDescription: '### 📝 Description',
  expect: '### ✨ What to expect',
  perfectFor: '### 🎯 Perfect for',
  goodToKnow: '### 💡 Good to know',
  moreInfo: '### 🔗 More info',
};

const ALL_SECTION_LABELS_UNION = Object.values(SECTION_LABEL_PATTERNS).join('|');

function isCoordinateOnlyLine(rawLine: string): boolean {
  const trimmed = rawLine.trim();
  if (!trimmed) return false;
  const cleaned = trimmed
    .replace(/^[>\s|]*(?:[-•]\s+|\*\s+|\d+[.)]\s+)?/, '')
    .replace(/^[\s\p{Extended_Pictographic}\u2600-\u27BF\u2139\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]+/u, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\*{1,2}\s*|\s*\*{1,2}$/g, '')
    .trim();

  // Single or combined line mentioning lat/long/coords/gps with numeric coordinates (any order, any separator, including tables)
  const hasCoordKeyword =
    /\b(?:lat(?:itud(?:e)?)?|lon(?:g(?:itud(?:e)?)?)?|lng|gps|coords?|coordinates?|coordonn[eé]es|coordenadas)\b/i.test(
      cleaned
    );
  if (hasCoordKeyword && /-?\d+(?:[.,]\d+)?/.test(cleaned)) {
    const withoutCoords = cleaned
      .replace(
        /\b(?:gps|geo|map|location|coordinates?|coords?|coordonn[eé]es|coordenadas|lat(?:itud(?:e)?)?|lon(?:g(?:itud(?:e)?)?)?|lng|deg(?:rees?)?|and|et|y)\b\.?/gi,
        ''
      )
      .replace(/-?\d+(?:[.,]\d+)?\s*°?\s*[NSEW]?/gi, '')
      .replace(/[\p{Extended_Pictographic}\u2600-\u27BF\u2139\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]/gu, '')
      .replace(/[\s:：=,/|&·•;()[\]—–\-_.]+/g, '')
      .trim();
    if (withoutCoords.length === 0) return true;
  }

  // Standalone coordinate heading/label with no value (e.g. "**LAT / LONG:**" or "Coordinates:")
  if (
    /^(?:(?:gps|geo|map)\s+)?(?:coordinates?|coords?|coordonn[eé]es(?:\s+gps)?|coordenadas|lat(?:itud(?:e)?)?|lon(?:g(?:itud(?:e)?)?)?|lng)(?:\s*(?:\/|&|,|and|et|-|\|)\s*(?:lat(?:itud(?:e)?)?|lon(?:g(?:itud(?:e)?)?)?|lng))?\s*[:：]?\s*(?:n\/a|tbd|none|-)?$/i.test(
      cleaned
    )
  ) {
    return true;
  }

  // Bare decimal GPS pair on its own line: "39.4699, -0.3763"
  const barePair = cleaned.match(/^\(?\s*(-?\d+[.,]\d{3,})\s*[,;/|\s]\s*(-?\d+[.,]\d{3,})\s*\)?$/);
  if (barePair) {
    const a = parseFloat(barePair[1].replace(',', '.'));
    const b = parseFloat(barePair[2].replace(',', '.'));
    if (!Number.isNaN(a) && !Number.isNaN(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180) {
      return true;
    }
  }

  return false;
}

function stripInlineCoordinateFragments(line: string): string {
  let result = line;

  // 1. Parenthetical lat/long or GPS pairs: "(Lat: 39.4699, Long: -0.3763)", "(GPS: 39.4699, -0.3763)", "(39.4699, -0.3763)"
  result = result
    .replace(
      /\s*\(\s*(?:(?:gps|coords?|coordinates?|coordonn[eé]es)\s*[:：]?\s*)?(?:(?:\*\*|__)?lat(?:itud(?:e)?)?\.?(?:\*\*|__)?\s*[:：=]?\s*(?:\*\*|__)?-?\d+(?:[.,]\d+)?(?:\s*°?\s*[NS])?(?:\*\*|__)?[\s,|/·•;—–-]+(?:\*\*|__)?(?:lon(?:g(?:itud(?:e)?)?)?|lng)\.?(?:\*\*|__)?\s*[:：=]?\s*(?:\*\*|__)?-?\d+(?:[.,]\d+)?(?:\s*°?\s*[EW])?(?:\*\*|__)?|(?:\*\*|__)?(?:lon(?:g(?:itud(?:e)?)?)?|lng)\.?(?:\*\*|__)?\s*[:：=]?\s*(?:\*\*|__)?-?\d+(?:[.,]\d+)?(?:\s*°?\s*[EW])?(?:\*\*|__)?[\s,|/·•;—–-]+(?:\*\*|__)?lat(?:itud(?:e)?)?\.?(?:\*\*|__)?\s*[:：=]?\s*(?:\*\*|__)?-?\d+(?:[.,]\d+)?(?:\s*°?\s*[NS])?(?:\*\*|__)?|(?:gps|coords?|coordinates?|coordonn[eé]es)\s*[:：]\s*-?\d+[.,]\d{3,}\s*[,;/|\s]\s*-?\d+[.,]\d{3,}|-?\d+[.,]\d{3,}\s*,\s*-?\d+[.,]\d{3,})\s*\)/gi,
      ''
    )
    // 2. Non-parenthetical inline Lat/Long pairs (in either order)
    .replace(
      /(?:[\s,|/·•;—–-]+)?(?:(?:gps|coords?|coordinates?|coordonn[eé]es)\s*[:：]?\s*)?(?:(?:\*\*|__)?\blat(?:itud(?:e)?)?\.?(?:\s*\([^)]{1,12}\))?(?:\*\*|__)?\s*[:：=]?\s*(?:\*\*|__|`)?-?\d+(?:[.,]\d+)?(?:\s*°?\s*[NS])?(?:\*\*|__|`)?[\s,|/·•;—–-]+(?:\*\*|__)?\b(?:lon(?:g(?:itud(?:e)?)?)?|lng)\.?(?:\s*\([^)]{1,12}\))?(?:\*\*|__)?\s*[:：=]?\s*(?:\*\*|__|`)?-?\d+(?:[.,]\d+)?(?:\s*°?\s*[EW])?(?:\*\*|__|`)?|(?:\*\*|__)?\b(?:lon(?:g(?:itud(?:e)?)?)?|lng)\.?(?:\s*\([^)]{1,12}\))?(?:\*\*|__)?\s*[:：=]?\s*(?:\*\*|__|`)?-?\d+(?:[.,]\d+)?(?:\s*°?\s*[EW])?(?:\*\*|__|`)?[\s,|/·•;—–-]+(?:\*\*|__)?\blat(?:itud(?:e)?)?\.?(?:\s*\([^)]{1,12}\))?(?:\*\*|__)?\s*[:：=]?\s*(?:\*\*|__|`)?-?\d+(?:[.,]\d+)?(?:\s*°?\s*[NS])?(?:\*\*|__|`)?)/gi,
      ''
    )
    // 3. Single labeled trailing/inline Lat or Long with explicit colon/equals
    .replace(
      /(?:[\s,|/·•;—–-]+)?(?:\*\*|__)?\b(?:lat(?:itud(?:e)?)?|lon(?:g(?:itud(?:e)?)?)?|lng)\.?(?:\s*\([^)]{1,12}\))?(?:\*\*|__)?\s*[:：=]\s*(?:\*\*|__|`)?-?\d+(?:[.,]\d+)?(?:\s*°?\s*[NSEW])?(?:\*\*|__|`)?/gi,
      ''
    )
    .replace(/[\s,|/·•;—–-]+$/, '')
    .trimEnd();

  return result;
}

function stripCoordinateLinesFromText(text: string): string {
  if (!text) return '';
  return text
    .split('\n')
    .filter((line) => !isCoordinateOnlyLine(line))
    .map((line) => stripInlineCoordinateFragments(line))
    .filter((line, idx, arr) => {
      // Remove lines that became empty bullets like "-" or "•" after stripping inline coordinates
      if (/^[>\s]*[-*•]\s*$/.test(line)) return false;
      // Preserve intentional blank lines between paragraphs
      if (!line.trim() && idx > 0 && !arr[idx - 1].trim()) return false;
      return true;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function cleanExtractedSectionContent(content: string): string {
  if (!content) return '';
  let cleaned = content.trim();
  const leadingHeaderRe = new RegExp(
    `^[ \\t\\u00A0]*(?:>[ \\t\\u00A0]*)?(?:[-*•][ \\t\\u00A0]+)?(?:#{1,6}[ \\t\\u00A0]+)?(?:\\*{1,3}|_{1,3})?(?:\\d+[\\.\\)][ \\t\\u00A0]+)?${SECTION_EMOJI_PREFIX}(?:\\*{1,3}|_{1,3})?[ \\t\\u00A0]*(?:${ALL_SECTION_LABELS_UNION})(?:[ \\t\\u00A0]*\\([^)\\n]{1,45}\\))?(?:\\*{1,3}|_{1,3}|[:：]|[ \\t\\u00A0]|${SECTION_EMOJI_CHAR_CLASS})*\\n?`,
    'iu'
  );
  cleaned = cleaned.replace(leadingHeaderRe, '');
  return cleanDuplicateEmojis(cleaned);
}

export function parseDescriptionSections(description: string) {
  let fullDescription = '';
  let expect = '';
  let perfectFor = '';
  let goodToKnow = '';
  let moreInfo = '';

  if (!description) {
    return { fullDescription, expect, perfectFor, goodToKnow, moreInfo, hasRealSections: false };
  }

  const normalizedDescription = description.replace(/\r\n/g, '\n');

  const headerMatchers: { key: DescriptionSectionKey; regex: RegExp }[] = [
    {
      key: 'fullDescription',
      regex: new RegExp(SECTION_LINE_START + SECTION_LABEL_PATTERNS.fullDescription + SECTION_LINE_END, 'iu'),
    },
    {
      key: 'expect',
      regex: new RegExp(SECTION_LINE_START + SECTION_LABEL_PATTERNS.expect + SECTION_LINE_END, 'iu'),
    },
    {
      key: 'perfectFor',
      regex: new RegExp(SECTION_LINE_START + SECTION_LABEL_PATTERNS.perfectFor + SECTION_LINE_END, 'iu'),
    },
    {
      key: 'goodToKnow',
      regex: new RegExp(SECTION_LINE_START + SECTION_LABEL_PATTERNS.goodToKnow + SECTION_LINE_END, 'iu'),
    },
    {
      key: 'moreInfo',
      regex: new RegExp(SECTION_LINE_START + SECTION_LABEL_PATTERNS.moreInfo + SECTION_LINE_END, 'iu'),
    },
  ];

  const sections: { key: DescriptionSectionKey; start: number; end: number }[] = [];

  for (const item of headerMatchers) {
    const match = normalizedDescription.match(item.regex);
    if (match && match.index !== undefined) {
      sections.push({
        key: item.key,
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  }

  const hasRealSections = sections.length > 0;
  sections.sort((a, b) => a.start - b.start);

  if (hasRealSections) {
    if (sections[0].start > 0) {
      const preamble = cleanExtractedSectionContent(normalizedDescription.substring(0, sections[0].start));
      if (preamble) fullDescription = preamble;
    }

    for (let i = 0; i < sections.length; i++) {
      const current = sections[i];
      const next = sections[i + 1];
      const contentStart = current.end;
      const contentEnd = next ? next.start : normalizedDescription.length;
      const rawSlice = contentEnd > contentStart ? normalizedDescription.substring(contentStart, contentEnd) : '';
      const content = cleanExtractedSectionContent(rawSlice);

      if (current.key === 'fullDescription') {
        fullDescription = fullDescription ? `${fullDescription}\n\n${content}` : content;
      } else if (current.key === 'expect') {
        expect = expect ? `${expect}\n\n${content}` : content;
      } else if (current.key === 'perfectFor') perfectFor = content;
      else if (current.key === 'goodToKnow') goodToKnow = content;
      else if (current.key === 'moreInfo') moreInfo = content;
    }
  }

  if (!fullDescription && !expect && !perfectFor && !goodToKnow && !moreInfo) {
    fullDescription = cleanDuplicateEmojis(normalizedDescription.trim());
  }

  fullDescription = stripCoordinateLinesFromText(fullDescription);
  expect = stripCoordinateLinesFromText(expect);
  perfectFor = stripCoordinateLinesFromText(perfectFor);
  goodToKnow = stripCoordinateLinesFromText(goodToKnow);

  return { fullDescription, expect, perfectFor, goodToKnow, moreInfo, hasRealSections };
}

export function getCategoryWithEmoji(cat: string) {
  if (!cat) return '✨ Culture';
  const trimmed = cat.trim();
  const lower = trimmed.toLowerCase();
  if (lower.includes('art')) return '🎨 ' + trimmed;
  if (lower.includes('museum') || lower.includes('museo')) return '🏛️ ' + trimmed;
  if (lower.includes('theater') || lower.includes('theatre')) return '🎭 ' + trimmed;
  if (lower.includes('music') || lower.includes('concert')) return '🎵 ' + trimmed;
  if (lower.includes('night') || lower.includes('party')) return '🌙 ' + trimmed;
  if (lower.includes('tech') || lower.includes('digital')) return '💻 ' + trimmed;
  if (lower.includes('gastro') || lower.includes('food') || lower.includes('wine')) return '🍷 ' + trimmed;
  if (lower.includes('community') || lower.includes('social')) return '👥 ' + trimmed;
  if (lower.includes('sport') || lower.includes('run')) return '⚽ ' + trimmed;
  if (lower.includes('workshop') || lower.includes('masterclass')) return '🛠️ ' + trimmed;
  if (lower.includes('out') || lower.includes('nature') || lower.includes('turia') || lower.includes('park')) return '🌳 ' + trimmed;
  if (lower.includes('fam') || lower.includes('kid')) return '👨‍👩‍👧 ' + trimmed;
  if (lower.includes('fest') || lower.includes('fair')) return '🌟 ' + trimmed;
  if (lower.includes('cultur')) return '🏛️ ' + trimmed;
  return '🏷️ ' + trimmed;
}

export function renderFormattedContent(
  text: string,
  defaultBoldClass = 'font-extrabold text-slate-950',
  bulletDotClass = 'text-emerald-600'
) {
  if (!text) return null;

  const normalizedText = text.replace(/\r\n/g, '\n').replace(/<iframe[\s\S]*?<\/iframe>/gi, (match) => {
    return match.replace(/\n\s*/g, ' ');
  });
  const lines = normalizedText.split('\n');
  return lines.map((line, lineIdx) => {
    let cleanLine = line.trim();
    if (!cleanLine) {
      return <div key={lineIdx} className="h-1.5" />;
    }

    if (cleanLine.toLowerCase().includes('<iframe')) {
      const srcMatch = cleanLine.match(/src=["']([^"']+)["']/i);
      const heightMatch = cleanLine.match(/height=["']([^"']+)["']/i);
      if (srcMatch && srcMatch[1]) {
        return (
          <div key={lineIdx} className="my-4 w-full overflow-hidden rounded-2xl shadow-sm border border-slate-200 bg-slate-50">
            <iframe
              src={srcMatch[1]}
              width="100%"
              height={heightMatch ? heightMatch[1] : '350'}
              style={{ border: 0, borderRadius: '16px' }}
              allowFullScreen
              loading="lazy"
              className="w-full rounded-2xl border-0 min-h-[300px]"
              title="Embedded Map & Content"
            />
          </div>
        );
      }
    }

    let isHeader = false;
    if (cleanLine.startsWith('#')) {
      isHeader = true;
      cleanLine = cleanLine.replace(/^#{1,6}\s*/, '');
    }

    let isBullet = false;
    if (
      /^[-*•]\s+/.test(cleanLine) ||
      (/^[-*•]\s*(?=[A-Za-z0-9\p{Extended_Pictographic}])/u.test(cleanLine) &&
        !/^-\d+([.,]\d+)?\s*(€|\$|EUR|USD|%)/i.test(cleanLine))
    ) {
      isBullet = true;
      cleanLine = cleanLine.replace(/^[-*•]\s*/, '');
    }

    const linkRegex = /\[([^\]]+)\]\(([^)]+)\)|(https?:\/\/[^\s]+)/g;
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match;

    function parseBoldParts(raw: string): React.ReactNode[] {
      const boldParts: React.ReactNode[] = [];
      const formattingRegex = /(\*{3}|_{3})(.*?)\1|(\*{2}|_{2})(.*?)\3|(\*|_)(?!\s)(.*?)(?<!\s)\5|(`)(.*?)\7/g;
      let bMatch;
      let lastBIndex = 0;

      while ((bMatch = formattingRegex.exec(raw)) !== null) {
        if (bMatch.index > lastBIndex) {
          boldParts.push(raw.substring(lastBIndex, bMatch.index));
        }

        if (bMatch[1] && bMatch[2]) {
          boldParts.push(
            <strong key={`bi-${lineIdx}-${bMatch.index}`} className={defaultBoldClass}>
              <em className="italic">{bMatch[2]}</em>
            </strong>
          );
        } else if (bMatch[3] && bMatch[4]) {
          boldParts.push(
            <strong key={`b-${lineIdx}-${bMatch.index}`} className={defaultBoldClass}>
              {bMatch[4]}
            </strong>
          );
        } else if (bMatch[5] && bMatch[6]) {
          boldParts.push(
            <em key={`i-${lineIdx}-${bMatch.index}`} className="italic font-medium text-slate-900">
              {bMatch[6]}
            </em>
          );
        } else if (bMatch[7] && bMatch[8]) {
          boldParts.push(
            <code key={`c-${lineIdx}-${bMatch.index}`} className="bg-slate-100 text-slate-800 px-1 py-0.5 rounded text-xs font-mono">
              {bMatch[8]}
            </code>
          );
        }

        lastBIndex = formattingRegex.lastIndex;
      }
      if (lastBIndex < raw.length) {
        boldParts.push(raw.substring(lastBIndex));
      }
      return boldParts;
    }

    while ((match = linkRegex.exec(cleanLine)) !== null) {
      if (match.index > lastIndex) {
        parts.push(...parseBoldParts(cleanLine.substring(lastIndex, match.index)));
      }

      if (match[1] && match[2]) {
        const title = match[1];
        const safeUrl = safeExternalHref(match[2]);
        if (safeUrl) {
          parts.push(
            <a
              key={`link-${lineIdx}-${match.index}`}
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-blue hover:underline font-bold inline-flex items-center gap-1 mx-0.5 bg-brand-blue/10 px-2 py-0.5 rounded text-xs transition-colors"
              onClick={(e) => e.stopPropagation()}
            >
              <span>{title}</span>
              <ExternalLink className="w-3 h-3 shrink-0 inline" />
            </a>
          );
        } else {
          parts.push(title);
        }
      } else if (match[3]) {
        const safeRawUrl = safeExternalHref(match[3]);
        if (safeRawUrl) {
          parts.push(
            <a
              key={`rawlink-${lineIdx}-${match.index}`}
              href={safeRawUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-blue hover:underline font-bold inline-flex items-center gap-1 mx-0.5 break-all transition-colors"
              onClick={(e) => e.stopPropagation()}
            >
              <span>{safeRawUrl}</span>
              <ExternalLink className="w-3 h-3 shrink-0 inline" />
            </a>
          );
        }
      }
      lastIndex = linkRegex.lastIndex;
    }

    if (lastIndex < cleanLine.length) {
      parts.push(...parseBoldParts(cleanLine.substring(lastIndex)));
    }

    if (isHeader) {
      return (
        <div key={lineIdx} className="text-base sm:text-lg font-bold text-slate-950 pt-2 pb-1">
          {parts}
        </div>
      );
    }

    if (isBullet) {
      return (
        <div key={lineIdx} className="flex items-start gap-2 my-1 leading-relaxed">
          <span className={cn(bulletDotClass, 'font-extrabold mt-0.5 select-none leading-none shrink-0')}>•</span>
          <span className="flex-1">{parts}</span>
        </div>
      );
    }

    return (
      <div key={lineIdx} className="leading-relaxed">
        {parts}
      </div>
    );
  });
}

export function SimpleMarkdown({ children }: { children: string }) {
  if (!children) return null;
  const cleaned = cleanDuplicateEmojis(children);
  const parsed = parseDescriptionSections(cleaned);

  if (parsed.fullDescription || parsed.expect || parsed.perfectFor || parsed.goodToKnow || parsed.moreInfo) {
    return (
      <div className="space-y-3.5 text-xs sm:text-sm text-slate-700 not-italic">
        {parsed.fullDescription && (
          <div className="space-y-1.5 bg-indigo-50/50 p-4 rounded-2xl border border-indigo-200/80 shadow-2xs">
            <div className="flex items-center gap-1.5 font-black text-indigo-950 text-xs uppercase tracking-wider">
              <span>📝 DESCRIPTION</span>
            </div>
            <div className="space-y-1 leading-relaxed text-slate-800 font-normal">
              {renderFormattedContent(parsed.fullDescription, 'font-extrabold text-slate-950', 'text-indigo-600')}
            </div>
          </div>
        )}

        {parsed.expect && (
          <div className="space-y-1.5 bg-slate-50/80 p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <div className="flex items-center gap-1.5 font-black text-brand-blue text-xs uppercase tracking-wider">
              <span>✨ WHAT TO EXPECT</span>
            </div>
            <div className="space-y-1 leading-relaxed text-slate-700 font-normal">
              {renderFormattedContent(parsed.expect, 'font-extrabold text-slate-950', 'text-brand-blue')}
            </div>
          </div>
        )}

        {parsed.perfectFor && (
          <div className="space-y-1.5 bg-emerald-50/60 p-4 rounded-2xl border border-emerald-200/80 shadow-2xs">
            <div className="flex items-center gap-1.5 font-black text-emerald-900 text-xs uppercase tracking-wider">
              <span>🎯 PERFECT FOR</span>
            </div>
            <div className="space-y-1.5 leading-relaxed text-emerald-950 font-normal">
              {parsed.perfectFor
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean)
                .map((line, idx) => {
                  const cleanItem = line.replace(/^[\s\-*•\d\.]+\s*/, '');
                  return (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="text-emerald-600 font-extrabold mt-0.5">•</span>
                      <span className="flex-1">
                        {renderFormattedContent(cleanItem, 'font-extrabold text-emerald-950', 'text-emerald-600')}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {parsed.goodToKnow && (
          <div className="space-y-1.5 bg-amber-50/70 p-4 rounded-2xl border border-amber-200/80 shadow-2xs">
            <div className="flex items-center gap-1.5 font-black text-amber-900 text-xs uppercase tracking-wider">
              <span>💡 GOOD TO KNOW</span>
            </div>
            <div className="space-y-1.5 leading-relaxed text-amber-950 font-normal">
              {parsed.goodToKnow
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean)
                .map((line, idx) => {
                  const cleanItem = line.replace(/^[\s\-*•\d\.]+\s*/, '');
                  return (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="text-amber-600 font-extrabold mt-0.5">•</span>
                      <span className="flex-1">
                        {renderFormattedContent(cleanItem, 'font-extrabold text-amber-950', 'text-amber-600')}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {parsed.moreInfo && (
          <div className="space-y-1.5 bg-sky-50/60 p-4 rounded-2xl border border-sky-200/80 shadow-2xs">
            <div className="flex items-center gap-1.5 font-black text-sky-900 text-xs uppercase tracking-wider">
              <span>🔗 MORE INFO</span>
            </div>
            <div className="space-y-1 leading-relaxed text-sky-950 font-normal">
              {renderFormattedContent(parsed.moreInfo, 'font-extrabold text-sky-950', 'text-sky-600')}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1.5 text-slate-700 leading-relaxed text-xs sm:text-sm">
      {renderFormattedContent(cleaned, 'font-bold text-slate-900', 'text-brand-blue')}
    </div>
  );
}

// ============================================================================
// Multi-Event Markdown Parser
// ============================================================================

interface ParsedMarkdownEvent {
  localId: string;
  title: string;
  category: string;
  start_date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  location: string;
  description: string;
  image: string;
  imageFile: File | null;
  imagePreview: string;
  lat: number;
  lng: number;
  price: string;
  is_free: boolean;
  ticket_url: string;
  published: boolean;
  isPublishing: boolean;
  error?: string | null;
}

function detectDescriptionSectionLine(
  line: string
): { section: DescriptionSectionKey; inlineRest: string } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const orderedKeys: DescriptionSectionKey[] = [
    'fullDescription',
    'expect',
    'perfectFor',
    'goodToKnow',
    'moreInfo',
  ];

  for (const key of orderedKeys) {
    const re = new RegExp(
      `^(?:>[ \\t\\u00A0]*)?(?:[-*•][ \\t\\u00A0]+)?(?:#{1,6}[ \\t\\u00A0]+)?(?:\\*{1,3}|_{1,3})?(?:\\d+[\\.\\)][ \\t\\u00A0]+)?${SECTION_EMOJI_PREFIX}(?:\\*{1,3}|_{1,3})?[ \\t\\u00A0]*${SECTION_LABEL_PATTERNS[key]}(?:[ \\t\\u00A0]*\\([^)\\n]{1,45}\\))?(?:(?:\\*{1,3}|_{1,3}|[:：]|[ \\t\\u00A0]|${SECTION_EMOJI_CHAR_CLASS})*$|(?:\\*{1,3}|_{1,3})?[ \\t\\u00A0]*(?:[:：]|[ \\t\\u00A0]+[-–—][ \\t\\u00A0]+)(?:\\*{1,3}|_{1,3})?[ \\t\\u00A0]+(.+)$)`,
      'iu'
    );
    const m = trimmed.match(re);
    if (m) {
      return {
        section: key,
        inlineRest: (m[1] || '').trim(),
      };
    }
  }

  return null;
}

const DESCRIPTION_SECTION_HEADER_RE = new RegExp(
  `^[ \\t\\u00A0]*(?:>[ \\t\\u00A0]*)?(?:[-*•][ \\t\\u00A0]+)?(?:#{1,6}[ \\t\\u00A0]+)?(?:\\*{1,3}|_{1,3})?(?:\\d+[\\.\\)][ \\t\\u00A0]+)?${SECTION_EMOJI_PREFIX}(?:\\*{1,3}|_{1,3})?[ \\t\\u00A0]*(?:${ALL_SECTION_LABELS_UNION})(?:[ \\t\\u00A0]*\\([^)\\n]{1,45}\\))?(?:\\*{1,3}|_{1,3}|[:：]|[ \\t\\u00A0]|${SECTION_EMOJI_CHAR_CLASS})*$`,
  'iu'
);

type MetadataFieldKind =
  | 'title'
  | 'category'
  | 'start_date'
  | 'end_date'
  | 'date'
  | 'start_time'
  | 'end_time'
  | 'time'
  | 'location'
  | 'venue'
  | 'address'
  | 'image'
  | 'lat'
  | 'lng'
  | 'coordinates'
  | 'price'
  | 'is_free'
  | 'ticket_url_strict'
  | 'ticket_url_generic'
  | 'inline_description';

const ALWAYS_STRIP_FROM_ALL_SECTIONS_FIELDS = new Set<MetadataFieldKind>([
  'lat',
  'lng',
  'coordinates',
]);

const STRIP_OUTSIDE_MORE_INFO_FIELDS = new Set<MetadataFieldKind>([
  'location',
  'venue',
  'address',
  'lat',
  'lng',
  'coordinates',
  'ticket_url_strict',
]);

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1, janvier: 1, janv: 1, ene: 1, enero: 1,
  feb: 2, february: 2, fev: 2, fevr: 2, février: 2, fevrier: 2, febrero: 2,
  mar: 3, march: 3, mars: 3, marzo: 3,
  apr: 4, april: 4, avr: 4, avril: 4, abr: 4, abril: 4,
  may: 5, mai: 5, mayo: 5,
  jun: 6, june: 6, juin: 6, junio: 6,
  jul: 7, july: 7, juil: 7, juillet: 7, julio: 7,
  aug: 8, august: 8, aou: 8, aout: 8, août: 8, ago: 8, agosto: 8,
  sep: 9, sept: 9, september: 9, septembre: 9, septiembre: 9,
  oct: 10, october: 10, octobre: 10, octubre: 10,
  nov: 11, november: 11, novembre: 11, noviembre: 11,
  dec: 12, december: 12, decembre: 12, déc: 12, décembre: 12, dic: 12, diciembre: 12,
};

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function stripMarkdownDecorators(raw: string): string {
  return raw
    .replace(/^\s*(?:[-•]\s+|\*\s+)/, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\*{1,2}\s*|\s*\*{1,2}$/g, '')
    .replace(/^_{1,2}\s*|\s*_{1,2}$/g, '')
    .trim();
}

function stripLeadingEmojis(raw: string): string {
  return raw
    .replace(
      /^[\s\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]+/u,
      ''
    )
    .trim();
}

function normalizeMetadataKey(raw: string): string {
  return stripLeadingEmojis(stripMarkdownDecorators(raw))
    .replace(/^#{1,6}\s*/, '')
    .replace(/[:：]+$/, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyMetadataKey(rawKey: string): MetadataFieldKind | null {
  const key = normalizeMetadataKey(rawKey);
  if (!key) return null;

  if (/^(?:title|event title|titre|nom|name|event|événement|evenement|evento|título)$/.test(key)) {
    return 'title';
  }
  if (/^(?:category|categories|catégorie|catégories|categoría|categorías|type|tag|tags)$/.test(key)) {
    return 'category';
  }
  if (/^(?:start date|date de début|date début|fecha de inicio|from|début)$/.test(key)) {
    return 'start_date';
  }
  if (/^(?:end date|date de fin|date fin|fecha de fin|to|until|fin)$/.test(key)) {
    return 'end_date';
  }
  if (/^(?:date|dates|when|quand|fecha|fechas)$/.test(key)) {
    return 'date';
  }
  if (/^(?:start time|heure de début|heure début|hora de inicio|doors open)$/.test(key)) {
    return 'start_time';
  }
  if (/^(?:end time|heure de fin|heure fin|hora de fin)$/.test(key)) {
    return 'end_time';
  }
  if (/^(?:time|times|heure|heures|horaire|horaires|hora|horario|schedule|timing)$/.test(key)) {
    return 'time';
  }
  if (
    /^(?:location(?:\s*(?:\/|&)\s*venue)?|.*venue.*address.*|exact\s+address|venue\s*(?:&|and|\/|\+)\s*location|place|lieu(?:\s*(?:&|et)\s*adresse.*)?|emplacement|lugar|ubicación|where|où)$/.test(
      key
    )
  ) {
    return 'location';
  }
  if (/^(?:venue|venue name|salle|recinto)$/.test(key)) {
    return 'venue';
  }
  if (/^(?:address|street address|adresse|adresse exacte|dirección)$/.test(key)) {
    return 'address';
  }
  if (/^(?:image|image url|poster|cover|photo|image_url|poster url)$/.test(key)) {
    return 'image';
  }
  if (/^(?:gps\s+)?(?:lat|latitude|latitud)\.?(?:\s*\([^)]{1,16}\))?$/.test(key)) {
    return 'lat';
  }
  if (/^(?:gps\s+)?(?:lng|lon|long|longitude|longitud)\.?(?:\s*\([^)]{1,16}\))?$/.test(key)) {
    return 'lng';
  }
  if (
    /^(?:(?:gps|geo|map|location)\s+)?(?:coordinates?|coords?|coordonn[eé]es(?:\s+gps)?|coordenadas|gps(?:\s+coordinates?)?(?:\s*\([^)]+\))?|(?:lat(?:itud(?:e)?)?\.?\s*(?:\/|&|,|and|et|-)\s*(?:lng|lon|long|longitud(?:e)?)\.?)|(?:(?:lng|lon|long|longitud(?:e)?)\.?\s*(?:\/|&|,|and|et|-)\s*lat(?:itud(?:e)?)?\.?)|coordinates?\s*\([^)]+\))$/.test(
      key
    )
  ) {
    return 'coordinates';
  }
  if (/^(?:price|prix|precio|tarif|cost|entry|admission|tickets & pricing)$/.test(key)) {
    return 'price';
  }
  if (/^(?:is free|free|gratuit|gratis)$/.test(key)) {
    return 'is_free';
  }
  if (
    /^(?:tickets?\s*(?:\/|&|and)\s*official\s+(?:webs?it?e?s?|web\s*page|site|link|page)|official\s+(?:webs?it?e?s?|web\s*page|site)(?:\s*(?:\/|&|and)\s*tickets?)?|tickets?\s*(?:\/|&|and)\s*(?:webs?it?e?s?|site|link|page)|ticket\s*url|tickets?\s*url|ticket\s*link|tickets?\s*link|booking\s*(?:url|link)|official\s*(?:link|url|page|site)|webs?it?e?|site\s*web|more\s+info\s+link)$/.test(
      key
    )
  ) {
    return 'ticket_url_strict';
  }
  if (/^(?:tickets?|booking|link|lien|url|source)$/.test(key)) {
    return 'ticket_url_generic';
  }
  if (
    /^(?:full description|description complète|description générale|description|présentation|about (?:the )?event|overview|à propos)$/.test(
      key
    )
  ) {
    return 'inline_description';
  }

  return null;
}

function parseKeyValueLine(trimmed: string): { rawKey: string; rawValue: string } | null {
  let s = trimmed.replace(/^[>\s]*(?:[-•]\s+|\*\s+|\d+[.)]\s+)?/, '').trim();
  s = stripLeadingEmojis(s);

  // Bold/underline key with colon inside: **Key:** Value
  let m = s.match(/^(?:\*\*|__)([^*\n_]{2,64}?)\s*[:：]\s*(?:\*\*|__)\s*(.*)$/);
  if (m) {
    return {
      rawKey: normalizeMetadataKey(m[1]),
      rawValue: m[2].trim(),
    };
  }

  // Bold/underline key with colon outside: **Key**: Value
  m = s.match(/^(?:\*\*|__)([^*\n_]{2,64}?)(?:\*\*|__)\s*[:：]\s*(.*)$/);
  if (m) {
    return {
      rawKey: normalizeMetadataKey(m[1]),
      rawValue: m[2].trim(),
    };
  }

  // Plain key: Value (exclude bare URLs like https://...)
  m = s.match(/^([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9 &/'’(),.-]{1,56}?)\s*[:：]\s*(.*)$/);
  if (m && !/^https?$/i.test(m[1].trim())) {
    return {
      rawKey: normalizeMetadataKey(m[1]),
      rawValue: m[2].trim(),
    };
  }

  return null;
}

function parseStandaloneMetadataHeading(trimmed: string): MetadataFieldKind | null {
  const isHeadingOrBold =
    /^#{1,6}\s+\S/.test(trimmed) ||
    /^(?:[-•]\s+|\*\s+)?(?:[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D\s]*)?(?:\*\*|__)[^*\n_]{2,64}(?:\*\*|__)\s*[:：]?\s*$/u.test(
      trimmed
    );
  if (!isHeadingOrBold) return null;
  const kind = classifyMetadataKey(trimmed);
  if (kind && STRIP_OUTSIDE_MORE_INFO_FIELDS.has(kind)) {
    return kind;
  }
  return null;
}

function extractInlineLatLng(trimmed: string): { lat: number; lng: number } | null {
  const applyHemisphere = (val: number, hemi?: string) => {
    if (!hemi) return val;
    return /[SW]/i.test(hemi) ? -Math.abs(val) : Math.abs(val);
  };

  // Order 1: Lat ... Long
  let m = trimmed.match(
    /\b(?:lat(?:itud(?:e)?)?)\.?[\s*_`()]*[:：=]?\s*[\s*_`]*(-?\d+(?:[.,]\d+)?)(?:\s*°?\s*([NS]))?`?[\s,|/·•;—–\p{Extended_Pictographic}\uFE0F-]+(?:\*\*|__|`)?(?:lon(?:g(?:itud(?:e)?)?)?|lng)\.?[\s*_`()]*[:：=]?\s*[\s*_`]*(-?\d+(?:[.,]\d+)?)(?:\s*°?\s*([EW]))?/iu
  );
  if (m) {
    const lat = applyHemisphere(parseFloat(m[1].replace(',', '.')), m[2]);
    const lng = applyHemisphere(parseFloat(m[3].replace(',', '.')), m[4]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }

  // Order 2: Long ... Lat
  m = trimmed.match(
    /\b(?:lon(?:g(?:itud(?:e)?)?)?|lng)\.?[\s*_`()]*[:：=]?\s*[\s*_`]*(-?\d+(?:[.,]\d+)?)(?:\s*°?\s*([EW]))?`?[\s,|/·•;—–\p{Extended_Pictographic}\uFE0F-]+(?:\*\*|__|`)?(?:lat(?:itud(?:e)?)?)\.?[\s*_`()]*[:：=]?\s*[\s*_`]*(-?\d+(?:[.,]\d+)?)(?:\s*°?\s*([NS]))?/iu
  );
  if (m) {
    const lng = applyHemisphere(parseFloat(m[1].replace(',', '.')), m[2]);
    const lat = applyHemisphere(parseFloat(m[3].replace(',', '.')), m[4]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }

  // Order 3: Bare GPS pair on its own line (e.g. "📍 39.4699, -0.3763")
  const cleaned = stripLeadingEmojis(stripMarkdownDecorators(trimmed));
  const bare = cleaned.match(/^\(?\s*(-?\d+[.,]\d{3,})\s*[,;/|\s]\s*(-?\d+[.,]\d{3,})\s*\)?$/);
  if (bare) {
    const lat = parseFloat(bare[1].replace(',', '.'));
    const lng = parseFloat(bare[2].replace(',', '.'));
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }

  return null;
}

function parseCoordinateNumber(raw: string): number | null {
  const cleaned = stripMarkdownDecorators(raw);
  const m = cleaned.match(/(-?\d+(?:[.,]\d+)?)(?:\s*°?\s*([NSEW]))?/i);
  if (!m) return null;
  let num = parseFloat(m[1].replace(',', '.'));
  if (Number.isNaN(num)) return null;
  if (m[2] && /[SW]/i.test(m[2])) num = -Math.abs(num);
  return num;
}

function normalizeCategoryList(raw: string): string {
  if (!raw) return 'Community';
  const cleaned = stripMarkdownDecorators(raw);
  const parts = cleaned
    .split(/[,/|·•]+/)
    .map((p) => stripLeadingEmojis(p.trim()))
    .filter(Boolean)
    .map((cat) => {
      const lower = cat.toLowerCase();
      if (/^th[eé][aâ]t/.test(lower)) return 'Theatre';
      if (/^(music|musique|concert|concerts|live music)$/.test(lower)) return 'Music';
      if (/^(art|arts|exhibition|exposition|expos)$/.test(lower)) return 'Art';
      if (/^(museum|museums|musée|musées|museo|museos)$/.test(lower)) return 'Museums';
      if (/^(food|wine|gastro|gastronomy|gastronomie|gastronomía|culinary)$/.test(lower)) return 'Gastronomy';
      if (/^(outdoor|outdoors|nature|plein air)$/.test(lower)) return 'Outdoor';
      if (/^(sport|sports|running|fitness)$/.test(lower)) return 'Sports';
      if (/^(family|famille|familia|kids|enfants)$/.test(lower)) return 'Family';
      if (/^(workshop|workshops|atelier|ateliers|taller)$/.test(lower)) return 'Workshops';
      if (/^(community|communauté|comunidad|social|meetup|expat|expats)$/.test(lower)) return 'Community';
      if (/^(nightlife|party|soiree|soirée|club)$/.test(lower)) return 'Nightlife';
      if (/^(festival|festivals|fair|feria)$/.test(lower)) return 'Festival';
      if (/^(tech|technology|digital|startup)$/.test(lower)) return 'Tech';
      if (/^(culture|cultural|cultura)$/.test(lower)) return 'Culture';
      return cat;
    });

  const unique = Array.from(new Set(parts));
  return unique.length > 0 ? unique.join(', ') : 'Community';
}

function parseSingleDate(raw: string, fallbackYear?: number): string {
  const cleaned = stripLeadingEmojis(stripMarkdownDecorators(raw))
    .replace(/^(?:on|le|el|du|del|from|starting)\s+/i, '')
    .trim();
  if (!cleaned) return '';
  if (/year[\s-]?round|toute l'ann[eé]e|todo el a[ñn]o/i.test(cleaned)) return 'Year Round';

  // Already YYYY-MM-DD
  const iso = cleaned.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (iso) {
    return `${iso[1]}-${pad2(Number(iso[2]))}-${pad2(Number(iso[3]))}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = cleaned.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2})\b/);
  if (dmy) {
    const a = Number(dmy[1]);
    const b = Number(dmy[2]);
    const year = Number(dmy[3]);
    const day = a > 12 ? a : a;
    const month = a > 12 ? b : b;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  const defaultYear = fallbackYear || new Date().getFullYear();

  // "18 December 2026" / "18 déc. 2026" / "18 de diciembre de 2026"
  const dayMonth = cleaned.match(
    /\b(\d{1,2})(?:st|nd|rd|th|er)?\s+(?:de\s+)?([a-zA-ZÀ-ÿ]+)\.?(?:\s+(?:de\s+)?(20\d{2}))?\b/
  );
  if (dayMonth) {
    const monthNum = MONTH_MAP[dayMonth[2].toLowerCase()];
    if (monthNum) {
      const year = dayMonth[3] ? Number(dayMonth[3]) : defaultYear;
      return `${year}-${pad2(monthNum)}-${pad2(Number(dayMonth[1]))}`;
    }
  }

  // "December 18, 2026" / "Dec 18 2026"
  const monthDay = cleaned.match(
    /\b([a-zA-ZÀ-ÿ]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/
  );
  if (monthDay) {
    const monthNum = MONTH_MAP[monthDay[1].toLowerCase()];
    if (monthNum) {
      const year = monthDay[3] ? Number(monthDay[3]) : defaultYear;
      return `${year}-${pad2(monthNum)}-${pad2(Number(monthDay[2]))}`;
    }
  }

  return cleaned;
}

function parseDateRange(raw: string): { start: string; end: string } {
  const cleaned = stripLeadingEmojis(stripMarkdownDecorators(raw)).trim();
  if (!cleaned) return { start: '', end: '' };

  // Pattern: "Du 18 au 20 décembre 2026" or "18-20 Dec 2026" or "18 – 20 December 2026"
  const sameMonthRange = cleaned.match(
    /(?:du\s+|del\s+|from\s+)?(\d{1,2})(?:st|nd|rd|th|er)?\s*(?:au|al|to|until|[-–—→])\s*(\d{1,2})(?:st|nd|rd|th|er)?\s+(?:de\s+)?([a-zA-ZÀ-ÿ]+)\.?(?:\s+(?:de\s+)?(20\d{2}))?/i
  );
  if (sameMonthRange) {
    const monthNum = MONTH_MAP[sameMonthRange[3].toLowerCase()];
    if (monthNum) {
      const year = sameMonthRange[4] ? Number(sameMonthRange[4]) : new Date().getFullYear();
      const start = `${year}-${pad2(monthNum)}-${pad2(Number(sameMonthRange[1]))}`;
      const end = `${year}-${pad2(monthNum)}-${pad2(Number(sameMonthRange[2]))}`;
      return { start, end: isSameDay(start, end) ? '' : end };
    }
  }

  // Split by explicit range separators (avoid splitting ISO YYYY-MM-DD hyphens)
  const rangeSplit = cleaned.split(/\s+(?:to|au|al|jusqu'au|until|–|—|→|-)\s+/i);
  if (rangeSplit.length >= 2) {
    const yearMatch = rangeSplit[1].match(/\b(20\d{2})\b/);
    const inferredYear = yearMatch ? Number(yearMatch[1]) : undefined;
    const start = parseSingleDate(rangeSplit[0], inferredYear);
    const end = parseSingleDate(rangeSplit[1], inferredYear);
    return {
      start,
      end: end && !isSameDay(start, end) ? end : '',
    };
  }

  return { start: parseSingleDate(cleaned), end: '' };
}

function normalizeSingleTime(raw: string): string {
  const cleaned = stripLeadingEmojis(stripMarkdownDecorators(raw)).trim();
  if (!cleaned) return '';

  const ampm = cleaned.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (ampm) {
    let h = Number(ampm[1]);
    const m = ampm[2] ? Number(ampm[2]) : 0;
    const period = ampm[3].toLowerCase();
    if (period === 'pm' && h < 12) h += 12;
    if (period === 'am' && h === 12) h = 0;
    return `${pad2(h)}:${pad2(m)}`;
  }

  const hhmm = cleaned.match(/\b(\d{1,2})\s*[:hH]\s*(\d{2})?\b/);
  if (hhmm) {
    const h = Number(hhmm[1]);
    const m = hhmm[2] ? Number(hhmm[2]) : 0;
    if (h >= 0 && h <= 24 && m >= 0 && m <= 59) {
      return `${pad2(h)}:${pad2(m)}`;
    }
  }

  return cleaned;
}

function parseTimeRange(raw: string): { start: string; end: string } {
  const cleaned = stripLeadingEmojis(stripMarkdownDecorators(raw)).trim();
  if (!cleaned) return { start: '', end: '' };

  const parts = cleaned.split(/\s*(?:to|à|a|jusqu'à|until|–|—|→|-)\s*/i).filter(Boolean);
  if (parts.length >= 2) {
    return {
      start: normalizeSingleTime(parts[0]),
      end: normalizeSingleTime(parts[1]),
    };
  }
  return { start: normalizeSingleTime(cleaned), end: '' };
}

function extractUrlFromText(raw: string): string {
  if (!raw) return '';
  const mdLink = raw.match(/\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/i);
  if (mdLink && mdLink[1]) return mdLink[1].trim();
  const bare = raw.match(/(https?:\/\/[^\s)>"']+)/i);
  if (bare && bare[1]) return bare[1].replace(/[.,;]+$/, '').trim();
  return '';
}

function cleanEventTitle(raw: string): string {
  return stripLeadingEmojis(stripMarkdownDecorators(raw))
    .replace(/^#{1,6}\s*/, '')
    .replace(/^(?:(?:Event|Événement|Evenement|Evento)\s*#?\d*\s*[:–—-]\s*)/i, '')
    .replace(/^\d+[\.\)\-]\s+/, '')
    .trim();
}

function isDescriptionSectionHeading(line: string): boolean {
  return DESCRIPTION_SECTION_HEADER_RE.test(line.trim());
}

function splitMarkdownIntoEventBlocks(rawInput: string): string[] {
  let text = rawInput.replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  // Unwrap outer fenced code block if the entire paste is inside ```markdown ... ```
  const fencedMatch = text.match(/^```(?:markdown|md|txt)?\s*\n([\s\S]*?)\n```\s*$/i);
  if (fencedMatch && fencedMatch[1]) {
    text = fencedMatch[1].trim();
  }

  const lines = text.split('\n');
  const blocks: string[] = [];
  let current: string[] = [];

  const flushCurrent = () => {
    const joined = current.join('\n').trim();
    if (joined) blocks.push(joined);
    current = [];
  };

  const hasSubstantiveContent = (arr: string[]) =>
    arr.some((l) => l.trim().length > 0 && !/^(?:---|\*\*\*|___)$/.test(l.trim()));

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // 1. Horizontal divider (--- / *** / ___) starts a new event if current block has content
    if (/^(?:---|\*\*\*|___)$/.test(trimmed)) {
      // Look ahead to ensure the next non-empty line isn't just a description sub-section of the same event
      let nextNonEmpty = '';
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j].trim()) {
          nextNonEmpty = lines[j].trim();
          break;
        }
      }
      if (hasSubstantiveContent(current) && nextNonEmpty && !isDescriptionSectionHeading(nextNonEmpty)) {
        flushCurrent();
        continue;
      }
      continue;
    }

    // 2. Top-level or second-level heading (# or ##) that is NOT one of the 5 description sections or a metadata sub-heading
    const isH1OrH2 =
      /^#{1,2}\s+\S/.test(trimmed) &&
      !isDescriptionSectionHeading(trimmed) &&
      !parseStandaloneMetadataHeading(trimmed);
    if (isH1OrH2 && hasSubstantiveContent(current)) {
      // If current block is only a single document-level H1 header (e.g. "# Valencia Events"), drop it as wrapper
      const nonEmptyCurrent = current.filter((l) => l.trim().length > 0);
      if (nonEmptyCurrent.length === 1 && /^#\s+\S/.test(nonEmptyCurrent[0].trim()) && /^##\s+\S/.test(trimmed)) {
        current = [line];
        continue;
      }
      flushCurrent();
      current.push(line);
      continue;
    }

    // 3. Repeated explicit Title field starts a new event if current already has a title or description
    const isExplicitTitleField =
      /^(?:[-*•]\s*)?(?:\*\*|__)?(?:[\p{Extended_Pictographic}\uFE0F\s]*)?(?:Event\s+Title|Title|Titre|Título)\s*(?:\*\*|__)?\s*[:：]\s*\S/iu.test(
        trimmed
      );
    if (
      isExplicitTitleField &&
      hasSubstantiveContent(current) &&
      current.some(
        (l) =>
          /^#{1,2}\s+\S/.test(l.trim()) ||
          /^(?:[-*•]\s*)?(?:\*\*|__)?(?:[\p{Extended_Pictographic}\uFE0F\s]*)?(?:Event\s+Title|Title|Titre|Título|Location|Lieu|Start Date|Date)\s*(?:\*\*|__)?\s*[:：]/iu.test(
            l.trim()
          )
      )
    ) {
      flushCurrent();
      current.push(line);
      continue;
    }

    current.push(line);
  }

  flushCurrent();
  return blocks;
}

function parseSingleEventBlock(block: string, index: number): ParsedMarkdownEvent | null {
  const lines = block.split('\n');

  let title = '';
  let category = '';
  let start_date = '';
  let end_date = '';
  let start_time = '';
  let end_time = '';
  let venue = '';
  let address = '';
  let location = '';
  let image = '';
  let lat = 0;
  let lng = 0;
  let price = '';
  let is_free = true;
  let hasExplicitFreeFlag = false;
  let ticket_url = '';

  const descriptionLines: string[] = [];
  let inDescriptionArea = false;
  let pendingMetadataField: MetadataFieldKind | null = null;

  const applyMetadataValue = (kind: MetadataFieldKind, rawValue: string) => {
    const cleanVal = stripMarkdownDecorators(rawValue);
    if (!cleanVal) return;

    switch (kind) {
      case 'title':
        title = cleanEventTitle(rawValue);
        break;
      case 'category':
        category = normalizeCategoryList(rawValue);
        break;
      case 'start_date': {
        const parsed = parseSingleDate(rawValue);
        if (parsed) start_date = parsed;
        break;
      }
      case 'end_date': {
        if (!/^(?:none|n\/a|null|-|single[\s-]?day|same day)$/i.test(cleanVal)) {
          const parsed = parseSingleDate(rawValue);
          if (parsed) end_date = parsed;
        }
        break;
      }
      case 'date': {
        const range = parseDateRange(rawValue);
        if (range.start && !start_date) start_date = range.start;
        if (range.end && !end_date) end_date = range.end;
        break;
      }
      case 'start_time':
        start_time = normalizeSingleTime(rawValue);
        break;
      case 'end_time':
        if (!/^(?:none|n\/a|null|-)$/i.test(cleanVal)) {
          end_time = normalizeSingleTime(rawValue);
        }
        break;
      case 'time': {
        const range = parseTimeRange(rawValue);
        if (range.start && !start_time) start_time = range.start;
        if (range.end && !end_time) end_time = range.end;
        break;
      }
      case 'location': {
        const inlineInLoc = extractInlineLatLng(rawValue);
        if (inlineInLoc) {
          lat = inlineInLoc.lat;
          lng = inlineInLoc.lng;
        }
        location = stripLeadingEmojis(
          cleanVal.replace(/\s*\(?\s*lat(?:itude)?\s*[:：=].*$/i, '').trim()
        );
        break;
      }
      case 'venue':
        venue = stripLeadingEmojis(cleanVal);
        break;
      case 'address':
        address = stripLeadingEmojis(cleanVal);
        break;
      case 'image': {
        const extractedImg = extractUrlFromText(rawValue);
        if (extractedImg) image = extractedImg;
        break;
      }
      case 'lat': {
        const num = parseCoordinateNumber(rawValue);
        if (num !== null) lat = num;
        break;
      }
      case 'lng': {
        const num = parseCoordinateNumber(rawValue);
        if (num !== null) lng = num;
        break;
      }
      case 'coordinates': {
        const nums = cleanVal.match(/-?\d+(?:[.,]\d+)?/g);
        if (nums && nums.length >= 2) {
          const parsedLat = parseFloat(nums[0].replace(',', '.'));
          const parsedLng = parseFloat(nums[1].replace(',', '.'));
          if (!Number.isNaN(parsedLat) && !Number.isNaN(parsedLng)) {
            lat = parsedLat;
            lng = parsedLng;
          }
        }
        break;
      }
      case 'price':
        price = stripLeadingEmojis(cleanVal);
        if (/free|gratuit|gratis|libre|0\s*€|€\s*0/i.test(price)) {
          is_free = true;
          hasExplicitFreeFlag = true;
        } else if (/\d/.test(price)) {
          is_free = false;
          hasExplicitFreeFlag = true;
        }
        break;
      case 'is_free':
        is_free = /^(?:yes|true|oui|sí|si|1|free|gratuit)$/i.test(cleanVal);
        hasExplicitFreeFlag = true;
        break;
      case 'ticket_url_strict':
      case 'ticket_url_generic': {
        const extractedUrl = extractUrlFromText(rawValue);
        if (extractedUrl) ticket_url = extractedUrl;
        break;
      }
      case 'inline_description':
        inDescriptionArea = true;
        descriptionLines.push('### 📝 Description');
        descriptionLines.push(rawValue);
        break;
    }
  };

  let currentDescriptionSection: DescriptionSectionKey | 'none' = 'none';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      if (inDescriptionArea && !pendingMetadataField) descriptionLines.push('');
      continue;
    }

    // 1. Intercept standalone or inline LAT + LONG pairs (even inside What to expect / Description / any section), unless the line starts with a Location/Venue key
    const isLocationPrefixedLine =
      /^[>\s]*(?:[-•]\s+|\*\s+)?(?:[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D\s]*)?(?:\*\*|__)?(?:location|venue|address|exact address|place|lieu)/iu.test(
        trimmed
      );
    let workingLine = line;
    const inlineCoords = !isLocationPrefixedLine ? extractInlineLatLng(trimmed) : null;
    if (inlineCoords) {
      lat = inlineCoords.lat;
      lng = inlineCoords.lng;
      pendingMetadataField = null;
      if (isCoordinateOnlyLine(trimmed)) {
        continue;
      }
      workingLine = stripInlineCoordinateFragments(line);
      if (!workingLine.trim() || /^[>\s]*[-*•]\s*$/.test(workingLine)) continue;
    }

    // Also catch any standalone coordinate-only line (single LAT or LONG without colon, etc.)
    if (isCoordinateOnlyLine(trimmed)) {
      const singleLat = trimmed.match(/\b(?:lat(?:itud(?:e)?)?)\.?\b[^0-9-]*(-?\d+(?:[.,]\d+)?(?:\s*°?\s*[NS])?)/i);
      const singleLng = trimmed.match(/\b(?:lon(?:g(?:itud(?:e)?)?)?|lng)\.?\b[^0-9-]*(-?\d+(?:[.,]\d+)?(?:\s*°?\s*[EW])?)/i);
      if (singleLat) {
        const parsedLat = parseCoordinateNumber(singleLat[1]);
        if (parsedLat !== null) lat = parsedLat;
      }
      if (singleLng) {
        const parsedLng = parseCoordinateNumber(singleLng[1]);
        if (parsedLng !== null) lng = parsedLng;
      }
      pendingMetadataField = null;
      continue;
    }

    const workingTrimmed = workingLine.trim();

    // 2. Description section headers (Description, What to expect, Perfect for, Good to know, More info) — supports headings, bold, bullets, and inline content!
    const detectedSection = detectDescriptionSectionLine(workingTrimmed);
    if (detectedSection) {
      pendingMetadataField = null;
      inDescriptionArea = true;
      currentDescriptionSection = detectedSection.section;
      descriptionLines.push(CANONICAL_SECTION_HEADERS[detectedSection.section]);
      if (detectedSection.inlineRest) {
        const cleanedInline = stripInlineCoordinateFragments(detectedSection.inlineRest);
        if (cleanedInline && !isCoordinateOnlyLine(cleanedInline)) {
          if (!ticket_url) {
            const maybeUrl = extractUrlFromText(cleanedInline);
            if (maybeUrl && !/\.(?:png|jpe?g|webp|gif|svg)(?:\?|$)/i.test(maybeUrl)) {
              ticket_url = maybeUrl;
            }
          }
          descriptionLines.push(cleanedInline);
        }
      }
      continue;
    }

    // 3. Standalone metadata sub-headings (e.g. "### Venue & Exact Address", "**LAT / LONG**", "**Ticket / Official Website**")
    const standaloneMetaKind = parseStandaloneMetadataHeading(workingTrimmed);
    if (
      standaloneMetaKind &&
      (ALWAYS_STRIP_FROM_ALL_SECTIONS_FIELDS.has(standaloneMetaKind) || currentDescriptionSection !== 'moreInfo')
    ) {
      pendingMetadataField = standaloneMetaKind;
      continue;
    }

    // 4. Key: Value metadata lines
    const kv = parseKeyValueLine(workingTrimmed);
    if (kv) {
      const kind = classifyMetadataKey(kv.rawKey);
      if (kind) {
        const shouldStripInCurrentSection =
          !inDescriptionArea ||
          ALWAYS_STRIP_FROM_ALL_SECTIONS_FIELDS.has(kind) ||
          (currentDescriptionSection !== 'moreInfo' && STRIP_OUTSIDE_MORE_INFO_FIELDS.has(kind));

        if (shouldStripInCurrentSection) {
          if (kv.rawValue) {
            applyMetadataValue(kind, kv.rawValue);
            pendingMetadataField = null;
          } else {
            pendingMetadataField = kind;
          }
          continue;
        }
      }
    }

    // 5. If the previous line was a metadata heading / empty-value metadata label, consume this value line
    if (pendingMetadataField) {
      const currentPending = pendingMetadataField;
      pendingMetadataField = null;
      if (!/^#{1,6}\s+/.test(workingTrimmed)) {
        applyMetadataValue(currentPending, workingTrimmed);
        continue;
      }
    }

    if (inDescriptionArea) {
      // Opportunistically grab ticket URL if not yet found, while keeping normal description text intact
      if (!ticket_url) {
        const maybeUrl = extractUrlFromText(workingTrimmed);
        if (maybeUrl && !/\.(?:png|jpe?g|webp|gif|svg)(?:\?|$)/i.test(maybeUrl)) {
          ticket_url = maybeUrl;
        }
      }
      const cleanedDescLine = stripInlineCoordinateFragments(workingLine);
      if (cleanedDescLine.trim() && !/^[>\s]*[-*•]\s*$/.test(cleanedDescLine)) {
        descriptionLines.push(cleanedDescLine);
      }
      continue;
    }

    // Markdown image line ![alt](url)
    const imgMdMatch = workingTrimmed.match(/^!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/i);
    if (imgMdMatch && imgMdMatch[1]) {
      if (!image) image = imgMdMatch[1].trim();
      continue;
    }

    // Heading line before description -> event title
    if (/^#{1,3}\s+\S/.test(workingTrimmed) && !title) {
      title = cleanEventTitle(workingTrimmed);
      continue;
    }

    // Fallback: if no title yet and line is short plain/bold text without metadata colon
    if (!title && workingTrimmed.length <= 120 && !workingTrimmed.startsWith('http')) {
      title = cleanEventTitle(workingTrimmed);
      continue;
    }

    // Otherwise treat remaining body text as part of description
    const cleanedFallbackLine = stripInlineCoordinateFragments(workingLine);
    if (cleanedFallbackLine.trim() && !/^[>\s]*[-*•]\s*$/.test(cleanedFallbackLine)) {
      descriptionLines.push(cleanedFallbackLine);
    }
  }

  // Combine venue + address if location wasn't directly given
  if (!location) {
    if (venue && address) {
      location = address.toLowerCase().includes(venue.toLowerCase()) ? address : `${venue}, ${address}`;
    } else {
      location = venue || address;
    }
  }

  if (end_date && start_date && isSameDay(start_date, end_date)) {
    end_date = '';
  }

  // Compile canonical 5-section description
  const rawDesc = descriptionLines.join('\n').trim();
  let compiledDescription = '';
  if (rawDesc) {
    const sections = parseDescriptionSections(rawDesc);
    const parts: string[] = [];
    if (sections.fullDescription.trim()) parts.push(`### 📝 Description\n${sections.fullDescription.trim()}`);
    if (sections.expect.trim()) parts.push(`### ✨ What to expect\n${sections.expect.trim()}`);
    if (sections.perfectFor.trim()) parts.push(`### 🎯 Perfect for\n${sections.perfectFor.trim()}`);
    if (sections.goodToKnow.trim()) parts.push(`### 💡 Good to know\n${sections.goodToKnow.trim()}`);
    if (sections.moreInfo.trim()) parts.push(`### 🔗 More info\n${sections.moreInfo.trim()}`);
    compiledDescription = cleanDuplicateEmojis(parts.join('\n\n'));
  }

  // Ignore empty/noise blocks that have neither a real title nor any event metadata
  if (!title && !start_date && !location && !compiledDescription) {
    return null;
  }

  if (!hasExplicitFreeFlag && !price) {
    is_free = true;
  }

  return {
    localId: `md-ev-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    title: title || `Untitled Event ${index + 1}`,
    category: category || 'Community',
    start_date,
    end_date,
    start_time,
    end_time,
    location,
    description: compiledDescription,
    image,
    imageFile: null,
    imagePreview: image,
    lat,
    lng,
    price,
    is_free,
    ticket_url,
    published: false,
    isPublishing: false,
    error: null,
  };
}

function parseMarkdownEvents(rawMarkdown: string): ParsedMarkdownEvent[] {
  const blocks = splitMarkdownIntoEventBlocks(rawMarkdown);
  const results: ParsedMarkdownEvent[] = [];
  blocks.forEach((block, idx) => {
    const parsed = parseSingleEventBlock(block, idx);
    if (parsed) results.push(parsed);
  });
  return results;
}

// ============================================================================
// Admin Component: Markdown Multi-Event Importer & Persistent Drafts Queue
// ============================================================================

export const AdminAiEventSearch: React.FC<AdminAiEventSearchProps> = ({
  setMsg,
  onEditEvent,
  setDiscoveredEventTitle,
}) => {
  const [markdownInput, setMarkdownInput] = useState('');
  const [drafts, setDrafts] = useState<EventDraft[]>([]);
  const [isLoadingDrafts, setIsLoadingDrafts] = useState(true);
  const [isExtracting, setIsExtracting] = useState(false);
  const [deletingDraftId, setDeletingDraftId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);
  const [previewDescIds, setPreviewDescIds] = useState<Record<string, boolean>>({});
  const [copiedTemplate, setCopiedTemplate] = useState(false);

  const loadDrafts = async () => {
    setIsLoadingDrafts(true);
    try {
      const list = await eventService.getEventDrafts();
      setDrafts(list);
    } finally {
      setIsLoadingDrafts(false);
    }
  };

  useEffect(() => {
    loadDrafts();
  }, []);

  const liveDetectedCount = useMemo(() => {
    if (!markdownInput.trim()) return 0;
    return splitMarkdownIntoEventBlocks(markdownInput).length;
  }, [markdownInput]);

  const missingImageCount = useMemo(
    () => drafts.filter((d) => !d.image || !d.image.trim()).length,
    [drafts]
  );

  const handleExtractToDrafts = async (inputOverride?: string) => {
    const source = inputOverride !== undefined ? inputOverride : markdownInput;
    if (!source.trim()) {
      setMsg?.({ type: 'error', text: 'Collez d’abord votre sélection Markdown.' });
      return;
    }
    const parsedItems = parseMarkdownEvents(source);
    if (parsedItems.length === 0) {
      setMsg?.({
        type: 'error',
        text: 'Aucun événement valide détecté dans ce Markdown. Vérifiez le format ou testez avec l’exemple.',
      });
      return;
    }

    setIsExtracting(true);
    try {
      const saved = await eventService.saveEventDrafts(
        parsedItems.map((ev) => ({
          title: ev.title,
          start_date: ev.start_date,
          end_date: ev.end_date || null,
          start_time: ev.start_time,
          end_time: ev.end_time || null,
          location: ev.location,
          category: ev.category,
          image: ev.image,
          description: ev.description,
          coordinates: ev.lat && ev.lng ? { lat: ev.lat, lng: ev.lng } : undefined,
          ticket_url: ev.ticket_url || null,
          price: ev.price || null,
          is_free: ev.is_free,
          sources: ev.ticket_url ? [{ title: 'Official Link', url: ev.ticket_url }] : [],
          published_to_events: false,
        }))
      );

      setDrafts((prev) => {
        const newIds = new Set(saved.map((d) => d.id));
        return [...saved, ...prev.filter((d) => !newIds.has(d.id))];
      });
      setMarkdownInput('');
      setConfirmClearAll(false);
      setMsg?.({
        type: 'success',
        text: `${saved.length} événement${saved.length > 1 ? 's' : ''} sauvegardé${saved.length > 1 ? 's' : ''} en brouillon en attente de validation.`,
      });
    } catch (err: any) {
      setMsg?.({
        type: 'error',
        text: err?.message || 'Impossible de sauvegarder les brouillons.',
      });
    } finally {
      setIsExtracting(false);
    }
  };

  const handleCopyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(EXAMPLE_MARKDOWN);
      setCopiedTemplate(true);
      setTimeout(() => setCopiedTemplate(false), 2000);
      setMsg?.({ type: 'success', text: 'Modèle Markdown copié dans le presse-papiers.' });
    } catch {
      setMsg?.({ type: 'error', text: 'Impossible de copier le modèle automatiquement.' });
    }
  };

  const handleLoadExample = () => {
    setMarkdownInput(EXAMPLE_MARKDOWN);
  };

  const handleOpenDraftEditor = (draft: EventDraft) => {
    if (!onEditEvent) return;
    let recoveredCoords = draft.coordinates;
    if ((!recoveredCoords || (!recoveredCoords.lat && !recoveredCoords.lng)) && draft.description) {
      let foundLat: number | null = null;
      let foundLng: number | null = null;
      for (const rawLine of draft.description.split('\n')) {
        const trimmedLine = rawLine.trim();
        if (!trimmedLine) continue;
        const pair = extractInlineLatLng(trimmedLine);
        if (pair) {
          recoveredCoords = pair;
          break;
        }
        if (isCoordinateOnlyLine(trimmedLine)) {
          const singleLat = trimmedLine.match(/\b(?:lat(?:itud(?:e)?)?)\.?\b[^0-9-]*(-?\d+(?:[.,]\d+)?(?:\s*°?\s*[NS])?)/i);
          const singleLng = trimmedLine.match(/\b(?:lon(?:g(?:itud(?:e)?)?)?|lng)\.?\b[^0-9-]*(-?\d+(?:[.,]\d+)?(?:\s*°?\s*[EW])?)/i);
          if (singleLat) {
            const v = parseCoordinateNumber(singleLat[1]);
            if (v !== null) foundLat = v;
          }
          if (singleLng) {
            const v = parseCoordinateNumber(singleLng[1]);
            if (v !== null) foundLng = v;
          }
        }
      }
      if ((!recoveredCoords || (!recoveredCoords.lat && !recoveredCoords.lng)) && foundLat !== null && foundLng !== null) {
        recoveredCoords = { lat: foundLat, lng: foundLng };
      }
    }

    setDiscoveredEventTitle?.(draft.title);
    onEditEvent({
      id: draft.id,
      title: draft.title,
      start_date: draft.start_date,
      end_date: draft.end_date || null,
      date: draft.start_date,
      start_time: draft.start_time || '',
      end_time: draft.end_time || null,
      time: draft.start_time || '',
      location: draft.location,
      category: draft.category,
      image: draft.image || '',
      description: draft.description,
      coordinates: recoveredCoords,
      price: draft.price || null,
      is_free: draft.is_free !== undefined ? draft.is_free : true,
      ticket_url: draft.ticket_url || draft.sources?.[0]?.url || null,
      sources:
        draft.sources && draft.sources.length > 0
          ? draft.sources
          : draft.ticket_url
            ? [{ title: 'Official Link', url: draft.ticket_url }]
            : [],
      published_to_events: false,
      created_at: draft.created_at,
    });
  };

  const handleDeleteDraft = async (draft: EventDraft) => {
    setDeletingDraftId(draft.id);
    try {
      await eventService.deleteEventDraft(draft.id, draft.title);
      setDrafts((prev) => prev.filter((d) => d.id !== draft.id));
      setMsg?.({ type: 'success', text: `Brouillon "${draft.title}" supprimé.` });
    } catch (err: any) {
      setMsg?.({ type: 'error', text: err?.message || 'Erreur lors de la suppression du brouillon.' });
    } finally {
      setDeletingDraftId(null);
    }
  };

  const handleClearAllDrafts = async () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      return;
    }
    setIsClearingAll(true);
    try {
      for (const draft of drafts) {
        await eventService.deleteEventDraft(draft.id, draft.title);
      }
      setDrafts([]);
      setConfirmClearAll(false);
      setMsg?.({ type: 'success', text: 'Tous les brouillons ont été supprimés.' });
    } catch (err: any) {
      setMsg?.({ type: 'error', text: err?.message || 'Erreur lors de la suppression des brouillons.' });
    } finally {
      setIsClearingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Markdown Paste Box */}
      <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-xs p-5 sm:p-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-2xl bg-brand-blue/10 text-brand-blue flex items-center justify-center shrink-0">
                <FileText className="w-4.5 h-4.5" />
              </div>
              <div>
                <h3 className="text-lg sm:text-xl font-bold font-display text-brand-navy tracking-tight">
                  Import Events from Markdown
                </h3>
                <p className="text-xs text-slate-500">
                  Collez votre sélection Markdown (un ou plusieurs événements séparés par <code className="px-1 py-0.5 bg-slate-100 rounded text-[11px] font-mono">---</code> ou <code className="px-1 py-0.5 bg-slate-100 rounded text-[11px] font-mono">##</code>). Ils sont sauvegardés en brouillons en attente de validation.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={handleCopyTemplate}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {copiedTemplate ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedTemplate ? 'Copié' : 'Copier le modèle'}</span>
            </button>
            <button
              type="button"
              onClick={handleLoadExample}
              className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Charger un exemple</span>
            </button>
          </div>
        </div>

        <div className="relative">
          <textarea
            rows={9}
            value={markdownInput}
            onChange={(e) => setMarkdownInput(e.target.value)}
            placeholder={`## Nom de l'événement\n- **Category:** Music, Outdoor\n- **Start Date:** 2026-12-20\n- **End Date:** 2026-12-20\n- **Start Time:** 19:30\n- **End Time:** 22:30\n- **Venue & Exact Address:** Palau de les Arts, Valencia\n- **LAT:** 39.4581\n- **LONG:** -0.3558\n- **Ticket / Official Website:** https://...\n\n### 📝 Description\n...\n\n### ✨ What to expect\n- ...\n\n### 🎯 Perfect for\n- ...\n\n### 💡 Good to know\n- ...\n\n### 🔗 More info\n- ...\n\n---\n\n## Deuxième événement...`}
            className="w-full p-4 rounded-2xl bg-slate-50/80 focus:bg-white border border-slate-200 focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 text-xs sm:text-[13px] font-mono text-slate-800 leading-relaxed outline-none transition-all resize-y"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="text-xs font-medium text-slate-500 flex items-center gap-2">
            {liveDetectedCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {liveDetectedCount} événement{liveDetectedCount > 1 ? 's' : ''} détecté{liveDetectedCount > 1 ? 's' : ''} dans le texte
              </span>
            ) : (
              <span>
                Les événements extraits restent sauvegardés en brouillons jusqu&apos;à validation ou suppression.
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {markdownInput.trim() && (
              <button
                type="button"
                onClick={() => setMarkdownInput('')}
                disabled={isExtracting}
                className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-600 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Effacer le texte
              </button>
            )}
            <button
              type="button"
              onClick={() => handleExtractToDrafts()}
              disabled={!markdownInput.trim() || isExtracting}
              className="px-5 py-2.5 rounded-xl bg-brand-blue hover:bg-brand-blue/90 disabled:opacity-45 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sauvegarde...</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Extraire en brouillons</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* 2. Persistent Drafts Queue (Awaiting Validation) */}
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-sm font-bold font-display text-brand-navy">
              Brouillons en attente de validation
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold">
              {drafts.length}
            </span>
            {missingImageCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                {missingImageCount} sans image
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadDrafts}
              disabled={isLoadingDrafts || isClearingAll}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-600 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              title="Actualiser les brouillons"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', isLoadingDrafts && 'animate-spin')} />
              <span>Actualiser</span>
            </button>

            {drafts.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllDrafts}
                disabled={isClearingAll}
                className={cn(
                  'px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50',
                  confirmClearAll
                    ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                    : 'bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200'
                )}
              >
                {isClearingAll ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{confirmClearAll ? 'Confirmer la suppression' : 'Tout supprimer'}</span>
              </button>
            )}
          </div>
        </div>

        {isLoadingDrafts ? (
          <div className="bg-white rounded-[26px] border border-slate-200/80 p-10 flex items-center justify-center gap-2.5 text-slate-500 text-sm">
            <Loader2 className="w-4 h-4 animate-spin text-brand-blue" />
            <span>Chargement des brouillons...</span>
          </div>
        ) : drafts.length === 0 ? (
          <div className="bg-white rounded-[26px] border border-dashed border-slate-200 p-8 sm:p-10 text-center space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <FileText className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-slate-700">Aucun brouillon en attente</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Collez votre sélection Markdown ci-dessus puis cliquez sur « Extraire en brouillons » pour préparer vos fiches événements avant validation.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {drafts.map((draft) => {
              const showDescPreview = Boolean(previewDescIds[draft.id]);
              const hasImage = Boolean(draft.image && draft.image.trim());
              const isDeleting = deletingDraftId === draft.id;

              return (
                <div
                  key={draft.id}
                  className="bg-white rounded-[26px] border border-slate-200/85 hover:border-brand-blue/35 shadow-2xs overflow-hidden transition-all"
                >
                  <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-stretch">
                    {/* Left: Cover Thumbnail (clicks straight into exact Add Event editor) */}
                    <button
                      type="button"
                      onClick={() => handleOpenDraftEditor(draft)}
                      className={cn(
                        'md:col-span-3 relative min-h-[150px] md:min-h-[168px] rounded-2xl overflow-hidden border-2 flex items-center justify-center group transition-all cursor-pointer text-left',
                        hasImage
                          ? 'border-slate-200 bg-slate-100'
                          : 'border-dashed border-amber-300/90 bg-amber-50/40 hover:bg-amber-50/80'
                      )}
                      title="Ouvrir dans l'éditeur pour ajouter ou modifier l'image"
                    >
                      {hasImage ? (
                        <>
                          <img
                            src={draft.image}
                            alt={draft.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-0 bg-slate-950/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <span className="px-3 py-1.5 rounded-xl bg-white text-slate-900 text-xs font-bold shadow-sm">
                              Éditer la fiche
                            </span>
                          </div>
                        </>
                      ) : (
                        <div className="text-center p-4 space-y-1.5">
                          <div className="w-10 h-10 rounded-xl bg-white border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-2xs">
                            <ImageIcon className="w-5 h-5" />
                          </div>
                          <p className="text-xs font-bold text-slate-700">Image à ajouter</p>
                          <p className="text-[11px] text-slate-500">Cliquez pour éditer</p>
                        </div>
                      )}
                    </button>

                    {/* Right: Draft Summary + Edit (exact Add Event page) & Delete */}
                    <div className="md:col-span-9 flex flex-col justify-between gap-3.5">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-extrabold uppercase tracking-wider">
                                Brouillon en attente
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                                {getCategoryWithEmoji((draft.category || 'Community').split(',')[0])}
                              </span>
                              {draft.category && draft.category.includes(',') && (
                                <span className="text-[11px] font-medium text-slate-500">
                                  +{draft.category.split(',').length - 1}
                                </span>
                              )}
                            </div>
                            <h4 className="text-base sm:text-lg font-bold font-display text-brand-navy leading-snug">
                              {draft.title || 'Untitled Event'}
                            </h4>
                          </div>

                          <button
                            type="button"
                            disabled={isDeleting || isClearingAll}
                            onClick={() => handleDeleteDraft(draft)}
                            className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                            title="Supprimer ce brouillon"
                          >
                            {isDeleting ? (
                              <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        {/* Metadata Summary */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50/80 rounded-2xl p-3 border border-slate-200/70">
                          <div className="flex items-center gap-2 min-w-0">
                            <Calendar className="w-3.5 h-3.5 text-brand-blue shrink-0" />
                            <span className="truncate font-medium text-slate-800">
                              {draft.start_date || <span className="text-rose-600">Date manquante</span>}
                              {draft.end_date ? ` → ${draft.end_date}` : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 min-w-0">
                            <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span className="truncate">
                              {draft.start_time
                                ? `${draft.start_time}${draft.end_time ? ` – ${draft.end_time}` : ''}`
                                : 'Horaire non précisé'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 min-w-0 sm:col-span-2">
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span className="truncate font-medium text-slate-800">
                              {draft.location || <span className="text-rose-600">Lieu manquant</span>}
                            </span>
                            {draft.coordinates?.lat && draft.coordinates?.lng ? (
                              <span className="ml-auto shrink-0 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-mono text-slate-500">
                                {Number(draft.coordinates.lat).toFixed(4)}, {Number(draft.coordinates.lng).toFixed(4)}
                              </span>
                            ) : null}
                          </div>
                          {(draft.price || draft.ticket_url) && (
                            <div className="flex items-center gap-3 min-w-0 sm:col-span-2 pt-1 border-t border-slate-200/60">
                              {draft.price && (
                                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                                  <Tag className="w-3 h-3 text-emerald-600" />
                                  {draft.price}
                                </span>
                              )}
                              {draft.ticket_url && safeExternalHref(draft.ticket_url) && (
                                <a
                                  href={safeExternalHref(draft.ticket_url)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-brand-blue hover:underline font-semibold truncate"
                                >
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{draft.ticket_url}</span>
                                </a>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Rendered Description Preview */}
                        {showDescPreview && draft.description && (
                          <div className="pt-1">
                            <SimpleMarkdown>{draft.description}</SimpleMarkdown>
                          </div>
                        )}
                      </div>

                      {/* Card Footer Actions */}
                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          {draft.description && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDescIds((prev) => ({
                                  ...prev,
                                  [draft.id]: !prev[draft.id],
                                }))
                              }
                              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{showDescPreview ? 'Masquer l’aperçu' : 'Aperçu'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isDeleting || isClearingAll}
                            onClick={() => handleDeleteDraft(draft)}
                            className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Supprimer</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenDraftEditor(draft)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Éditer &amp; Valider</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
