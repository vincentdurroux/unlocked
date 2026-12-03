import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  Search,
  MapPin,
  Phone,
  Globe,
  ExternalLink,
  CheckCircle2,
  Plus,
  Loader2,
  AlertCircle,
  CheckSquare,
  Square,
  Star,
  Navigation,
  Languages,
  SlidersHorizontal,
  Building2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Info,
  Sparkles,
  Tag,
  Compass,
  Square as StopSquare,
  Layers,
  Filter,
} from 'lucide-react';
import { Map as GoogleMap, AdvancedMarker, Pin, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { proService } from '../services/proService';
import { cn } from '../lib/utils';

export interface ExistingProLite {
  id?: string | number;
  name?: string;
  company_name?: string;
  phone?: string;
  website?: string;
  location?: string;
  profession?: string;
  categories?: string[];
  lat?: number;
  lng?: number;
  coordinates?: { lat: number; lng: number };
  is_recommended?: boolean;
}

interface GooglePlaceCandidate {
  placeId: string;
  name: string;
  formattedAddress: string;
  shortAddress: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  website: string;
  googleMapsUri: string;
  primaryType: string;
  primaryTypeLabel: string;
  types: string[];
  businessStatus: string;
  liveRating: number | null;
  liveRatingCount: number;
  discoveredCategory?: string;
  isNewCategory?: boolean;
  distanceKm?: number | null;
}

interface PlaceDraftOverride {
  category: string;
  languages: string[];
  description: string;
}

interface ValenciaZone {
  id: string;
  label: string;
  areaGroup: 'Valencia City' | 'North & Camp de Túria' | 'West & Horta Sud' | 'Coast & Province';
  queryHint: string;
  center: { lat: number; lng: number };
  defaultRadius: number;
  zoom: number;
}

const VALENCIA_ZONES: ValenciaZone[] = [
  {
    id: 'valencia_metro',
    label: 'Valencia & Alentours (Metro Wide)',
    areaGroup: 'Valencia City',
    queryHint: 'Valencia, Spain',
    center: { lat: 39.4699, lng: -0.3763 },
    defaultRadius: 25000,
    zoom: 11,
  },
  {
    id: 'valencia_center',
    label: 'Valencia Center & Ciutat Vella',
    areaGroup: 'Valencia City',
    queryHint: 'Ciutat Vella, Valencia',
    center: { lat: 39.4745, lng: -0.3768 },
    defaultRadius: 5000,
    zoom: 14,
  },
  {
    id: 'ruzafa_eixample',
    label: 'Ruzafa & Eixample',
    areaGroup: 'Valencia City',
    queryHint: 'Ruzafa Eixample, Valencia',
    center: { lat: 39.4628, lng: -0.3733 },
    defaultRadius: 5000,
    zoom: 14,
  },
  {
    id: 'carmen_extramurs',
    label: 'El Carmen & Extramurs',
    areaGroup: 'Valencia City',
    queryHint: 'Extramurs, Valencia',
    center: { lat: 39.4774, lng: -0.3826 },
    defaultRadius: 5000,
    zoom: 14,
  },
  {
    id: 'poblats_maritims',
    label: 'Cabanyal, Malvarrosa & Camins al Grau',
    areaGroup: 'Valencia City',
    queryHint: 'Poblats Marítims, Valencia',
    center: { lat: 39.4675, lng: -0.3302 },
    defaultRadius: 5000,
    zoom: 13,
  },
  {
    id: 'alboraya_patacona',
    label: 'Alboraya & Playa Patacona',
    areaGroup: 'North & Camp de Túria',
    queryHint: 'Alboraya, Valencia',
    center: { lat: 39.5008, lng: -0.3496 },
    defaultRadius: 6000,
    zoom: 13,
  },
  {
    id: 'paterna_canada',
    label: 'Paterna & La Cañada',
    areaGroup: 'North & Camp de Túria',
    queryHint: 'Paterna, Valencia',
    center: { lat: 39.518, lng: -0.4638 },
    defaultRadius: 8000,
    zoom: 13,
  },
  {
    id: 'la_eliana',
    label: "L'Eliana & San Antonio de Benagéber",
    areaGroup: 'North & Camp de Túria',
    queryHint: "L'Eliana, Valencia",
    center: { lat: 39.5665, lng: -0.5305 },
    defaultRadius: 8000,
    zoom: 13,
  },
  {
    id: 'betera_naquera',
    label: 'Bétera & Náquera',
    areaGroup: 'North & Camp de Túria',
    queryHint: 'Bétera, Valencia',
    center: { lat: 39.5917, lng: -0.4625 },
    defaultRadius: 10000,
    zoom: 12,
  },
  {
    id: 'rocafort_godella',
    label: 'Rocafort & Godella',
    areaGroup: 'North & Camp de Túria',
    queryHint: 'Rocafort Godella, Valencia',
    center: { lat: 39.5284, lng: -0.4112 },
    defaultRadius: 6000,
    zoom: 13,
  },
  {
    id: 'burjassot_moncada',
    label: 'Burjassot & Moncada',
    areaGroup: 'North & Camp de Túria',
    queryHint: 'Burjassot, Valencia',
    center: { lat: 39.51, lng: -0.411 },
    defaultRadius: 6000,
    zoom: 13,
  },
  {
    id: 'mislata_quart',
    label: 'Mislata & Quart de Poblet',
    areaGroup: 'West & Horta Sud',
    queryHint: 'Mislata, Valencia',
    center: { lat: 39.4754, lng: -0.4272 },
    defaultRadius: 6000,
    zoom: 13,
  },
  {
    id: 'torrent_picanya',
    label: 'Torrent & Picanya',
    areaGroup: 'West & Horta Sud',
    queryHint: 'Torrent, Valencia',
    center: { lat: 39.437, lng: -0.4655 },
    defaultRadius: 8000,
    zoom: 13,
  },
  {
    id: 'catarroja_alfafar',
    label: 'Catarroja, Alfafar & Paiporta',
    areaGroup: 'West & Horta Sud',
    queryHint: 'Catarroja Alfafar, Valencia',
    center: { lat: 39.4033, lng: -0.4028 },
    defaultRadius: 8000,
    zoom: 13,
  },
  {
    id: 'sagunto_puerto',
    label: 'Sagunto & Puerto de Sagunto',
    areaGroup: 'Coast & Province',
    queryHint: 'Sagunto, Valencia',
    center: { lat: 39.6798, lng: -0.2775 },
    defaultRadius: 12000,
    zoom: 12,
  },
  {
    id: 'cullera_gandia',
    label: 'Cullera & Gandía (South Coast)',
    areaGroup: 'Coast & Province',
    queryHint: 'Gandía Cullera, Valencia',
    center: { lat: 39.07, lng: -0.2 },
    defaultRadius: 20000,
    zoom: 11,
  },
];

const QUICK_PROFESSION_PRESETS = [
  { label: 'Physiotherapist', query: 'physiotherapist', category: 'Physiotherapy' },
  { label: 'Dentist', query: 'dentist', category: 'Dentist' },
  { label: 'Doctor / GP', query: 'medical clinic doctor', category: 'General Practitioner' },
  { label: 'Psychologist', query: 'psychologist therapist', category: 'Therapist / Psychologist' },
  { label: 'Plumber', query: 'fontanero plumber', category: 'Plumber' },
  { label: 'Electrician', query: 'electricista electrician', category: 'Electrician' },
  { label: 'Locksmith', query: 'cerrajero locksmith', category: 'Locksmith' },
  { label: 'Lawyer / Abogado', query: 'immigration lawyer abogado', category: 'Lawyer' },
  { label: 'Gestor / Tax', query: 'gestoria tax advisor', category: 'Gestor / Tax Advisor' },
  { label: 'Real Estate', query: 'real estate agency inmobiliaria', category: 'Real Estate Agent' },
  { label: 'Hairdresser', query: 'hair salon peluqueria', category: 'Hairdresser' },
  { label: 'Yoga & Pilates', query: 'pilates yoga studio', category: 'Yoga & Pilates Studio' },
  { label: 'Auto Repair', query: 'taller mecanico auto repair', category: 'Garage/Auto repair' },
  { label: 'Veterinarian', query: 'clinica veterinaria vet', category: 'Veterinarian' },
];

// Curated high-demand local & expat categories used in General Discovery to expand beyond existing directory categories
const DISCOVERY_EXPANSION_CATEGORIES: Array<{ category: string; query: string; aliases: string[] }> = [
  { category: 'Osteopath', query: 'osteopath osteopata', aliases: ['osteopath', 'osteopathy', 'osteopathe', 'osteopata'] },
  { category: 'Chiropractor', query: 'chiropractor quiropractico', aliases: ['chiropractor', 'chiropractic', 'quiropractico'] },
  { category: 'Optician / Optometrist', query: 'optician optica optometrist', aliases: ['optician', 'optometrist', 'optica', 'ophthalmologist'] },
  { category: 'Dermatologist', query: 'dermatologist dermatologo', aliases: ['dermatologist', 'dermatology', 'dermatologo'] },
  { category: 'Pediatrician', query: 'pediatrician pediatra', aliases: ['pediatrician', 'pediatrics', 'pediatra'] },
  { category: 'Nutritionist', query: 'nutritionist dietitian nutricionista', aliases: ['nutritionist', 'dietitian', 'nutricionista'] },
  { category: 'Speech Therapist', query: 'speech therapist logopeda', aliases: ['speech therapist', 'logopeda', 'orthophoniste'] },
  { category: 'Veterinarian', query: 'clinica veterinaria veterinarian', aliases: ['veterinarian', 'vet', 'veterinaire', 'veterinario'] },
  { category: 'Locksmith', query: 'cerrajero locksmith 24h', aliases: ['locksmith', 'cerrajero', 'serrurier'] },
  { category: 'Air Conditioning & HVAC', query: 'air conditioning repair aire acondicionado', aliases: ['hvac', 'air conditioning', 'aire acondicionado', 'climatisation'] },
  { category: 'Handyman & Home Repair', query: 'handyman home repair manitas reformas', aliases: ['handyman', 'manitas', 'home repair', 'bricolage'] },
  { category: 'Moving & Relocation', query: 'moving company mudanzas relocation', aliases: ['moving', 'mover', 'mudanzas', 'relocation', 'demenagement'] },
  { category: 'House Cleaning', query: 'cleaning service empresa de limpieza', aliases: ['cleaning', 'cleaner', 'limpieza', 'menage'] },
  { category: 'Notary', query: 'notaria notary public', aliases: ['notary', 'notaria', 'notaire'] },
  { category: 'Insurance Broker', query: 'insurance broker correduria de seguros', aliases: ['insurance', 'seguros', 'assurance'] },
  { category: 'Architect', query: 'architect estudio de arquitectura', aliases: ['architect', 'arquitecto', 'architecte'] },
  { category: 'Bike Shop & Repair', query: 'bicycle repair bike shop tienda bicicletas', aliases: ['bike', 'bicycle', 'bicicleta', 'velo'] },
  { category: 'Language School', query: 'spanish language school academia de idiomas', aliases: ['language school', 'spanish school', 'academia de idiomas', 'language tutor'] },
  { category: 'Coworking Space', query: 'coworking space', aliases: ['coworking'] },
  { category: 'Pet Grooming & Boarding', query: 'dog grooming peluqueria canina pet boarding', aliases: ['pet grooming', 'dog grooming', 'peluqueria canina', 'pet sitter'] },
  { category: 'Tailor & Alterations', query: 'tailor alterations arreglos de ropa', aliases: ['tailor', 'alterations', 'arreglos de ropa', 'couturier'] },
  { category: 'IT & Computer Repair', query: 'computer repair reparacion ordenadores', aliases: ['computer repair', 'it support', 'reparacion ordenadores', 'informatique'] },
  { category: 'App & Web Developer', query: 'web app development agency software developer', aliases: ['web developer', 'app developer', 'software developer', 'web design'] },
  { category: 'Photographer', query: 'professional photographer fotografo', aliases: ['photographer', 'photography', 'fotografo', 'photographe'] },
  { category: 'Driving School', query: 'driving school autoescuela', aliases: ['driving school', 'autoescuela', 'auto ecole'] },
  { category: 'Self Storage', query: 'self storage trasteros', aliases: ['storage', 'self storage', 'trasteros', 'garde meuble'] },
  { category: 'Massage Therapist', query: 'therapeutic massage quiromasaje', aliases: ['massage', 'masajista', 'quiromasaje', 'masseur'] },
  { category: 'Podiatrist', query: 'podiatrist podologo', aliases: ['podiatrist', 'podologo', 'podologue'] },
];

interface DiscoveryScanTarget {
  category: string;
  query: string;
  isNewCategory: boolean;
}

const QUICK_LANGUAGES = ['Spanish', 'English', 'French', 'German', 'Italian', 'Portuguese', 'Dutch'];

const GOOGLE_MAPS_KEY =
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_PLATFORM_KEY || '';

function normalizeText(value?: string | null): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function getDistanceKmBetween(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function computeBayesianQualityScore(rating: number | null, reviewCount: number): number {
  if (typeof rating !== 'number' || !Number.isFinite(rating) || reviewCount <= 0) return 3.2;
  const PRIOR_WEIGHT = 15;
  const PRIOR_MEAN = 4.2;
  return (
    (reviewCount / (reviewCount + PRIOR_WEIGHT)) * rating +
    (PRIOR_WEIGHT / (reviewCount + PRIOR_WEIGHT)) * PRIOR_MEAN
  );
}

function buildSearchQueryForCategory(categoryName: string): string {
  const norm = normalizeText(categoryName);
  const presetMatch = QUICK_PROFESSION_PRESETS.find(
    (p) => normalizeText(p.category) === norm || normalizeText(p.label) === norm
  );
  if (presetMatch) return presetMatch.query;
  const expansionMatch = DISCOVERY_EXPANSION_CATEGORIES.find(
    (e) =>
      normalizeText(e.category) === norm ||
      e.aliases.some((a) => normalizeText(a) === norm)
  );
  if (expansionMatch) return expansionMatch.query;
  return categoryName.replace(/[\/&]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizePhoneDigits(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return '';
  return digits.slice(-9);
}

function normalizeWebsiteHost(url?: string | null): string {
  if (!url) return '';
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    const genericHosts = [
      'instagram.com',
      'facebook.com',
      'linktr.ee',
      'google.com',
      'maps.google.com',
      'doctoralia.es',
      'treatwell.es',
      'whatsapp.com',
      'wa.me',
    ];
    if (genericHosts.some((g) => host === g || host.endsWith(`.${g}`))) return '';
    return host;
  } catch {
    return '';
  }
}

function inferCategoryFromPlace(
  place: GooglePlaceCandidate,
  fallbackCategory: string,
  existingCategories: string[]
): string {
  const haystack = `${place.primaryType} ${place.primaryTypeLabel} ${(place.types || []).join(' ')} ${place.name}`.toLowerCase();

  const rules: Array<{ match: RegExp; target: string }> = [
    { match: /physio|fisioterap|osteopat|chiropract/, target: 'Physiotherapy' },
    { match: /dentist|dental|odontolog|ortodon/, target: 'Dentist' },
    { match: /psycholog|psicolog|therap|counsel/, target: 'Therapist / Psychologist' },
    { match: /doctor|medic|clinic|health|gp|pediatr/, target: 'General Practitioner' },
    { match: /plumb|fontaner/, target: 'Plumber' },
    { match: /electri/, target: 'Electrician' },
    { match: /locksmith|cerrajer/, target: 'Locksmith' },
    { match: /lawyer|attorney|abogad|legal/, target: 'Lawyer' },
    { match: /accountant|gestor|tax|asesor|fiscal/, target: 'Gestor / Tax Advisor' },
    { match: /real_estate|inmobiliaria|estate/, target: 'Real Estate Agent' },
    { match: /hair|barber|peluquer|salon/, target: 'Hairdresser' },
    { match: /yoga|pilates/, target: 'Yoga & Pilates Studio' },
    { match: /gym|fitness|crossfit|trainer/, target: 'Gym & Fitness' },
    { match: /car_repair|mechanic|taller|auto/, target: 'Garage/Auto repair' },
    { match: /veterin|vet\b/, target: 'Veterinarian' },
    { match: /interior|architect|reform|design/, target: 'Interior Design' },
    { match: /coworking|office/, target: 'Coworking Space' },
    { match: /dance|baile/, target: 'Dance School' },
  ];

  for (const rule of rules) {
    if (rule.match.test(haystack)) {
      const exactExisting = existingCategories.find(
        (c) => c.toLowerCase() === rule.target.toLowerCase()
      );
      return exactExisting || rule.target;
    }
  }

  if (fallbackCategory.trim()) return fallbackCategory.trim();
  if (place.primaryTypeLabel) return place.primaryTypeLabel;
  return 'Local Service';
}

function inferInitialLanguages(query: string, placeName: string): string[] {
  const combined = `${query} ${placeName}`.toLowerCase();
  const langs: string[] = ['Spanish'];
  if (/\b(english|ingles|inglés|international|expat|british|uk)\b/i.test(combined)) {
    langs.push('English');
  }
  if (/\b(french|frances|francés|fran[cç]ais|francophone)\b/i.test(combined)) {
    langs.push('French');
  }
  if (/\b(german|aleman|alemán|deutsch)\b/i.test(combined)) {
    langs.push('German');
  }
  if (/\b(dutch|holand|nederland)\b/i.test(combined)) {
    langs.push('Dutch');
  }
  return Array.from(new Set(langs));
}

function safeExternalUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) return `https://${trimmed}`;
  return undefined;
}

function MapViewportController({
  zone,
  places,
  focusedPlaceId,
}: {
  zone: ValenciaZone;
  places: GooglePlaceCandidate[];
  focusedPlaceId: string | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;

    if (focusedPlaceId) {
      const target = places.find((p) => p.placeId === focusedPlaceId);
      if (target && typeof target.lat === 'number' && typeof target.lng === 'number') {
        map.panTo({ lat: target.lat, lng: target.lng });
        const currentZoom = map.getZoom() || 12;
        if (currentZoom < 14) map.setZoom(14);
        return;
      }
    }

    const withCoords = places.filter(
      (p) => typeof p.lat === 'number' && typeof p.lng === 'number'
    );
    if (withCoords.length > 0 && typeof google !== 'undefined' && google.maps?.LatLngBounds) {
      const bounds = new google.maps.LatLngBounds();
      withCoords.forEach((p) => {
        if (typeof p.lat === 'number' && typeof p.lng === 'number') {
          bounds.extend({ lat: p.lat, lng: p.lng });
        }
      });
      map.fitBounds(bounds, 48);
      return;
    }

    map.panTo(zone.center);
    map.setZoom(zone.zoom);
  }, [map, zone, places, focusedPlaceId]);

  return null;
}

