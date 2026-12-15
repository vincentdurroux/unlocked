import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Bell, 
  CheckCheck, 
  Trash2, 
  X, 
  Sparkles, 
  Calendar, 
  BookOpen, 
  ThumbsUp, 
  Megaphone, 
  Gift, 
  ShieldCheck, 
  Star,
  ChevronDown,
  User,
  UserPlus,
  ArrowRight,
  ExternalLink,
  MessageCircle,
  ShoppingBag,
  Info,
  Sun,
  Briefcase
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { formatName } from '../lib/utils';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface InAppNotification {
  id: string | number;
  title?: string;
  content?: string;
  message?: string;
  notes?: string;
  type?: string;
  icon?: string;
  cta_type?: string;
  cta_link?: string;
  created_at?: string;
  updated_at?: string;
  is_read?: boolean;
  user_email?: string;
  pro_category?: string;
  pro_name?: string;
  target_id?: string;
  target_user_id?: string | null;
}

export const NOTIFICATION_ICONS_CONFIG = [
  { 
    id: 'event', 
    label: 'Events & Meetups', 
    category: 'Events',
    icon: Calendar, 
    bgColor: 'bg-orange-50', 
    textColor: 'text-orange-600',
    borderColor: 'border-orange-200'
  },
  { 
    id: 'weekend', 
    label: 'Weekend Highlights', 
    category: 'Weekend',
    icon: Sun, 
    bgColor: 'bg-amber-50', 
    textColor: 'text-orange-600',
    borderColor: 'border-amber-200'
  },
  { 
    id: 'guide', 
    label: 'Guides & Legal', 
    category: 'Guides',
    icon: BookOpen, 
    bgColor: 'bg-emerald-50', 
    textColor: 'text-emerald-600',
    borderColor: 'border-emerald-200'
  },
  { 
    id: 'pro', 
    label: 'Recommended Pro', 
    category: 'Pros',
    icon: Briefcase, 
    bgColor: 'bg-blue-50', 
    textColor: 'text-blue-600',
    borderColor: 'border-blue-200'
  },
  { 
    id: 'recommendation', 
    label: 'Member Recommendation', 
    category: 'Recommendations',
    icon: ThumbsUp, 
    bgColor: 'bg-rose-50', 
    textColor: 'text-rose-600',
    borderColor: 'border-rose-200'
  },
  { 
    id: 'megaphone', 
    label: 'Announcements', 
    category: 'General',
    icon: Megaphone, 
    bgColor: 'bg-sky-50', 
    textColor: 'text-sky-600',
    borderColor: 'border-sky-200'
  },
  { 
    id: 'star', 
    label: 'Top Pro & Featured', 
    category: 'Recommendations',
    icon: Star, 
    bgColor: 'bg-blue-50', 
    textColor: 'text-blue-600',
    borderColor: 'border-blue-200'
  },
  { 
    id: 'gift', 
    label: 'Offers & Perks', 
    category: 'Promotions',
    icon: Gift, 
    bgColor: 'bg-pink-50', 
    textColor: 'text-pink-600',
    borderColor: 'border-pink-200'
  },
  { 
    id: 'shield', 
    label: 'Verified & Security', 
    category: 'Trust',
    icon: ShieldCheck, 
    bgColor: 'bg-teal-50', 
    textColor: 'text-teal-600',
    borderColor: 'border-teal-200'
  },
  { 
    id: 'sparkles', 
    label: 'New Updates', 
    category: 'Updates',
    icon: Sparkles, 
    bgColor: 'bg-sky-50', 
    textColor: 'text-sky-600',
    borderColor: 'border-sky-200'
  },
  {
    id: 'chat',
    label: 'Messages',
    category: 'Messages',
    icon: MessageCircle,
    bgColor: 'bg-indigo-50',
    textColor: 'text-indigo-600',
    borderColor: 'border-indigo-200'
  },
  {
    id: 'marketplace',
    label: 'Classifieds',
    category: 'Marketplace',
    icon: ShoppingBag,
    bgColor: 'bg-purple-50',
    textColor: 'text-purple-600',
    borderColor: 'border-purple-200'
  }
];

export function getInAppNotificationIconData(iconId?: string, type?: string) {
  if (type === 'weekend') {
    return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'weekend')!;
  }
  if (type === 'pro') {
    return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'pro')!;
  }
  if (iconId) {
    const found = NOTIFICATION_ICONS_CONFIG.find(item => item.id === iconId);
    if (found) return found;
  }
  if (type === 'recommendation' || type === 'recommendation_request') {
    return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'recommendation')!;
  }
  if (type === 'event') {
    return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'event')!;
  }
  if (type === 'guide' || type === 'article') {
    return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'guide')!;
  }
  if (type === 'chat' || type === 'message') {
    return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'chat')!;
  }
  if (type === 'marketplace' || type === 'ad') {
    return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'marketplace')!;
  }
  return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'megaphone')!;
}

export function resolveInAppNotificationIconData(item?: InAppNotification | null) {
  if (!item) return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'megaphone')!;
  if (isWeekendNotification(item)) {
    return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'weekend')!;
  }
  if (isProNotification(item)) {
    return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'pro')!;
  }
  if (isRecommendProNotification(item)) {
    return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'recommendation')!;
  }
  if (isEventNotification(item)) {
    return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'event')!;
  }
  if (isGuideNotification(item)) {
    return NOTIFICATION_ICONS_CONFIG.find(i => i.id === 'guide')!;
  }
  return getInAppNotificationIconData(item.icon, item.type);
}