interface AdminGooglePlacesFinderProps {
  existingPros: ExistingProLite[];
  existingCategories: string[];
  onProsImported: () => Promise<void>;
  onStatusMessage?: (msg: { type: 'success' | 'error'; text: string }) => void;
}

export const AdminGooglePlacesFinder: React.FC<AdminGooglePlacesFinderProps> = ({
  existingPros,
  existingCategories,
  onProsImported,
  onStatusMessage,
}) => {
  const placesLib = useMapsLibrary('places');
  const [searchMode, setSearchMode] = useState<'general' | 'targeted'>('general');
  const [query, setQuery] = useState('');
  const [selectedZoneId, setSelectedZoneId] = useState<string>('valencia_metro');
  const [radiusMeters, setRadiusMeters] = useState<number>(25000);
  const [searchLanguage, setSearchLanguage] = useState<'en' | 'es' | 'fr'>('en');
  const [minRating, setMinRating] = useState<string>('4');
  const [defaultBatchCategory, setDefaultBatchCategory] = useState<string>('');
  const [hideDuplicates, setHideDuplicates] = useState<boolean>(true);

  // General Discovery states
  const [discoveryScope, setDiscoveryScope] = useState<'both' | 'existing' | 'new'>('both');
  const [maxPerCategory, setMaxPerCategory] = useState<number>(5);
  const [scanProgress, setScanProgress] = useState<{
    done: number;
    total: number;
    currentCategory: string;
    newFound: number;
    duplicatesSkipped: number;
  } | null>(null);
  const [activeResultCategory, setActiveResultCategory] = useState<string>('All');
  const [showDiscoveryCategoriesPreview, setShowDiscoveryCategoriesPreview] = useState<boolean>(false);
  const [generalScanSummary, setGeneralScanSummary] = useState<{
    scannedCategories: number;
    existingCategoriesScanned: number;
    newCategoriesScanned: number;
    duplicatesSkipped: number;
    radiusKm: number;
  } | null>(null);
  const generalScanCancelRef = useRef<boolean>(false);

  const [results, setResults] = useState<GooglePlaceCandidate[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [lastSearchPayload, setLastSearchPayload] = useState<Record<string, any> | null>(null);

  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [importedIds, setImportedIds] = useState<Record<string, boolean>>({});
  const [importingId, setImportingId] = useState<string | null>(null);
  const [isBulkImporting, setIsBulkImporting] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);

  const [focusedPlaceId, setFocusedPlaceId] = useState<string | null>(null);
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});
  const [draftOverrides, setDraftOverrides] = useState<Record<string, PlaceDraftOverride>>({});

  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const selectedZone = useMemo(
    () => VALENCIA_ZONES.find((z) => z.id === selectedZoneId) || VALENCIA_ZONES[0],
    [selectedZoneId]
  );

  // Build the combined list of discovery targets:
  // 1) All categories currently in the user's directory
  // 2) Curated high-demand categories that do NOT exist in the directory yet
  const discoveryTargets = useMemo(() => {
    const cleanExistingCats = Array.from(
      new Set(
        existingCategories
          .map((c) => String(c || '').trim())
          .filter((c) => c.length >= 2 && c.toLowerCase() !== 'all' && c.toLowerCase() !== 'other')
      )
    );

    const existingNormSet = new Set(cleanExistingCats.map((c) => normalizeText(c)));
    const existingLowerList = cleanExistingCats.map((c) => c.toLowerCase());

    const existingTargets: DiscoveryScanTarget[] = cleanExistingCats.map((cat) => ({
      category: cat,
      query: buildSearchQueryForCategory(cat),
      isNewCategory: false,
    }));

    const newTargets: DiscoveryScanTarget[] = DISCOVERY_EXPANSION_CATEGORIES.filter((exp) => {
      const normCat = normalizeText(exp.category);
      if (existingNormSet.has(normCat)) return false;
      return !exp.aliases.some((alias) => {
        const normAlias = normalizeText(alias);
        if (existingNormSet.has(normAlias)) return true;
        return existingLowerList.some(
          (ec) => ec.includes(alias.toLowerCase()) || alias.toLowerCase().includes(ec)
        );
      });
    }).map((exp) => ({
      category: exp.category,
      query: exp.query,
      isNewCategory: true,
    }));

    return {
      existingTargets,
      newTargets,
      allTargets: [...existingTargets, ...newTargets],
    };
  }, [existingCategories]);

  const activeDiscoveryPlan = useMemo(() => {
    if (discoveryScope === 'existing') return discoveryTargets.existingTargets;
    if (discoveryScope === 'new') return discoveryTargets.newTargets;
    // Balanced interleave so both existing directory categories and new missing categories are discovered together
    const merged: DiscoveryScanTarget[] = [];
    const maxLen = Math.max(
      discoveryTargets.existingTargets.length,
      discoveryTargets.newTargets.length
    );
    for (let i = 0; i < maxLen; i++) {
      if (i < discoveryTargets.existingTargets.length) {
        merged.push(discoveryTargets.existingTargets[i]);
      }
      if (i < discoveryTargets.newTargets.length) {
        merged.push(discoveryTargets.newTargets[i]);
      }
    }
    return merged;
  }, [discoveryScope, discoveryTargets]);

  // Build fast lookup sets + coordinate list for strict duplicate detection against existing directory professionals
  const existingIndex = useMemo(() => {
    const names: Record<string, ExistingProLite> = {};
    const phones: Record<string, ExistingProLite> = {};
    const hosts: Record<string, ExistingProLite> = {};
    const geoPros: Array<{ lat: number; lng: number; normName: string; pro: ExistingProLite }> = [];

    existingPros.forEach((pro) => {
      const n1 = normalizeText(pro.name);
      const n2 = normalizeText(pro.company_name);
      if (n1.length >= 3) names[n1] = pro;
      if (n2.length >= 3) names[n2] = pro;

      const p = normalizePhoneDigits(pro.phone);
      if (p) phones[p] = pro;

      const h = normalizeWebsiteHost(pro.website);
      if (h) hosts[h] = pro;

      const lat =
        typeof pro.coordinates?.lat === 'number'
          ? pro.coordinates.lat
          : typeof pro.lat === 'number'
          ? pro.lat
          : null;
      const lng =
        typeof pro.coordinates?.lng === 'number'
          ? pro.coordinates.lng
          : typeof pro.lng === 'number'
          ? pro.lng
          : null;
      if (lat !== null && lng !== null && (lat !== 0 || lng !== 0) && (n1.length >= 3 || n2.length >= 3)) {
        geoPros.push({ lat, lng, normName: n1 || n2, pro });
      }
    });

    return { names, phones, hosts, geoPros };
  }, [existingPros]);

  const getDuplicateMatch = useCallback(
    (place: GooglePlaceCandidate): { isDuplicate: boolean; reason?: string } => {
      if (importedIds[place.placeId]) {
        return { isDuplicate: true, reason: 'Imported just now' };
      }
      const normName = normalizeText(place.name);
      if (normName.length >= 3 && existingIndex.names[normName]) {
        const match = existingIndex.names[normName];
        return {
          isDuplicate: true,
          reason: match.is_recommended ? 'Already in Recommended Pros' : 'Already in Google Pros',
        };
      }
      const normPhone = normalizePhoneDigits(place.phone);
      if (normPhone && existingIndex.phones[normPhone]) {
        return { isDuplicate: true, reason: 'Matching phone in directory' };
      }
      const normHost = normalizeWebsiteHost(place.website);
      if (normHost && existingIndex.hosts[normHost]) {
        return { isDuplicate: true, reason: 'Matching website in directory' };
      }
      // Proximity + partial name duplicate check (within 150m + overlapping business name)
      if (
        normName.length >= 4 &&
        typeof place.lat === 'number' &&
        typeof place.lng === 'number'
      ) {
        const nearbyMatch = existingIndex.geoPros.find((gp) => {
          const distKm = getDistanceKmBetween(
            { lat: place.lat as number, lng: place.lng as number },
            { lat: gp.lat, lng: gp.lng }
          );
          if (distKm > 0.15) return false;
          return (
            gp.normName.includes(normName) ||
            normName.includes(gp.normName) ||
            (gp.normName.length >= 6 &&
              normName.length >= 6 &&
              gp.normName.slice(0, 6) === normName.slice(0, 6))
          );
        });
        if (nearbyMatch) {
          return {
            isDuplicate: true,
            reason: nearbyMatch.pro.is_recommended
              ? 'Same location & name in Recommended Pros'
              : 'Same location & name in Google Pros',
          };
        }
      }
      return { isDuplicate: false };
    },
    [existingIndex, importedIds]
  );

  const getDraftForPlace = useCallback(
    (place: GooglePlaceCandidate): PlaceDraftOverride => {
      const existing = draftOverrides[place.placeId];
      if (existing) return existing;
      const inferredCategory =
        place.discoveredCategory?.trim() ||
        inferCategoryFromPlace(place, defaultBatchCategory, existingCategories);
      const cityShort = selectedZone.label.split('(')[0].trim();
      return {
        category: inferredCategory,
        languages: inferInitialLanguages(query || place.discoveredCategory || '', place.name),
        description: `${inferredCategory} serving ${cityShort}.`,
      };
    },
    [draftOverrides, defaultBatchCategory, existingCategories, selectedZone.label, query]
  );

  const updateDraft = (place: GooglePlaceCandidate, patch: Partial<PlaceDraftOverride>) => {
    setDraftOverrides((prev) => {
      const current = prev[place.placeId] || getDraftForPlace(place);
      return {
        ...prev,
        [place.placeId]: { ...current, ...patch },
      };
    });
  };

  const handleZoneChange = (newZoneId: string) => {
    setSelectedZoneId(newZoneId);
    const zone = VALENCIA_ZONES.find((z) => z.id === newZoneId);
    if (zone) {
      setRadiusMeters(zone.defaultRadius);
    }
  };

  // Low-level single-query Places API (New) fetcher shared by Targeted Search and General Discovery
  const fetchPlacesForQuery = useCallback(
    async (
      activeQuery: string,
      maxCount = 20
    ): Promise<{ places: GooglePlaceCandidate[]; quotaExceeded?: boolean; error?: string }> => {
      const textQuery =
        selectedZone.queryHint &&
        !activeQuery.toLowerCase().includes(selectedZone.queryHint.toLowerCase())
          ? `${activeQuery} ${selectedZone.queryHint}`
          : activeQuery;

      const activePlacesLib =
        placesLib?.Place?.searchByText
          ? placesLib
          : (window as any)?.google?.maps?.places?.Place?.searchByText
          ? (window as any).google.maps.places
          : null;

      // Primary path: Official Maps JavaScript API Places API (New) Place.searchByText()
      // Works seamlessly with HTTP-referrer-restricted browser keys & AI Studio Demo Keys without CORS issues.
      // Docs: https://developers.google.com/maps/documentation/javascript/place-search?utm_campaign=gmp_mcp_codeassist_v1_aistudio
      if (activePlacesLib?.Place?.searchByText) {
        try {
          const jsRequest: google.maps.places.SearchByTextRequest = {
            textQuery,
            fields: [
              'id',
              'displayName',
              'formattedAddress',
              'location',
              'nationalPhoneNumber',
              'internationalPhoneNumber',
              'websiteURI',
              'googleMapsURI',
              'primaryType',
              'primaryTypeDisplayName',
              'types',
              'businessStatus',
              'rating',
              'userRatingCount',
            ],
            locationBias: {
              center: selectedZone.center,
              radius: Math.min(50000, Math.max(1000, radiusMeters)),
            },
            language: searchLanguage,
            region: 'es',
            maxResultCount: Math.min(20, Math.max(1, maxCount)),
            ...(minRating ? { minRating: Number(minRating) } : {}),
          };

          const response = await activePlacesLib.Place.searchByText(jsRequest);
          const rawPlaces = Array.isArray(response?.places) ? response.places : [];

          const mappedPlaces: GooglePlaceCandidate[] = rawPlaces
            .filter(
              (p: any) =>
                p &&
                p.businessStatus !== 'CLOSED_PERMANENTLY' &&
                p.businessStatus !== 'CLOSED_TEMPORARILY' &&
                Boolean(p.displayName)
            )
            .map((p: any) => {
              const loc = p.location;
              const lat =
                typeof loc?.lat === 'function'
                  ? loc.lat()
                  : typeof loc?.lat === 'number'
                  ? loc.lat
                  : null;
              const lng =
                typeof loc?.lng === 'function'
                  ? loc.lng()
                  : typeof loc?.lng === 'number'
                  ? loc.lng
                  : null;
              const distanceKm =
                lat !== null && lng !== null
                  ? Number(getDistanceKmBetween(selectedZone.center, { lat, lng }).toFixed(1))
                  : null;

              return {
                placeId: String(p.id || `${p.displayName}-${lat}-${lng}`),
                name: String(
                  typeof p.displayName === 'string' ? p.displayName : p.displayName?.text || ''
                ).trim(),
                formattedAddress: String(p.formattedAddress || '').trim(),
                shortAddress: String(p.formattedAddress || '').trim(),
                lat,
                lng,
                phone: String(p.internationalPhoneNumber || p.nationalPhoneNumber || '').trim(),
                website: String(p.websiteURI || '').trim(),
                googleMapsUri: String(p.googleMapsURI || '').trim(),
                primaryType: String(p.primaryType || '').trim(),
                primaryTypeLabel: String(
                  typeof p.primaryTypeDisplayName === 'string'
                    ? p.primaryTypeDisplayName
                    : p.primaryTypeDisplayName?.text || ''
                ).trim(),
                types: Array.isArray(p.types) ? p.types : [],
                businessStatus: String(p.businessStatus || 'OPERATIONAL'),
                liveRating: typeof p.rating === 'number' ? p.rating : null,
                liveRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : 0,
                distanceKm,
              };
            });

          return { places: mappedPlaces };
        } catch (sdkErr: any) {
          const sdkMsg = String(sdkErr?.message || sdkErr || '');
          const isQuotaErr =
            /RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QuotaExceeded|OverQuota|429/i.test(sdkMsg);
          if (isQuotaErr) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            return {
              places: [],
              quotaExceeded: true,
              error:
                'Google Maps Platform quota reached for today. Please check the banner above for instructions.',
            };
          }
          console.warn('[AdminGooglePlacesFinder] JS Place.searchByText fallback to server proxy:', sdkMsg);
        }
      }

      // Secondary fallback path: Server-side Places API (New) REST proxy
      const res = await fetch('/api/google-places/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: activeQuery,
          zoneQueryHint: selectedZone.queryHint,
          center: selectedZone.center,
          radiusMeters,
          languageCode: searchLanguage,
          minRating: minRating ? Number(minRating) : undefined,
          pageSize: Math.min(20, Math.max(1, maxCount)),
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (
        res.status === 429 ||
        data?.quotaExceeded === true ||
        data?.error?.status === 'RESOURCE_EXHAUSTED'
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        return {
          places: [],
          quotaExceeded: true,
          error:
            'Google Maps Platform quota reached for today. Please check the banner above for instructions.',
        };
      }

      if (!res.ok) {
        return {
          places: [],
          error:
            typeof data?.error === 'string'
              ? data.error
              : `Search failed (HTTP ${res.status}).`,
        };
      }

      const incoming: GooglePlaceCandidate[] = (Array.isArray(data?.places) ? data.places : []).map(
        (p: GooglePlaceCandidate) => ({
          ...p,
          distanceKm:
            typeof p.lat === 'number' && typeof p.lng === 'number'
              ? Number(getDistanceKmBetween(selectedZone.center, { lat: p.lat, lng: p.lng }).toFixed(1))
              : null,
        })
      );
      return { places: incoming };
    },
    [placesLib, selectedZone, radiusMeters, searchLanguage, minRating]
  );

  // 1-Click General Multi-Category Discovery Scan:
  // Scans both existing directory categories AND new categories not yet in the directory within the chosen radius,
  // strictly filtering out duplicates with existing pros and across scanned categories.
  const executeGeneralDiscovery = async () => {
    const targets = activeDiscoveryPlan;
    if (targets.length === 0) {
      setSearchError('No categories available to scan.');
      return;
    }

    generalScanCancelRef.current = false;
    setIsSearching(true);
    setSearchError(null);
    setSelectedIds({});
    setFocusedPlaceId(null);
    setResults([]);
    setDraftOverrides({});
    setNextPageToken(null);
    setActiveResultCategory('All');
    setGeneralScanSummary(null);
    setHasSearched(true);

    const radiusKm = radiusMeters / 1000;
    // Allow a small 10% buffer on radius so businesses right on the border aren't clipped harshly
    const maxAllowedKm = radiusKm * 1.1;

    const seenPlaceIds = new Set<string>();
    const seenNormNames = new Set<string>();
    const seenPhones = new Set<string>();
    const seenHosts = new Set<string>();

    const collectedPlaces: GooglePlaceCandidate[] = [];
    let totalDuplicatesSkipped = 0;
    let existingCatsScanned = 0;
    let newCatsScanned = 0;

    try {
      for (let i = 0; i < targets.length; i++) {
        if (generalScanCancelRef.current) break;

        const target = targets[i];
        setScanProgress({
          done: i,
          total: targets.length,
          currentCategory: target.category,
          newFound: collectedPlaces.length,
          duplicatesSkipped: totalDuplicatesSkipped,
        });

        const fetchRes = await fetchPlacesForQuery(target.query, 15);
        if (fetchRes.quotaExceeded) {
          setSearchError(
            fetchRes.error ||
              'Google Maps Platform quota reached for today. Partial results collected so far are shown below.'
          );
          break;
        }
        if (fetchRes.error && collectedPlaces.length === 0 && i === 0) {
          setSearchError(fetchRes.error);
          break;
        }

        if (target.isNewCategory) newCatsScanned++;
        else existingCatsScanned++;

        // Enforce selected radius, rank by Bayesian quality score, and strictly deduplicate
        const withinRadius = fetchRes.places
          .filter((p) => p.distanceKm === null || p.distanceKm === undefined || p.distanceKm <= maxAllowedKm)
          .sort(
            (a, b) =>
              computeBayesianQualityScore(b.liveRating, b.liveRatingCount) -
              computeBayesianQualityScore(a.liveRating, a.liveRatingCount)
          );

        let addedForThisCat = 0;
        for (const place of withinRadius) {
          if (addedForThisCat >= maxPerCategory) break;

          // 1. Check against already-collected places in this general scan
          const normName = normalizeText(place.name);
          const normPhone = normalizePhoneDigits(place.phone);
          const normHost = normalizeWebsiteHost(place.website);

          if (
            seenPlaceIds.has(place.placeId) ||
            (normName.length >= 3 && seenNormNames.has(normName)) ||
            (normPhone && seenPhones.has(normPhone)) ||
            (normHost && seenHosts.has(normHost))
          ) {
            continue;
          }

          // 2. Check strictly against existing directory pros (Recommended + Google Pros)
          const dupCheck = getDuplicateMatch(place);
          if (dupCheck.isDuplicate) {
            totalDuplicatesSkipped++;
            seenPlaceIds.add(place.placeId);
            continue;
          }

          seenPlaceIds.add(place.placeId);
          if (normName.length >= 3) seenNormNames.add(normName);
          if (normPhone) seenPhones.add(normPhone);
          if (normHost) seenHosts.add(normHost);

          collectedPlaces.push({
            ...place,
            discoveredCategory: target.category,
            isNewCategory: target.isNewCategory,
          });
          addedForThisCat++;
        }

        // Stream discovered businesses live into the UI as each category finishes
        setResults([...collectedPlaces]);
        setScanProgress({
          done: i + 1,
          total: targets.length,
          currentCategory: target.category,
          newFound: collectedPlaces.length,
          duplicatesSkipped: totalDuplicatesSkipped,
        });
      }

      setGeneralScanSummary({
        scannedCategories: existingCatsScanned + newCatsScanned,
        existingCategoriesScanned: existingCatsScanned,
        newCategoriesScanned: newCatsScanned,
        duplicatesSkipped: totalDuplicatesSkipped,
        radiusKm,
      });
    } catch (err: any) {
      setSearchError(err?.message || 'Error during general Google Places discovery.');
    } finally {
      setIsSearching(false);
      setScanProgress(null);
    }
  };

  const handleStopGeneralScan = () => {
    generalScanCancelRef.current = true;
  };

  const executeSearch = async (options?: {
    overrideQuery?: string;
    overrideCategory?: string;
    appendPageToken?: string;
  }) => {
    const activeQuery = (options?.overrideQuery ?? query).trim();
    if (!activeQuery || activeQuery.length < 2) {
      setSearchError('Enter a profession or keyword (e.g. physiotherapist, plumber, dentist).');
      return;
    }

    const isPagination = Boolean(options?.appendPageToken);
    if (isPagination) {
      setIsLoadingMore(true);
    } else {
      setIsSearching(true);
      setSearchError(null);
      setSelectedIds({});
      setFocusedPlaceId(null);
      setGeneralScanSummary(null);
      setActiveResultCategory('All');
    }

    try {
      if (!isPagination) {
        const fetchRes = await fetchPlacesForQuery(activeQuery, 20);
        if (fetchRes.error) {
          setSearchError(fetchRes.error);
          return;
        }

        const radiusKm = radiusMeters / 1000;
        const maxAllowedKm = radiusKm * 1.15;
        const filteredByRadius = fetchRes.places.filter(
          (p) => p.distanceKm === null || p.distanceKm === undefined || p.distanceKm <= maxAllowedKm
        );
        const finalPlaces = filteredByRadius.length > 0 ? filteredByRadius : fetchRes.places;

        setResults(finalPlaces);
        setDraftOverrides({});
        setNextPageToken(null);
        if (options?.overrideCategory !== undefined) {
          setDefaultBatchCategory(options.overrideCategory);
        }
        setHasSearched(true);
        return;
      }

      // Pagination path: Server-side Places API (New) REST proxy
      const basePayload = lastSearchPayload
        ? { ...lastSearchPayload, pageToken: options?.appendPageToken }
        : {
            query: activeQuery,
            zoneQueryHint: selectedZone.queryHint,
            center: selectedZone.center,
            radiusMeters,
            languageCode: searchLanguage,
            minRating: minRating ? Number(minRating) : undefined,
            pageSize: 20,
          };

      const res = await fetch('/api/google-places/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(basePayload),
      });

      const data = await res.json().catch(() => ({}));

      if (
        res.status === 429 ||
        data?.quotaExceeded === true ||
        data?.error?.status === 'RESOURCE_EXHAUSTED'
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setSearchError(
          'Google Maps Platform quota reached for today. Please check the banner above for instructions.'
        );
        return;
      }

      if (!res.ok) {
        setSearchError(
          typeof data?.error === 'string'
            ? data.error
            : `Search failed (HTTP ${res.status}).`
        );
        return;
      }

      const incomingPlaces: GooglePlaceCandidate[] = Array.isArray(data?.places)
        ? data.places
        : [];

      setResults((prev) => {
        const seen: Record<string, boolean> = {};
        prev.forEach((p) => {
          seen[p.placeId] = true;
        });
        const merged = [...prev];
        incomingPlaces.forEach((p) => {
          if (!seen[p.placeId]) {
            seen[p.placeId] = true;
            merged.push(p);
          }
        });
        return merged;
      });
      setLastSearchPayload(basePayload);
      setNextPageToken(typeof data?.nextPageToken === 'string' ? data.nextPageToken : null);
      setHasSearched(true);
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (/RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QuotaExceeded|OverQuota|429/i.test(msg)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setSearchError(msg || 'Network error while searching Google Places.');
    } finally {
      setIsSearching(false);
      setIsLoadingMore(false);
    }
  };

  const handlePresetClick = (preset: { label: string; query: string; category: string }) => {
    setSearchMode('targeted');
    setQuery(preset.query);
    setDefaultBatchCategory(preset.category);
    void executeSearch({
      overrideQuery: preset.query,
      overrideCategory: preset.category,
    });
  };

  // Distinct discovered categories across current results (used for quick filtering after a General Scan)
  const resultCategoryCounts = useMemo(() => {
    const counts: Record<string, { count: number; isNewCategory: boolean }> = {};
    results.forEach((place) => {
      if (hideDuplicates && getDuplicateMatch(place).isDuplicate) return;
      const cat = place.discoveredCategory || getDraftForPlace(place).category;
      if (!counts[cat]) {
        counts[cat] = { count: 0, isNewCategory: Boolean(place.isNewCategory) };
      }
      counts[cat].count += 1;
    });
    return Object.entries(counts).sort((a, b) => b[1].count - a[1].count);
  }, [results, hideDuplicates, getDuplicateMatch, getDraftForPlace]);

  const visibleResults = useMemo(() => {
    return results.filter((place) => {
      if (hideDuplicates && getDuplicateMatch(place).isDuplicate) return false;
      if (activeResultCategory !== 'All') {
        const cat = place.discoveredCategory || getDraftForPlace(place).category;
        if (cat !== activeResultCategory) return false;
      }
      return true;
    });
  }, [results, hideDuplicates, getDuplicateMatch, activeResultCategory, getDraftForPlace]);

  const selectablePlaces = useMemo(
    () => visibleResults.filter((place) => !getDuplicateMatch(place).isDuplicate),
    [visibleResults, getDuplicateMatch]
  );

  const selectedPlacesList = useMemo(
    () => results.filter((place) => !getDuplicateMatch(place).isDuplicate && selectedIds[place.placeId]),
    [results, getDuplicateMatch, selectedIds]
  );

  const duplicateCount = useMemo(
    () => results.filter((place) => getDuplicateMatch(place).isDuplicate).length,
    [results, getDuplicateMatch]
  );

  const toggleSelectPlace = (placeId: string) => {
    setSelectedIds((prev) => ({
      ...prev,
      [placeId]: !prev[placeId],
    }));
  };

  const allVisibleSelected =
    selectablePlaces.length > 0 &&
    selectablePlaces.every((p) => selectedIds[p.placeId]);

  const handleSelectAllNew = () => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      if (allVisibleSelected) {
        selectablePlaces.forEach((p) => {
          delete next[p.placeId];
        });
      } else {
        selectablePlaces.forEach((p) => {
          next[p.placeId] = true;
        });
      }
      return next;
    });
  };

  const importSinglePlace = async (place: GooglePlaceCandidate, skipRefresh = false) => {
    const draft = getDraftForPlace(place);
    const cleanCategory = draft.category.trim() || 'Local Service';
    const cleanLanguages = draft.languages.length > 0 ? draft.languages : ['Spanish'];

    // Compliance-safe payload: persists verified directory contact info as Google Pro (is_recommended: false),
    // without permanently storing Google ratings, reviews, or Google photo binaries.
    const payload = {
      name: place.name,
      company_name: place.name,
      profession: cleanCategory,
      categories: [cleanCategory],
      location: place.formattedAddress || place.shortAddress || selectedZone.queryHint,
      phone: place.phone || '',
      email: '',
      website: place.website || '',
      lat: typeof place.lat === 'number' ? place.lat : 0,
      lng: typeof place.lng === 'number' ? place.lng : 0,
      languages: cleanLanguages,
      description: draft.description.trim() || `${cleanCategory} in ${selectedZone.label}.`,
      image_url: '',
      rating: 0,
      has_filled_form: false,
      is_recommended: false,
    };

    const created = await proService.createProfessional(payload);
    if (!created) {
      throw new Error(`Could not save "${place.name}" to Supabase.`);
    }

    setImportedIds((prev) => ({ ...prev, [place.placeId]: true }));
    setSelectedIds((prev) => {
      const next = { ...prev };
      delete next[place.placeId];
      return next;
    });

    if (!skipRefresh) {
      await onProsImported();
      onStatusMessage?.({
        type: 'success',
        text: `"${place.name}" added to Google Pros (${cleanCategory}).`,
      });
    }
  };

  const handleSingleImportClick = async (place: GooglePlaceCandidate) => {
    setImportingId(place.placeId);
    setSearchError(null);
    try {
      await importSinglePlace(place, false);
    } catch (err: any) {
      const errMsg = err?.message || `Failed to import ${place.name}.`;
      setSearchError(errMsg);
      onStatusMessage?.({ type: 'error', text: errMsg });
    } finally {
      setImportingId(null);
    }
  };

  const handleBulkImport = async () => {
    if (selectedPlacesList.length === 0) return;
    setIsBulkImporting(true);
    setBulkProgress({ done: 0, total: selectedPlacesList.length });
    setSearchError(null);

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < selectedPlacesList.length; i++) {
      const place = selectedPlacesList[i];
      try {
        await importSinglePlace(place, true);
        successCount++;
      } catch (err) {
        console.error('[AdminGooglePlacesFinder] Bulk import error for', place.name, err);
        failCount++;
      }
      setBulkProgress({ done: i + 1, total: selectedPlacesList.length });
    }

    await onProsImported();
    setIsBulkImporting(false);
    setBulkProgress(null);

    if (successCount > 0) {
      onStatusMessage?.({
        type: 'success',
        text:
          failCount > 0
            ? `Imported ${successCount} Google Pro${successCount > 1 ? 's' : ''} (${failCount} failed).`
            : `Successfully imported ${successCount} new Google Pro${successCount > 1 ? 's' : ''} into your directory!`,
      });
    } else if (failCount > 0) {
      onStatusMessage?.({
        type: 'error',
        text: `Failed to import selected professionals. Please check Supabase permissions.`,
      });
    }
  };

  const focusPlaceAndScroll = (placeId: string) => {
    setFocusedPlaceId(placeId);
    const el = cardRefs.current[placeId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const categoryChoices = useMemo(() => {
    const merged = Array.from(
      new Set([
        ...existingCategories,
        ...QUICK_PROFESSION_PRESETS.map((p) => p.category),
        ...DISCOVERY_EXPANSION_CATEGORIES.map((c) => c.category),
      ])
    ).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    return merged;
  }, [existingCategories]);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Search Console Card */}
      <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-brand-blue/10 text-brand-blue flex items-center justify-center">
                <Navigation className="w-4 h-4" />
              </div>
              <h4 className="text-lg font-bold text-slate-900 font-display tracking-tight">
                Google Places Finder — Valencia &amp; Alentours
              </h4>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Run a 1-click general discovery across your directory categories + new missing trades, or search by keyword. Existing directory pros are automatically skipped.
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80 self-start sm:self-center shrink-0">
            <button
              type="button"
              disabled={isSearching}
              onClick={() => setSearchMode('general')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer',
                searchMode === 'general'
                  ? 'bg-white text-brand-blue shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              )}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>General Discovery</span>
            </button>
            <button
              type="button"
              disabled={isSearching}
              onClick={() => setSearchMode('targeted')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer',
                searchMode === 'targeted'
                  ? 'bg-white text-brand-blue shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              )}
            >
              <Search className="w-3.5 h-3.5" />
              <span>By Keyword</span>
            </button>
          </div>
        </div>

        {searchMode === 'general' ? (
          <div className="space-y-4">
            {/* Primary 1-Click General Scan Row: Radius + Zone + Launch */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">
                  Search Radius
                </label>
                <select
                  value={radiusMeters}
                  disabled={isSearching}
                  onChange={(e) => setRadiusMeters(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue transition-all"
                >
                  <option value={2000}>2 km (Immediate neighborhood)</option>
                  <option value={5000}>5 km (Neighborhood)</option>
                  <option value={8000}>8 km (Local town)</option>
                  <option value={12000}>12 km (Nearby towns)</option>
                  <option value={20000}>20 km (Valencia area)</option>
                  <option value={25000}>25 km (Valencia Metro)</option>
                  <option value={35000}>35 km (Wider Province)</option>
                  <option value={50000}>50 km (Full Province)</option>
                </select>
              </div>

              <div className="md:col-span-4">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">
                  Center Zone
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={selectedZoneId}
                    disabled={isSearching}
                    onChange={(e) => handleZoneChange(e.target.value)}
                    className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue transition-all"
                  >
                    {(['Valencia City', 'North & Camp de Túria', 'West & Horta Sud', 'Coast & Province'] as const).map(
                      (group) => (
                        <optgroup key={group} label={group}>
                          {VALENCIA_ZONES.filter((z) => z.areaGroup === group).map((zone) => (
                            <option key={zone.id} value={zone.id}>
                              {zone.label}
                            </option>
                          ))}
                        </optgroup>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="md:col-span-4 flex flex-col justify-end">
                {isSearching && scanProgress ? (
                  <button
                    type="button"
                    onClick={handleStopGeneralScan}
                    className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold rounded-xl shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <StopSquare className="w-4 h-4 fill-white" />
                    <span>
                      Stop Scan ({scanProgress.done}/{scanProgress.total})
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSearching}
                    onClick={() => void executeGeneralDiscovery()}
                    className="w-full py-2.5 px-4 bg-brand-blue hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold rounded-xl shadow-sm shadow-brand-blue/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Compass className="w-4 h-4" />
                    <span>Launch General Scan ({activeDiscoveryPlan.length} categories)</span>
                  </button>
                )}
              </div>
            </div>

            {/* General Scan Fine-Tuning Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Categories to Scan
                </label>
                <select
                  value={discoveryScope}
                  disabled={isSearching}
                  onChange={(e) => setDiscoveryScope(e.target.value as 'both' | 'existing' | 'new')}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                >
                  <option value="both">
                    All ({discoveryTargets.existingTargets.length} yours + {discoveryTargets.newTargets.length} new)
                  </option>
                  <option value="existing">
                    Your directory categories only ({discoveryTargets.existingTargets.length})
                  </option>
                  <option value="new">
                    New categories not in directory ({discoveryTargets.newTargets.length})
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Top Pros / Category
                </label>
                <select
                  value={maxPerCategory}
                  disabled={isSearching}
                  onChange={(e) => setMaxPerCategory(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                >
                  <option value={3}>Top 3 new per category</option>
                  <option value={5}>Top 5 new per category</option>
                  <option value={8}>Top 8 new per category</option>
                  <option value={10}>Top 10 new per category</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Min Live Rating
                </label>
                <select
                  value={minRating}
                  disabled={isSearching}
                  onChange={(e) => setMinRating(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                >
                  <option value="">Any rating</option>
                  <option value="4">4.0+ stars</option>
                  <option value="4.5">4.5+ stars</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Result Language
                </label>
                <select
                  value={searchLanguage}
                  disabled={isSearching}
                  onChange={(e) => setSearchLanguage(e.target.value as 'en' | 'es' | 'fr')}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                >
                  <option value="en">English</option>
                  <option value="es">Spanish (Español)</option>
                  <option value="fr">French (Français)</option>
                </select>
              </div>
            </div>

            {/* Live Progress Bar during General Discovery */}
            {scanProgress && (
              <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-brand-blue" />
                    Scanning {scanProgress.done}/{scanProgress.total}:{' '}
                    <span className="text-brand-blue">{scanProgress.currentCategory}</span>
                  </span>
                  <span className="font-semibold text-slate-600">
                    <span className="text-emerald-700">{scanProgress.newFound} new found</span>
                    {' · '}
                    <span>{scanProgress.duplicatesSkipped} duplicates skipped</span>
                  </span>
                </div>
                <div className="w-full h-2 bg-blue-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-brand-blue transition-all duration-300 rounded-full"
                    style={{
                      width: `${Math.max(4, Math.round((scanProgress.done / Math.max(1, scanProgress.total)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Collapsible Category Coverage Preview */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowDiscoveryCategoriesPreview((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-brand-blue transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>
                  {showDiscoveryCategoriesPreview ? 'Hide' : 'Preview'} included categories (
                  {discoveryTargets.existingTargets.length} in your directory +{' '}
                  {discoveryTargets.newTargets.length} new)
                </span>
                {showDiscoveryCategoriesPreview ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              <span className="text-[11px] font-semibold text-slate-400">
                Powered by Google Places API (New) · Zero duplicates with your {existingPros.length} pros
              </span>
            </div>

            {showDiscoveryCategoriesPreview && (
              <div className="bg-slate-50/90 border border-slate-200/70 rounded-2xl p-3.5 space-y-3">
                {discoveryTargets.existingTargets.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Existing Directory Categories ({discoveryTargets.existingTargets.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {discoveryTargets.existingTargets.map((t) => (
                        <span
                          key={`exist-${t.category}`}
                          className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-medium text-slate-700"
                        >
                          {t.category}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {discoveryTargets.newTargets.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                      New Categories Not Yet in Your Directory ({discoveryTargets.newTargets.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {discoveryTargets.newTargets.map((t) => (
                        <span
                          key={`new-${t.category}`}
                          className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/80 text-[11px] font-semibold text-indigo-700"
                        >
                          + {t.category}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Targeted Keyword Search Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void executeSearch();
              }}
              className="grid grid-cols-1 md:grid-cols-12 gap-3"
            >
              <div className="md:col-span-5 relative">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">
                  Profession or Keyword
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="e.g. physiotherapist, plumber, english dentist..."
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue transition-all"
                  />
                </div>
              </div>

              <div className="md:col-span-4">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">
                  Zone (Valencia &amp; Surrounding Towns)
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={selectedZoneId}
                    onChange={(e) => handleZoneChange(e.target.value)}
                    className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue transition-all"
                  >
                    {(['Valencia City', 'North & Camp de Túria', 'West & Horta Sud', 'Coast & Province'] as const).map(
                      (group) => (
                        <optgroup key={group} label={group}>
                          {VALENCIA_ZONES.filter((z) => z.areaGroup === group).map((zone) => (
                            <option key={zone.id} value={zone.id}>
                              {zone.label}
                            </option>
                          ))}
                        </optgroup>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="md:col-span-3 flex flex-col justify-end">
                <button
                  type="submit"
                  disabled={isSearching}
                  className="w-full py-2.5 px-4 bg-brand-blue hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold rounded-xl shadow-sm shadow-brand-blue/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  {isSearching ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Searching...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4" />
                      <span>Search Places</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Secondary Filters Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-slate-100">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Search Radius
                </label>
                <select
                  value={radiusMeters}
                  onChange={(e) => setRadiusMeters(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                >
                  <option value={2000}>2 km (Immediate area)</option>
                  <option value={5000}>5 km (Neighborhood)</option>
                  <option value={8000}>8 km (Local town)</option>
                  <option value={12000}>12 km (Nearby towns)</option>
                  <option value={25000}>25 km (Valencia Metro)</option>
                  <option value={35000}>35 km (Wider Province)</option>
                  <option value={50000}>50 km (Full Province)</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Default Category
                </label>
                <select
                  value={defaultBatchCategory}
                  onChange={(e) => setDefaultBatchCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                >
                  <option value="">Auto-detect per business</option>
                  {categoryChoices.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Min Live Rating
                </label>
                <select
                  value={minRating}
                  onChange={(e) => setMinRating(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                >
                  <option value="">Any rating</option>
                  <option value="4">4.0+ stars</option>
                  <option value="4.5">4.5+ stars</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Result Language
                </label>
                <select
                  value={searchLanguage}
                  onChange={(e) => setSearchLanguage(e.target.value as 'en' | 'es' | 'fr')}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                >
                  <option value="en">English</option>
                  <option value="es">Spanish (Español)</option>
                  <option value="fr">French (Français)</option>
                </select>
              </div>
            </div>

            {/* Quick Profession Shortcuts */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <SlidersHorizontal className="w-3 h-3" />
                <span>Quick searches in {selectedZone.label.split('(')[0].trim()}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROFESSION_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={isSearching}
                    onClick={() => handlePresetClick(preset)}
                    className={cn(
                      'px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer',
                      query.toLowerCase() === preset.query.toLowerCase()
                        ? 'bg-brand-blue text-white border-brand-blue shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-brand-blue/40 hover:text-brand-blue'
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Error State */}
      {searchError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm font-medium">{searchError}</div>
        </div>
      )}

      {/* Results + Interactive Map Workspace */}
      {(hasSearched || results.length > 0) && (
        <div className="space-y-4">
          {/* General Scan Summary Banner */}
          {generalScanSummary && !isSearching && (
            <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
              <div className="flex flex-wrap items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Scanned <strong>{generalScanSummary.scannedCategories}</strong> categories within{' '}
                  <strong>{generalScanSummary.radiusKm} km</strong> ({generalScanSummary.existingCategoriesScanned} directory +{' '}
                  {generalScanSummary.newCategoriesScanned} new)
                </span>
                {generalScanSummary.duplicatesSkipped > 0 && (
                  <span className="text-emerald-700 font-semibold">
                    · {generalScanSummary.duplicatesSkipped} existing directory duplicate
                    {generalScanSummary.duplicatesSkipped > 1 ? 's' : ''} auto-skipped
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Category Filter Chips (when results span multiple categories) */}
          {resultCategoryCounts.length > 1 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3 space-y-2 shadow-xs">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Filter className="w-3 h-3" />
                <span>Filter discovered pros by category</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveResultCategory('All')}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer',
                    activeResultCategory === 'All'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300'
                  )}
                >
                  All ({results.filter((p) => !hideDuplicates || !getDuplicateMatch(p).isDuplicate).length})
                </button>
                {resultCategoryCounts.map(([catName, info]) => (
                  <button
                    key={catName}
                    type="button"
                    onClick={() => setActiveResultCategory(catName)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer inline-flex items-center gap-1.5',
                      activeResultCategory === catName
                        ? 'bg-brand-blue text-white border-brand-blue shadow-xs'
                        : info.isNewCategory
                        ? 'bg-indigo-50/70 text-indigo-700 border-indigo-200 hover:border-indigo-300'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-brand-blue/40'
                    )}
                  >
                    <span>{catName}</span>
                    <span className="opacity-75">({info.count})</span>
                    {info.isNewCategory && activeResultCategory !== catName && (
                      <span className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-indigo-100 text-indigo-700">
                        New
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Batch Toolbar */}
          <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-slate-900">
                {visibleResults.length} shown
              </span>
              <span className="text-slate-300">•</span>
              <span className="font-semibold text-emerald-700">
                {selectablePlaces.length} new ready to import
              </span>
              {duplicateCount > 0 && (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="font-medium text-slate-500">
                    {duplicateCount} already in directory
                  </span>
                </>
              )}
              {duplicateCount > 0 && (
                <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer ml-1 select-none">
                  <input
                    type="checkbox"
                    checked={hideDuplicates}
                    onChange={(e) => setHideDuplicates(e.target.checked)}
                    className="rounded border-slate-300 text-brand-blue focus:ring-brand-blue"
                  />
                  <span>Hide duplicates</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-2">
              {selectablePlaces.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAllNew}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  {allVisibleSelected
                    ? activeResultCategory === 'All'
                      ? 'Clear selection'
                      : `Unselect ${activeResultCategory}`
                    : activeResultCategory === 'All'
                    ? `Select all new (${selectablePlaces.length})`
                    : `Select all ${activeResultCategory} (${selectablePlaces.length})`}
                </button>
              )}
              <button
                type="button"
                disabled={selectedPlacesList.length === 0 || isBulkImporting}
                onClick={handleBulkImport}
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
              >
                {isBulkImporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>
                      Importing {bulkProgress?.done || 0}/{bulkProgress?.total || 0}...
                    </span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      Import Selected ({selectedPlacesList.length})
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {results.length === 0 && !isSearching ? (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center space-y-2">
              <MapPin className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                No businesses matched this query in {selectedZone.label}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Try increasing the radius, switching Result Language to Spanish (e.g. &ldquo;fontanero&rdquo;, &ldquo;fisioterapeuta&rdquo;), or selecting &ldquo;Valencia &amp; Alentours (Metro Wide)&rdquo;.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Place Cards */}
              <div className="lg:col-span-7 space-y-3">
                {visibleResults.map((place) => {
                  const dup = getDuplicateMatch(place);
                  const isSelected = Boolean(selectedIds[place.placeId]);
                  const isFocused = focusedPlaceId === place.placeId;
                  const isExpanded = Boolean(expandedCardIds[place.placeId]);
                  const draft = getDraftForPlace(place);
                  const websiteHref = safeExternalUrl(place.website);
                  const mapsHref = safeExternalUrl(place.googleMapsUri);

                  return (
                    <div
                      key={place.placeId}
                      ref={(el) => {
                        cardRefs.current[place.placeId] = el;
                      }}
                      onClick={() => setFocusedPlaceId(place.placeId)}
                      className={cn(
                        'bg-white rounded-2xl border p-4 transition-all',
                        dup.isDuplicate
                          ? 'border-slate-200/70 bg-slate-50/70 opacity-85'
                          : isFocused
                          ? 'border-brand-blue ring-2 ring-brand-blue/15 shadow-md'
                          : isSelected
                          ? 'border-emerald-300 bg-emerald-50/20 shadow-xs'
                          : 'border-slate-200/80 hover:border-slate-300 shadow-xs'
                      )}
                    >
                      <div className="flex items-start gap-3">
                        {/* Checkbox */}
                        {!dup.isDuplicate ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSelectPlace(place.placeId);
                            }}
                            className="mt-0.5 text-slate-400 hover:text-emerald-600 transition-colors cursor-pointer shrink-0"
                            aria-label={`Select ${place.name}`}
                          >
                            {isSelected ? (
                              <CheckSquare className="w-5 h-5 text-emerald-600" />
                            ) : (
                              <Square className="w-5 h-5" />
                            )}
                          </button>
                        ) : (
                          <CheckCircle2 className="w-5 h-5 text-slate-400 mt-0.5 shrink-0" />
                        )}

                        <div className="flex-1 min-w-0 space-y-2">
                          {/* Title Row */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h5 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-snug truncate">
                                {place.name}
                              </h5>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                                <span className="font-semibold text-brand-blue">
                                  {draft.category}
                                </span>
                                {place.isNewCategory && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200/80 text-indigo-700 text-[10px] font-bold uppercase tracking-wider">
                                    New Category
                                  </span>
                                )}
                                {place.liveRating !== null && (
                                  <span className="inline-flex items-center gap-1 text-amber-600 font-semibold">
                                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                    {place.liveRating.toFixed(1)}
                                    {place.liveRatingCount > 0 && (
                                      <span className="text-slate-400 font-normal">
                                        ({place.liveRatingCount})
                                      </span>
                                    )}
                                  </span>
                                )}
                                {typeof place.distanceKm === 'number' && (
                                  <span className="text-slate-400 font-medium">
                                    {place.distanceKm} km
                                  </span>
                                )}
                                {dup.isDuplicate && (
                                  <span className="text-slate-500 font-semibold">
                                    • {dup.reason}
                                  </span>
                                )}
                              </div>
                            </div>

                            {!dup.isDuplicate ? (
                              <button
                                type="button"
                                disabled={importingId === place.placeId || isBulkImporting}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleSingleImportClick(place);
                                }}
                                className="shrink-0 px-3 py-1.5 rounded-lg bg-brand-blue hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                              >
                                {importingId === place.placeId ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Plus className="w-3.5 h-3.5" />
                                )}
                                <span>Add Pro</span>
                              </button>
                            ) : (
                              <span className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-200/70 text-slate-600 text-[11px] font-bold">
                                In Directory
                              </span>
                            )}
                          </div>

                          {/* Contact & Location Details */}
                          <div className="space-y-1 text-xs text-slate-600">
                            {place.formattedAddress && (
                              <div className="flex items-start gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                                <span className="leading-snug">{place.formattedAddress}</span>
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5">
                              {place.phone && (
                                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                                  {place.phone}
                                </span>
                              )}
                              {websiteHref && (
                                <a
                                  href={websiteHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 text-brand-blue hover:underline font-medium"
                                >
                                  <Globe className="w-3.5 h-3.5" />
                                  <span className="truncate max-w-[180px]">
                                    {place.website.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}
                                  </span>
                                </a>
                              )}
                              {mapsHref && (
                                <a
                                  href={mapsHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 font-medium"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>Google Maps</span>
                                </a>
                              )}
                            </div>
                          </div>

                          {/* Inline Customization Toggle */}
                          {!dup.isDuplicate && (
                            <div className="pt-1.5 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedCardIds((prev) => ({
                                    ...prev,
                                    [place.placeId]: !prev[place.placeId],
                                  }));
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-brand-blue transition-colors cursor-pointer"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  Customize category, languages ({draft.languages.join(', ')}) &amp; bio
                                </span>
                              </button>

                              {isExpanded && (
                                <div
                                  className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200/70 space-y-3"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                      <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                        <Tag className="w-3 h-3" />
                                        Directory Category
                                      </label>
                                      <input
                                        type="text"
                                        list={`cats-${place.placeId}`}
                                        value={draft.category}
                                        onChange={(e) =>
                                          updateDraft(place, { category: e.target.value })
                                        }
                                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800"
                                      />
                                      <datalist id={`cats-${place.placeId}`}>
                                        {categoryChoices.map((cat) => (
                                          <option key={cat} value={cat} />
                                        ))}
                                      </datalist>
                                    </div>

                                    <div>
                                      <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                        <Languages className="w-3 h-3" />
                                        Spoken Languages
                                      </label>
                                      <div className="flex flex-wrap gap-1">
                                        {QUICK_LANGUAGES.map((lang) => {
                                          const active = draft.languages.includes(lang);
                                          return (
                                            <button
                                              key={lang}
                                              type="button"
                                              onClick={() => {
                                                const nextLangs = active
                                                  ? draft.languages.filter((l) => l !== lang)
                                                  : [...draft.languages, lang];
                                                updateDraft(place, {
                                                  languages: nextLangs.length > 0 ? nextLangs : ['Spanish'],
                                                });
                                              }}
                                              className={cn(
                                                'px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer',
                                                active
                                                  ? 'bg-brand-blue text-white border-brand-blue'
                                                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                                              )}
                                            >
                                              {lang}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                      Short Directory Bio (your own copy)
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={draft.description}
                                      onChange={(e) =>
                                        updateDraft(place, { description: e.target.value })
                                      }
                                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 resize-none"
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Pagination Button */}
                {nextPageToken && (
                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={isLoadingMore}
                      onClick={() => void executeSearch({ appendPageToken: nextPageToken })}
                      className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {isLoadingMore ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Loading more places...</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Load More Results (up to 60)</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Right Column: Interactive Google Map Preview */}
              <div className="lg:col-span-5 lg:sticky lg:top-4 space-y-3">
                <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
                  <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-brand-blue" />
                      Live Map Preview
                    </span>
                    <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block" />
                        New
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                        Selected
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-400 inline-block" />
                        In Dir
                      </span>
                    </div>
                  </div>

                  {/* Explicit CSS height required for @vis.gl/react-google-maps */}
                  <div className="h-[320px] lg:h-[460px] w-full relative bg-slate-100">
                    {GOOGLE_MAPS_KEY ? (
                      <GoogleMap
                        defaultCenter={selectedZone.center}
                        defaultZoom={selectedZone.zoom}
                        mapId="DEMO_MAP_ID"
                        gestureHandling="cooperative"
                        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                        style={{ width: '100%', height: '100%' }}
                      >
                        <MapViewportController
                          zone={selectedZone}
                          places={visibleResults}
                          focusedPlaceId={focusedPlaceId}
                        />
                        {visibleResults.map((place) => {
                          if (typeof place.lat !== 'number' || typeof place.lng !== 'number') {
                            return null;
                          }
                          const dup = getDuplicateMatch(place);
                          const isSelected = Boolean(selectedIds[place.placeId]);
                          const isFocused = focusedPlaceId === place.placeId;

                          const pinBg = dup.isDuplicate
                            ? '#94a3b8'
                            : isFocused
                            ? '#185adb'
                            : isSelected
                            ? '#059669'
                            : '#0284c7';

                          return (
                            <AdvancedMarker
                              key={place.placeId}
                              position={{ lat: place.lat, lng: place.lng }}
                              title={place.name}
                              zIndex={isFocused ? 50 : isSelected ? 20 : 10}
                              onClick={() => focusPlaceAndScroll(place.placeId)}
                            >
                              <Pin
                                background={pinBg}
                                borderColor="#ffffff"
                                glyphColor="#ffffff"
                                scale={isFocused ? 1.2 : 0.95}
                              />
                            </AdvancedMarker>
                          );
                        })}
                      </GoogleMap>
                    ) : (
                      <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center text-xs text-slate-500 gap-2">
                        <MapPin className="w-6 h-6 text-slate-300" />
                        <p>Map preview loads once the Google Maps key is active.</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Compact Compliance Notice */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 flex items-start gap-2.5 text-[11px] text-slate-500 leading-relaxed">
                  <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <p>
                    Saved pros are added to <strong className="text-slate-700">Google Pros</strong> (<code className="text-[10px]">is_recommended: false</code>). Live Google ratings are shown for discovery only and are not stored permanently in your database.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Initial Empty Guidance */}
      {!hasSearched && !isSearching && (
        <div className="bg-slate-50/80 border border-slate-200/80 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center justify-center text-brand-blue shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h5 className="text-sm font-bold text-slate-900">
              1-Click General Discovery across Valencia &amp; Alentours
            </h5>
            <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
              Just pick your <strong>Search Radius</strong> above and click <strong>Launch General Scan</strong>. It automatically searches across your <strong>{discoveryTargets.existingTargets.length} directory categories</strong> plus <strong>{discoveryTargets.newTargets.length} new high-demand categories</strong>, skips every duplicate already in your directory, and lets you bulk-import into Google Pros in one click.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