export function cleanIdHelper(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const decoded = decodeURIComponent(String(raw)).trim();
  const uuidMatch = decoded.match(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/);
  if (uuidMatch) return uuidMatch[0];
  // Preserve full article/event/pro IDs such as "art-1741234567890", "h-1", "p-2", "hc-1", etc.
  // Only strip trailing query/hash/whitespace noise from share links
  const token = decoded.split(/[\s\r\n&#?]+/)[0];
  return token || undefined;
}

export function stripLeadingEmojisAndSymbols(text?: string | null): string {
  if (!text) return '';
  return String(text)
    .replace(/^[\s\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}🎉🔥📅🚨✨🌴📖🌟📲🔔💬🛍️💼]+/gu, '')
    .trim();
}

export function isProNotification(item?: InAppNotification | null): boolean {
  if (!item) return false;
  if (item.type === 'chat' || String(item.id).startsWith('chat-')) return false;
  if (item.type === 'recommendation_request' || item.type === 'recommendation') return false;
  if (item.type === 'event' || item.type === 'weekend' || item.type === 'guide' || item.type === 'article' || item.cta_type === 'event' || item.cta_type === 'weekend' || item.cta_type === 'guide' || item.cta_type === 'article' || item.icon === 'event' || item.icon === 'guide') return false;
  if (item.type === 'pro' || item.cta_type === 'pro') return true;
  if (item.icon === 'star' && (item.target_id || (item.cta_link && item.cta_link.includes('proId=')))) return true;
  if (item.cta_link && (item.cta_link.includes('proId=') || item.cta_link.includes('#directory') || item.cta_link.includes('#explore') || item.cta_link.includes('/pro/'))) return true;
  if (item.target_id && String(item.target_id).toLowerCase().startsWith('pro-')) return true;
  
  const text = `${item.title || ''} ${item.content || ''} ${item.notes || ''} ${item.message || ''}`.toLowerCase();
  if (
    (text.includes('pro:') || text.includes('top pro') || text.includes('nouveau pro') || text.includes('new pro')) && 
    item.target_id
  ) {
    return true;
  }
  return false;
}

export function extractProIdFromNotification(item?: InAppNotification | null): string | undefined {
  if (!item) return undefined;
  if (item.target_id) {
    const str = String(item.target_id).trim();
    if (str && !str.startsWith('push_log_')) {
      return cleanIdHelper(str) || str;
    }
  }
  if (item.cta_link) {
    const match = item.cta_link.match(/[?&]proId=([^&#]+)/) || item.cta_link.match(/\/pro\/([^/?#]+)/);
    if (match && match[1]) {
      return cleanIdHelper(match[1]) || match[1];
    }
  }
  if (item.pro_name && !item.pro_name.toLowerCase().includes('member') && !item.pro_name.toLowerCase().includes('community')) {
    return item.pro_name.trim();
  }
  if (item.title) {
    const cleanTitle = stripLeadingEmojisAndSymbols(item.title);
    const lower = cleanTitle.toLowerCase();
    if (cleanTitle && !['announcement', 'notification', 'new recommended pro', 'new pro request', 'community notice', 'mycityunlocked pros', 'mycityunlocked'].includes(lower)) {
      return cleanTitle;
    }
  }
  return undefined;
}

export function isWeekendNotification(item?: InAppNotification | null): boolean {
  if (!item) return false;
  if (item.type === 'chat' || String(item.id).startsWith('chat-')) return false;
  if (item.type === 'weekend' || item.cta_type === 'weekend' || item.icon === 'weekend') return true;
  if (item.cta_link && (item.cta_link.includes('weekend-events') || item.cta_link.includes('focus=weekend'))) return true;
  if (item.target_id && String(item.target_id).toLowerCase().startsWith('weekend')) return true;

  const text = `${item.title || ''} ${item.content || ''} ${item.notes || ''} ${item.message || ''}`.toLowerCase();
  const hasSpecificEventId = Boolean(
    (item.target_id && !String(item.target_id).startsWith('push_log_') && !String(item.target_id).toLowerCase().startsWith('weekend')) ||
    (item.cta_link && item.cta_link.includes('eventId='))
  );
  if (
    !hasSpecificEventId &&
    (text.includes('weekend highlight') ||
      text.includes('week-end highlight') ||
      text.includes('week end highlight') ||
      text.includes('mycityunlocked weekend') ||
      text.includes('for the weekend') ||
      text.includes('this weekend') ||
      text.includes('weekend spotlight') ||
      text.includes('weekend plans') ||
      text.includes('events to check out') ||
      text.includes('plans to check out'))
  ) {
    return true;
  }
  return false;
}

export function isEventNotification(item?: InAppNotification | null): boolean {
  if (!item) return false;
  if (item.type === 'chat' || String(item.id).startsWith('chat-')) return false;
  if (isWeekendNotification(item)) return false;
  if (item.type === 'guide' || item.type === 'article' || item.type === 'pro' || item.cta_type === 'guide' || item.cta_type === 'article' || item.cta_type === 'pro' || item.icon === 'guide' || item.icon === 'star') return false;
  if (item.icon && ['gift', 'marketplace', 'shield', 'chat', 'recommendation', 'sparkles'].includes(item.icon) && item.type !== 'event' && item.cta_type !== 'event' && !(item.cta_link && (item.cta_link.includes('event') || item.cta_link.includes('eventId=')))) return false;
  if (item.cta_link && (item.cta_link.includes('guideId=') || item.cta_link.includes('#guides') || item.cta_link.includes('proId='))) return false;
  if (item.type === 'event' || item.icon === 'event' || item.cta_type === 'event') return true;
  if (item.cta_link && (item.cta_link.includes('event') || item.cta_link.includes('eventId='))) return true;
  if (item.target_id && (String(item.target_id).toLowerCase().startsWith('evt-') || String(item.target_id).toLowerCase().startsWith('event-'))) return true;

  const text = `${item.title || ''} ${item.content || ''} ${item.notes || ''} ${item.message || ''}`.toLowerCase();
  if (text.includes('event') || text.includes('meetup') || text.includes('concert') || text.includes('festival') || text.includes('soirée') || text.includes('fête')) {
    return true;
  }
  return false;
}

export function extractEventIdFromNotification(item?: InAppNotification | null): string | undefined {
  if (!item) return undefined;
  if (item.target_id) {
    const str = String(item.target_id).trim();
    if (str && !str.startsWith('push_log_')) {
      return cleanIdHelper(str) || str;
    }
  }
  if (item.cta_link) {
    const match = item.cta_link.match(/[?&]eventId=([^&#]+)/) || item.cta_link.match(/\/events\/([^/?#]+)/);
    if (match && match[1]) {
      return cleanIdHelper(match[1]) || match[1];
    }
  }
  if (item.title) {
    const cleanTitle = stripLeadingEmojisAndSymbols(item.title);
    const lower = cleanTitle.toLowerCase();
    if (cleanTitle && !['announcement', 'notification', 'new event', 'weekend highlights', 'community notice', 'mycityunlocked events', 'mycityunlocked weekend', 'mycityunlocked'].includes(lower) && !lower.startsWith('valencia weekend')) {
      return cleanTitle;
    }
  }
  return undefined;
}

export function isRecommendProNotification(item?: InAppNotification | null): boolean {
  if (!item) return false;
  if (item.type === 'chat' || String(item.id).startsWith('chat-')) return false;
  if (isProNotification(item) || isWeekendNotification(item) || isEventNotification(item) || isGuideNotification(item)) return false;
  if (item.type === 'recommendation_request' || item.type === 'recommendation') return true;
  if (item.cta_type === 'recommend_pro') return true;
  if (item.icon === 'recommendation') return true;
  
  const text = `${item.title || ''} ${item.content || ''} ${item.notes || ''} ${item.message || ''}`.toLowerCase();
  if (
    text.includes('recommend a pro') || 
    text.includes('recommend pro') || 
    text.includes('recommander un pro') || 
    text.includes('recommandation pro') || 
    text.includes('pro recommendation') || 
    text.includes('looking for a pro') || 
    text.includes('looking for a professional') ||
    text.includes('recherche un pro') ||
    text.includes('recommendation request')
  ) {
    return true;
  }
  return false;
}

export function isGuideNotification(item?: InAppNotification | null): boolean {
  if (!item) return false;
  if (item.type === 'chat' || String(item.id).startsWith('chat-')) return false;
  if (isWeekendNotification(item)) return false;
  if (item.type === 'event' || item.type === 'weekend' || item.type === 'pro' || item.cta_type === 'event' || item.cta_type === 'weekend' || item.cta_type === 'pro' || item.icon === 'event' || item.icon === 'star') return false;
  if (item.icon && ['gift', 'marketplace', 'shield', 'chat', 'recommendation', 'sparkles'].includes(item.icon) && item.type !== 'guide' && item.type !== 'article' && item.cta_type !== 'guide' && item.cta_type !== 'article' && !(item.cta_link && (item.cta_link.includes('guide') || item.cta_link.includes('guideId=')))) return false;
  if (item.cta_link && (item.cta_link.includes('eventId=') || item.cta_link.includes('#events') || item.cta_link.includes('proId='))) return false;
  if (item.type === 'guide' || item.type === 'article' || item.icon === 'guide' || item.cta_type === 'guide' || item.cta_type === 'article') return true;
  if (item.cta_link && (item.cta_link.includes('guide') || item.cta_link.includes('guides') || item.cta_link.includes('guideId='))) return true;
  if (item.target_id && (String(item.target_id).toLowerCase().startsWith('guide-') || String(item.target_id).toLowerCase().startsWith('art-') || String(item.target_id).toLowerCase().startsWith('article-'))) return true;

  const text = `${item.title || ''} ${item.content || ''} ${item.notes || ''} ${item.message || ''}`.toLowerCase();
  if (
    text.includes('guide') || 
    text.includes('nie') || 
    text.includes('empadronamiento') || 
    text.includes('padrón') || 
    text.includes('padron') ||
    text.includes('expat guide') || 
    text.includes('valencia guide') || 
    text.includes('settle into')
  ) {
    return true;
  }
  return false;
}

export function extractGuideIdFromNotification(item?: InAppNotification | null): string | undefined {
  if (!item) return undefined;
  if (item.target_id) {
    const str = String(item.target_id).trim();
    if (str && !str.startsWith('push_log_')) {
      return cleanIdHelper(str) || str;
    }
  }
  if (item.cta_link) {
    const match = item.cta_link.match(/[?&]guideId=([^&#]+)/) || item.cta_link.match(/\/guides\/([^/?#]+)/);
    if (match && match[1]) {
      return cleanIdHelper(match[1]) || match[1];
    }
  }

  // Fallback to cleaned notification title so GuidesView can match the exact article title
  if (item.title) {
    const cleanTitle = stripLeadingEmojisAndSymbols(item.title);
    const lower = cleanTitle.toLowerCase();
    if (cleanTitle && !['announcement', 'notification', 'new guide', 'community notice', 'mycityunlocked guides', 'mycityunlocked'].includes(lower)) {
      return cleanTitle;
    }
  }

  const textToScan = `${item.title || ''} ${item.content || ''} ${item.notes || ''} ${item.message || ''}`.toLowerCase();
  
  if (textToScan.includes('empadronamiento') || textToScan.includes('padrón') || textToScan.includes('padron')) return 'p-1';
  if (textToScan.includes('nie') || textToScan.includes('foreigner identity') || textToScan.includes('tie')) return 'p-2';
  if (textToScan.includes('where should you live') || textToScan.includes('ruzafa') || textToScan.includes('cabanyal')) return 'h-1';
  if (textToScan.includes('renting in valencia') || textToScan.includes('fianza')) return 'h-2';
  if (textToScan.includes('setting up your new home') || textToScan.includes('fiber') || textToScan.includes('utilities')) return 'h-3';
  if (textToScan.includes('opening a spanish bank')) return 'b-1';
  if (textToScan.includes('bizum') || textToScan.includes('understanding spanish banking')) return 'b-2';
  if (textToScan.includes('managing your money') || textToScan.includes('beckham')) return 'b-3';
  if (textToScan.includes('choosing a school')) return 's-1';
  if (textToScan.includes('public, private or international')) return 's-2';
  if (textToScan.includes('school admissions')) return 's-3';
  if (textToScan.includes('healthcare in spain')) return 'hc-1';
  if (textToScan.includes('public vs private healthcare')) return 'hc-2';
  if (textToScan.includes('finding a doctor') || textToScan.includes('sip card')) return 'hc-3';
  if (textToScan.includes('getting around valencia')) return 't-1';
  if (textToScan.includes('valenbisi')) return 't-2';
  if (textToScan.includes('driving in spain')) return 't-3';
  if (textToScan.includes('moving to spain with a pet')) return 'pt-1';
  if (textToScan.includes('dog-friendly valencia')) return 'pt-2';
  if (textToScan.includes('finding a vet')) return 'pt-3';

  return undefined;
}

export function formatNotificationTime(dateString?: string): string {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHours = Math.floor(diffMin / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSec < 45) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

interface InAppNotificationCenterProps {
  isOpen: boolean;
  onClose: () => void;
  announcements: InAppNotification[];
  readIds: string[];
  dismissedIds?: string[];
  currentUser?: any;
  isGuest?: boolean;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead?: () => void;
  onDismissNotification?: (id: string) => void;
  onClearAll?: () => void;
  onNavigate?: (view: any, params?: any) => void;
  onAddPro?: () => void;
  onOpenBiometricSetup?: () => void;
  onSelectNotification?: (item: InAppNotification) => void;
}

export function InAppNotificationCenter({
  isOpen,
  onClose,
  announcements,
  readIds,
  dismissedIds = [],
  currentUser,
  isGuest = false,
  onMarkAsRead,
  onMarkAllAsRead,
  onDismissNotification,
  onClearAll,
  onNavigate,
  onAddPro,
  onOpenBiometricSetup,
  onSelectNotification
}: InAppNotificationCenterProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [showOlder, setShowOlder] = useState(false);

  const isUserNotSignedIn = !currentUser || isGuest;

  // Filter out dismissed notifications, strictly empty for guests, and respect member-targeted notifications
  const activeNotifications = useMemo(() => {
    if (isUserNotSignedIn) return [];

    return (announcements || []).filter(item => {
      if (!item || dismissedIds.includes(String(item.id))) return false;
      if (item.target_user_id && String(item.target_user_id) !== String(currentUser?.id)) {
        return false;
      }
      return true;
    });
  }, [announcements, dismissedIds, isUserNotSignedIn, currentUser?.id]);

  // Determine unread status per item
  const isItemUnread = (item: InAppNotification) => {
    // For chat notifications, recent unread messages take priority
    if (item.type === 'chat' || String(item.id).startsWith('chat-')) {
      return item.is_read === false;
    }
    const isLocallyRead = readIds.includes(String(item.id));
    if (isLocallyRead) return false;
    if (item.is_read === true) return false;
    return true;
  };

  const unreadList = useMemo(() => {
    return activeNotifications.filter(isItemUnread);
  }, [activeNotifications, readIds]);

  const filteredList = filter === 'unread' ? unreadList : activeNotifications;
  const displayedList = showOlder ? filteredList : filteredList.slice(0, 20);

  const isIOS = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isNativeApp = typeof window !== 'undefined' && (
    Boolean((window as any).webkit?.messageHandlers) ||
    Boolean((window as any).Capacitor) ||
    Boolean((window as any).cordova) ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true
  );

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        className="fixed inset-0 z-40 bg-slate-900/25 cursor-default" 
        onClick={onClose} 
      />

      {/* Main Notification Popover */}
      <motion.div
        role="dialog"
        aria-modal="true"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.15, ease: "easeOut" }}
        className="absolute top-full right-0 mt-3 w-[calc(100vw-32px)] sm:w-[480px] bg-white rounded-3xl shadow-2xl z-50 border border-slate-100 flex flex-col overflow-hidden max-h-[85vh] modal-container [font-variant-numeric:lining-nums_proportional-nums]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Caret Arrow pointing to the Bell */}
        <div className="absolute -top-2 right-6 w-4 h-4 bg-white rotate-45 border-t border-l border-slate-100 z-20" />

        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100/80 flex items-center justify-between bg-white rounded-t-3xl z-10 gap-2">
          <div className="flex items-center gap-2.5">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Notifications</h3>
            {!isUserNotSignedIn && unreadList.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 text-xs font-bold border border-rose-200">
                {unreadList.length} new
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {!isUserNotSignedIn && unreadList.length > 0 && onMarkAllAsRead && (
              <button
                onClick={onMarkAllAsRead}
                className="flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                title="Mark all as read"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mark all read</span>
              </button>
            )}

            {!isUserNotSignedIn && activeNotifications.length > 0 && onClearAll && (
              <button
                onClick={onClearAll}
                className="flex items-center gap-1 px-2 py-1 rounded-xl text-xs font-semibold text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                title="Clear all"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              onClick={onClose}
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body: Guest Login Required Card OR Logged-In Notifications List */}
        {isUserNotSignedIn ? (
          <div className="py-10 px-6 text-center flex flex-col items-center my-2">
            <div className="w-14 h-14 rounded-3xl bg-blue-50 border border-blue-100 flex items-center justify-center mb-4 text-blue-600 shadow-xs">
              <Bell className="w-7 h-7 stroke-[2]" />
            </div>
            <h4 className="text-base sm:text-lg font-bold text-slate-900 mb-1.5">
              Sign in required
            </h4>
            <p className="text-xs text-slate-500 max-w-xs leading-relaxed mb-6">
              Sign in or create an account to access your personalized notification center, messages, and live alerts.
            </p>
            <button
              onClick={() => {
                onClose();
                if (onNavigate) onNavigate('login');
              }}
              className="w-full max-w-xs py-2.5 px-4 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-bold text-xs rounded-2xl shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <span>Sign in / Register</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
            {/* iOS PWA Badging Tip Banner */}
            {isIOS && !isNativeApp && (
              <div className="mx-4 mt-3 p-3 bg-gradient-to-r from-blue-50 to-indigo-50/80 border border-blue-100 rounded-2xl flex items-start gap-2.5 text-blue-900">
                <span className="text-base shrink-0 leading-none mt-0.5">📲</span>
                <div className="flex-1 text-[11px] leading-snug">
                  <strong className="font-bold text-blue-950 block mb-0.5">iOS Icon Badge (Home Screen):</strong>
                  To display the red unread notification badge on your iPhone, add the app to your Home Screen (<span className="font-semibold text-blue-700">Share ➔ Add to Home Screen</span>).
                </div>
              </div>
            )}

            {/* Filter Tabs */}
            <div className="flex items-center px-4 py-2 border-b border-slate-100 bg-slate-50/50 gap-2">
              <button
                onClick={() => setFilter('all')}
                className={cn(
                  "px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer",
                  filter === 'all' 
                    ? "bg-white text-slate-900 shadow-xs border border-slate-200/80" 
                    : "text-slate-500 hover:text-slate-800"
                )}
              >
                All ({activeNotifications.length})
              </button>
              <button
                onClick={() => setFilter('unread')}
                className={cn(
                  "px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5",
                  filter === 'unread' 
                    ? "bg-white text-blue-600 shadow-xs border border-blue-200/80" 
                    : "text-slate-500 hover:text-slate-800"
                )}
              >
                Unread
                {unreadList.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                )}
              </button>
            </div>

            {/* Notification List Body */}
            <div className="overflow-y-auto divide-y divide-slate-100/80 p-2 sm:p-3 space-y-1">
              {displayedList.length === 0 ? (
                <div className="py-12 px-4 text-center text-slate-400 flex flex-col items-center">
                  <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-3">
                    <Bell className="w-6 h-6 text-slate-300" />
                  </div>
                  <p className="text-sm font-bold text-slate-700 mb-1">
                    {filter === 'unread' ? "You're all caught up!" : "No notifications yet"}
                  </p>
                  <p className="text-xs text-slate-400 max-w-xs">
                    {filter === 'unread' 
                      ? "You have read all your recent notifications and alerts." 
                      : "Important updates, recommendations, and events will appear here."}
                  </p>
                </div>
              ) : (
                displayedList.map((item) => {
                  const unread = isItemUnread(item);
                  const itemData = resolveInAppNotificationIconData(item);
                  const IconComp = itemData.icon;

                  let title = item.title && item.title.toLowerCase() !== 'notification' && item.title.toLowerCase() !== 'announcement'
                    ? item.title
                    : (item.type === 'recommendation_request' 
                        ? `Looking for a ${item.pro_category || 'professional'}` 
                        : 'Announcement');

                  if (title.toLowerCase().startsWith('message from ')) {
                    const rawSender = title.slice(13).trim();
                    title = `Message from ${formatName(rawSender)}`;
                  } else if (title.toLowerCase().startsWith('recommendation request:')) {
                    const rawCat = title.slice(23).trim();
                    title = `Pro search: ${rawCat || 'Professional'}`;
                  }

                  const description = item.content || item.notes || item.message || '';
                  const timeString = formatNotificationTime(item.created_at || item.updated_at);
                  const normalizedTitle = stripLeadingEmojisAndSymbols(title).toLowerCase();
                  const hideTitleInCenter = Boolean(description) && [
                    'mycityunlocked',
                    'mycityunlocked events',
                    'mycityunlocked guides',
                    'mycityunlocked pros',
                    'mycityunlocked weekend',
                    'announcement',
                    'notification',
                    'new notification'
                  ].includes(normalizedTitle);

                  return (
                    <div
                      key={String(item.id)}
                      onClick={() => {
                        onMarkAsRead(String(item.id));
                        onClose();

                        if (onSelectNotification) {
                          onSelectNotification(item);
                          return;
                        }
                        
                        if (item.type === 'biometric_setup' || item.cta_type === 'biometric_setup' || String(item.id) === 'onboarding-biometric-setup') {
                          onOpenBiometricSetup?.();
                        } else if (isWeekendNotification(item)) {
                          onNavigate?.('home', { focusSection: 'weekend-events' });
                        } else if (isEventNotification(item)) {
                          const targetEventId = extractEventIdFromNotification(item);
                          onNavigate?.('events', targetEventId ? { eventId: targetEventId } : undefined);
                        } else if (isGuideNotification(item)) {
                          const targetGuideId = extractGuideIdFromNotification(item);
                          onNavigate?.('guides', targetGuideId ? { guideId: targetGuideId } : undefined);
                        } else if (isProNotification(item)) {
                          const targetProId = extractProIdFromNotification(item);
                          onNavigate?.('explore', targetProId ? { proId: targetProId } : undefined);
                        } else if (isRecommendProNotification(item)) {
                          if (onAddPro) {
                            onAddPro();
                          } else if (onNavigate) {
                            onNavigate('explore');
                          }
                        } else if ((item.type === 'chat' || item.type === 'message') && onNavigate) {
                          onNavigate('messages', item.target_id ? { chat: { id: String(item.target_id) } } : undefined);
                        } else if ((item.type === 'marketplace' || item.type === 'ad') && onNavigate) {
                          onNavigate('marketplace');
                        } else if (item.cta_link && onNavigate) {
                          if (item.cta_link.includes('weekend-events') || item.cta_link.includes('focus=weekend')) {
                            onNavigate('home', { focusSection: 'weekend-events' });
                          } else if (item.cta_link.includes('guide')) {
                            const targetGuideId = extractGuideIdFromNotification(item);
                            onNavigate('guides', targetGuideId ? { guideId: targetGuideId } : undefined);
                          } else if (item.cta_link.includes('event')) {
                            const targetEventId = extractEventIdFromNotification(item);
                            onNavigate('events', targetEventId ? { eventId: targetEventId } : undefined);
                          } else if (item.cta_link.includes('proId=') || item.cta_link.includes('explore') || item.cta_link.includes('directory')) {
                            const targetProId = extractProIdFromNotification(item);
                            onNavigate('explore', targetProId ? { proId: targetProId } : undefined);
                          }
                        }
                      }}
                      className={cn(
                        "p-3 rounded-2xl transition-all cursor-pointer flex items-start gap-3 relative group border",
                        unread 
                          ? "bg-blue-50/40 hover:bg-blue-50/70 border-blue-100/70" 
                          : "bg-white hover:bg-slate-50/80 border-transparent"
                      )}
                    >
                      {/* Theme Icon Badge */}
                      <div className={cn(
                        "w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 shadow-xs transition-transform group-hover:scale-105",
                        itemData.bgColor,
                        itemData.textColor,
                        itemData.borderColor
                      )}>
                        <IconComp className="w-5 h-5 stroke-[2.1]" />
                      </div>

                      {/* Notification Content */}
                      <div className="flex-1 min-w-0 pr-1">
                        {hideTitleInCenter ? (
                          <div className="flex items-start justify-between gap-2">
                            <p className={cn(
                              "text-xs sm:text-[13px] leading-snug break-words line-clamp-2",
                              unread ? "font-bold text-slate-900" : "font-normal text-slate-600"
                            )}>
                              {description}
                            </p>
                            {timeString && (
                              <span className="text-[10px] text-slate-400 font-medium shrink-0 pt-0.5">
                                {timeString}
                              </span>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-2 mb-0.5">
                              <h4 className={cn(
                                "text-xs sm:text-sm leading-snug break-words",
                                unread ? "text-slate-900 font-bold" : "text-slate-700 font-normal"
                              )}>
                                {title}
                              </h4>
                              {timeString && (
                                <span className="text-[10px] text-slate-400 font-medium shrink-0">
                                  {timeString}
                                </span>
                              )}
                            </div>

                            {description && (
                              <p className={cn(
                                "text-xs leading-relaxed break-words line-clamp-2",
                                unread ? "text-slate-800 font-bold" : "text-slate-500 font-normal"
                              )}>
                                {description}
                              </p>
                            )}
                          </>
                        )}

                        {/* Interactive CTAs */}
                        <div className="flex items-center gap-2 mt-2">
                          {(item.cta_type === 'recommend_pro' || (isRecommendProNotification(item) && !isProNotification(item))) && onAddPro && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMarkAsRead(String(item.id));
                                onClose();
                                onAddPro();
                              }}
                              className="px-2.5 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                            >
                              <UserPlus className="w-3 h-3" />
                              <span>Recommend a pro</span>
                            </button>
                          )}

                          {isProNotification(item) && onNavigate && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMarkAsRead(String(item.id));
                                onClose();
                                const targetProId = extractProIdFromNotification(item);
                                onNavigate('explore', targetProId ? { proId: targetProId } : undefined);
                              }}
                              className="px-2.5 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                            >
                              <User className="w-3 h-3" />
                              <span>View pro</span>
                            </button>
                          )}

                          {isWeekendNotification(item) && onNavigate && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMarkAsRead(String(item.id));
                                onClose();
                                onNavigate('home', { focusSection: 'weekend-events' });
                              }}
                              className="px-2.5 py-1 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                            >
                              <Calendar className="w-3 h-3" />
                              <span>This Weekend&apos;s Events</span>
                            </button>
                          )}

                          {!isWeekendNotification(item) && (item.type === 'event' || item.cta_type === 'event' || isEventNotification(item)) && onNavigate && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMarkAsRead(String(item.id));
                                onClose();
                                const targetEventId = extractEventIdFromNotification(item);
                                onNavigate('events', targetEventId ? { eventId: targetEventId } : undefined);
                              }}
                              className="px-2.5 py-1 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                            >
                              <Calendar className="w-3 h-3" />
                              <span>View event</span>
                            </button>
                          )}

                          {(item.type === 'guide' || item.type === 'article' || item.cta_type === 'guide' || item.cta_type === 'article' || isGuideNotification(item)) && onNavigate && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMarkAsRead(String(item.id));
                                onClose();
                                const targetGuideId = extractGuideIdFromNotification(item);
                                onNavigate('guides', targetGuideId ? { guideId: targetGuideId } : undefined);
                              }}
                              className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                            >
                              <BookOpen className="w-3 h-3" />
                              <span>Read guide</span>
                            </button>
                          )}

                          {(item.type === 'chat' || item.type === 'message') && onNavigate && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMarkAsRead(String(item.id));
                                onClose();
                                onNavigate('messages', item.target_id ? { chat: { id: String(item.target_id) } } : undefined);
                              }}
                              className="px-2.5 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>Reply</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Actions (Unread Indicator Dot & Delete Button) */}
                      <div className="flex flex-col items-end justify-between shrink-0 self-stretch py-0.5 ml-1">
                        {onDismissNotification && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              onDismissNotification(String(item.id));
                            }}
                            className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-100 transition-all cursor-pointer opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:!opacity-100"
                            title="Dismiss notification"
                            aria-label="Dismiss notification"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {unread && (
                          <span className="w-2 h-2 rounded-full bg-blue-600 ring-4 ring-blue-100 mt-auto" />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Older Notifications Toggle */}
            {filteredList.length > 7 && !showOlder && (
              <div className="p-3 bg-slate-50/80 border-t border-slate-100 text-center rounded-b-3xl">
                <button
                  onClick={() => setShowOlder(true)}
                  className="text-xs font-bold text-slate-600 hover:text-blue-600 flex items-center justify-center gap-1 mx-auto transition-colors cursor-pointer"
                >
                  <span>Show older notifications ({filteredList.length - 7} more)</span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}
      </motion.div>
    </>
  );
}

// In-App Toast Banner Component
export interface InAppToastProps {
  notification: InAppNotification | null;
  onDismiss: () => void;
  onClickToast?: () => void;
  onClickAction?: () => void;
}

export function InAppToastBanner({
  notification,
  onDismiss,
  onClickToast,
  onClickAction
}: InAppToastProps) {
  if (!notification) return null;

  const itemData = resolveInAppNotificationIconData(notification);
  const IconComp = itemData.icon;

  let title = notification.title && notification.title.toLowerCase() !== 'notification' && notification.title.toLowerCase() !== 'announcement'
    ? notification.title
    : (notification.type === 'recommendation_request' 
        ? `Looking for a ${notification.pro_category || 'professional'}` 
        : 'Announcement');

  if (title.toLowerCase().startsWith('message from ')) {
    const rawSender = title.slice(13).trim();
    title = `Message from ${formatName(rawSender)}`;
  } else if (title.toLowerCase().startsWith('recommendation request:')) {
    const rawCat = title.slice(23).trim();
    title = `Pro search: ${rawCat || 'Professional'}`;
  }

  const description = notification.content || notification.notes || notification.message || '';
  const normalizedTitle = stripLeadingEmojisAndSymbols(title).toLowerCase();
  const hideTitleInCenter = Boolean(description) && [
    'mycityunlocked',
    'mycityunlocked events',
    'mycityunlocked guides',
    'mycityunlocked pros',
    'mycityunlocked weekend',
    'announcement',
    'notification',
    'new notification'
  ].includes(normalizedTitle);

  const isWeekend = isWeekendNotification(notification);
  const isPro = !isWeekend && isProNotification(notification);
  const isRecommendPro = !isWeekend && !isPro && (notification.cta_type === 'recommend_pro' || isRecommendProNotification(notification));
  const isEvent = !isWeekend && !isPro && (notification.type === 'event' || notification.cta_type === 'event' || isEventNotification(notification));
  const isGuide = !isWeekend && !isPro && (notification.type === 'guide' || notification.type === 'article' || notification.cta_type === 'guide' || notification.cta_type === 'article' || isGuideNotification(notification));
  const isChat = notification.type === 'chat' || notification.type === 'message';
  const handleActionClick = onClickAction || onClickToast;

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      onClick={onClickToast}
      className="fixed top-20 sm:top-24 right-4 sm:right-6 max-w-[440px] w-[calc(100vw-32px)] bg-white rounded-3xl shadow-2xl border border-slate-100 p-2 z-50 cursor-pointer group"
    >
      <div className="p-3 rounded-2xl bg-blue-50/40 group-hover:bg-blue-50/70 border border-blue-100/70 transition-all flex items-start gap-3 relative">
        {/* Theme Icon Badge */}
        <div className={cn(
          "w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 shadow-xs transition-transform group-hover:scale-105",
          itemData.bgColor,
          itemData.textColor,
          itemData.borderColor
        )}>
          <IconComp className="w-5 h-5 stroke-[2.1]" />
        </div>

        {/* Notification Content */}
        <div className="flex-1 min-w-0 pr-1">
          {hideTitleInCenter ? (
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs sm:text-[13px] leading-snug break-words line-clamp-2 font-bold text-slate-900">
                {description}
              </p>
              <span className="text-[10px] text-slate-400 font-medium shrink-0 pt-0.5">
                Just now
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <h4 className="text-xs sm:text-sm leading-snug break-words text-slate-900 font-bold">
                  {title}
                </h4>
                <span className="text-[10px] text-slate-400 font-medium shrink-0">
                  Just now
                </span>
              </div>

              {description && (
                <p className="text-xs leading-relaxed break-words line-clamp-2 text-slate-800 font-bold">
                  {description}
                </p>
              )}
            </>
          )}

          {/* Section-colored CTA pill matching Notification Center */}
          {(isRecommendPro || isPro || isWeekend || isEvent || isGuide || isChat) && (
            <div className="flex items-center gap-2 mt-2">
              {isRecommendPro && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleActionClick?.();
                  }}
                  className="px-2.5 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>Recommend a pro</span>
                </button>
              )}

              {isPro && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleActionClick?.();
                  }}
                  className="px-2.5 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                >
                  <User className="w-3 h-3" />
                  <span>View pro</span>
                </button>
              )}

              {isWeekend && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleActionClick?.();
                  }}
                  className="px-2.5 py-1 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                >
                  <Calendar className="w-3 h-3" />
                  <span>This Weekend&apos;s Events</span>
                </button>
              )}

              {isEvent && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleActionClick?.();
                  }}
                  className="px-2.5 py-1 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                >
                  <Calendar className="w-3 h-3" />
                  <span>View event</span>
                </button>
              )}

              {isGuide && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleActionClick?.();
                  }}
                  className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                >
                  <BookOpen className="w-3 h-3" />
                  <span>Read guide</span>
                </button>
              )}

              {isChat && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleActionClick?.();
                  }}
                  className="px-2.5 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                >
                  <MessageCircle className="w-3 h-3" />
                  <span>Reply</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Dismiss button & Unread indicator dot matching Notification Center */}
        <div className="flex flex-col items-end justify-between shrink-0 self-stretch py-0.5 ml-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss();
            }}
            className="p-1 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white/80 transition-colors cursor-pointer shrink-0"
            aria-label="Close alert"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <span className="w-2 h-2 rounded-full bg-blue-600 ring-4 ring-blue-100 mt-auto" />
        </div>
      </div>
    </motion.div>
  );
}

function getSafeExternalNotificationUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function renderNotificationBodyWithLinks(text: string): React.ReactNode {
  if (!text) return null;
  const urlRegex = /(https?:\/\/[^\s<>"']+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, idx) => {
    if (part.startsWith('http://') || part.startsWith('https://')) {
      const cleanedUrl = part.replace(/[.,;!?)]+$/, '');
      const trailing = part.slice(cleanedUrl.length);
      const safeHref = getSafeExternalNotificationUrl(cleanedUrl);
      if (safeHref) {
        return (
          <React.Fragment key={idx}>
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:text-blue-700 underline break-all font-medium"
            >
              {cleanedUrl}
            </a>
            {trailing}
          </React.Fragment>
        );
      }
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function formatNotificationFullDate(dateString?: string): string {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

export interface InAppNotificationDetailModalProps {
  notification: InAppNotification | null;
  onClose: () => void;
  onDismiss?: (id: string) => void;
  onNavigate?: (view: any, params?: any) => void;
  onAddPro?: () => void;
  onOpenBiometricSetup?: () => void;
}

export function InAppNotificationDetailModal({
  notification,
  onClose,
  onDismiss,
  onNavigate,
  onAddPro,
  onOpenBiometricSetup
}: InAppNotificationDetailModalProps) {
  useEffect(() => {
    if (!notification) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [notification, onClose]);

  if (!notification) return null;

  const itemData = resolveInAppNotificationIconData(notification);
  const IconComp = itemData.icon;

  let title = notification.title && notification.title.toLowerCase() !== 'notification' && notification.title.toLowerCase() !== 'announcement'
    ? notification.title
    : (notification.type === 'recommendation_request'
        ? `Looking for a ${notification.pro_category || 'professional'}`
        : 'Announcement');

  if (title.toLowerCase().startsWith('message from ')) {
    const rawSender = title.slice(13).trim();
    title = `Message from ${formatName(rawSender)}`;
  } else if (title.toLowerCase().startsWith('recommendation request:')) {
    const rawCat = title.slice(23).trim();
    title = `Pro search: ${rawCat || 'Professional'}`;
  }

  const description = notification.content || notification.notes || notification.message || '';
  const relativeTime = formatNotificationTime(notification.created_at || notification.updated_at);
  const fullDate = formatNotificationFullDate(notification.created_at || notification.updated_at);

  const normalizedTitle = stripLeadingEmojisAndSymbols(title).toLowerCase();
  const isGenericTitle = Boolean(description) && [
    'mycityunlocked',
    'mycityunlocked events',
    'mycityunlocked guides',
    'mycityunlocked pros',
    'mycityunlocked weekend',
    'announcement',
    'notification',
    'new notification'
  ].includes(normalizedTitle);

  const isBiometric =
    notification.type === 'biometric_setup' ||
    notification.cta_type === 'biometric_setup' ||
    String(notification.id) === 'onboarding-biometric-setup';
  const isWeekend = !isBiometric && isWeekendNotification(notification);
  const isPro = !isBiometric && !isWeekend && isProNotification(notification);
  const isRecommendPro = !isBiometric && !isWeekend && !isPro && (notification.cta_type === 'recommend_pro' || isRecommendProNotification(notification));
  const isEvent = !isBiometric && !isWeekend && !isPro && (notification.type === 'event' || notification.cta_type === 'event' || isEventNotification(notification));
  const isGuide = !isBiometric && !isWeekend && !isPro && (notification.type === 'guide' || notification.type === 'article' || notification.cta_type === 'guide' || notification.cta_type === 'article' || isGuideNotification(notification));
  const isChat = !isBiometric && (notification.type === 'chat' || notification.type === 'message');
  const isMarketplace = !isBiometric && (notification.type === 'marketplace' || notification.type === 'ad');
  const safeExternalLink = !isBiometric && !isWeekend && !isPro && !isRecommendPro && !isEvent && !isGuide && !isChat && !isMarketplace
    ? getSafeExternalNotificationUrl(notification.cta_link)
    : null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-[80] bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[85vh] [font-variant-numeric:lining-nums_proportional-nums]"
      >
        {/* Modal Header */}
        <div className="px-5 pt-5 pb-3.5 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={cn(
              "w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 shadow-xs",
              itemData.bgColor,
              itemData.textColor,
              itemData.borderColor
            )}>
              <IconComp className="w-5 h-5 stroke-[2.1]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={cn(
                  "text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-lg border",
                  itemData.bgColor,
                  itemData.textColor,
                  itemData.borderColor
                )}>
                  {itemData.category}
                </span>
                {relativeTime && (
                  <span className="text-[11px] font-medium text-slate-400">
                    {relativeTime}
                  </span>
                )}
              </div>
              {fullDate && (
                <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                  {fullDate}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Full Untruncated Notification Content */}
        <div className="px-5 py-4 overflow-y-auto space-y-2.5">
          {!isGenericTitle && (
            <h3 className="text-base font-bold text-slate-900 leading-snug break-words">
              {title}
            </h3>
          )}
          {description ? (
            <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line break-words">
              {renderNotificationBodyWithLinks(description)}
            </div>
          ) : (
            <p className="text-sm text-slate-500 italic">
              No additional details.
            </p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
          <div>
            {onDismiss && (
              <button
                type="button"
                onClick={() => {
                  onDismiss(String(notification.id));
                  onClose();
                }}
                className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-100 transition-colors cursor-pointer"
                title="Delete notification"
                aria-label="Delete notification"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200/90 transition-colors cursor-pointer"
            >
              Close
            </button>

            {isBiometric && onOpenBiometricSetup && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBiometricSetup();
                }}
                className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Enable</span>
              </button>
            )}

            {isWeekend && onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('home', { focusSection: 'weekend-events' });
                }}
                className="px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>This Weekend&apos;s Events</span>
              </button>
            )}

            {isEvent && onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  const targetEventId = extractEventIdFromNotification(notification);
                  onNavigate('events', targetEventId ? { eventId: targetEventId } : undefined);
                }}
                className="px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>View event</span>
              </button>
            )}

            {isGuide && onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  const targetGuideId = extractGuideIdFromNotification(notification);
                  onNavigate('guides', targetGuideId ? { guideId: targetGuideId } : undefined);
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Read guide</span>
              </button>
            )}

            {isPro && onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  const targetProId = extractProIdFromNotification(notification);
                  onNavigate('explore', targetProId ? { proId: targetProId } : undefined);
                }}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <User className="w-3.5 h-3.5" />
                <span>View pro</span>
              </button>
            )}

            {isRecommendPro && (onAddPro || onNavigate) && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onAddPro) onAddPro();
                  else onNavigate?.('explore');
                }}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Recommend a pro</span>
              </button>
            )}

            {isChat && onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('messages', notification.target_id ? { chat: { id: String(notification.target_id) } } : undefined);
                }}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Reply</span>
              </button>
            )}

            {isMarketplace && onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('marketplace');
                }}
                className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Open Marketplace</span>
              </button>
            )}

            {safeExternalLink && (
              <a
                href={safeExternalLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span>Open link</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

