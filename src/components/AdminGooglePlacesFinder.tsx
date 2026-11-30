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
  const [query, setQuery] = useState('');
  const [selectedZoneId, setSelectedZoneId] = useState<string>('valencia_metro');
  const [radiusMeters, setRadiusMeters] = useState<number>(25000);
  const [searchLanguage, setSearchLanguage] = useState<'en' | 'es' | 'fr'>('en');
  const [minRating, setMinRating] = useState<string>('');
  const [defaultBatchCategory, setDefaultBatchCategory] = useState<string>('');
  const [hideDuplicates, setHideDuplicates] = useState<boolean>(false);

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

  // Build fast lookup sets for duplicate detection against existing directory professionals
  const existingIndex = useMemo(() => {
    const names: Record<string, ExistingProLite> = {};
    const phones: Record<string, ExistingProLite> = {};
    const hosts: Record<string, ExistingProLite> = {};

    existingPros.forEach((pro) => {
      const n1 = normalizeText(pro.name);
      const n2 = normalizeText(pro.company_name);
      if (n1.length >= 3) names[n1] = pro;
      if (n2.length >= 3) names[n2] = pro;

      const p = normalizePhoneDigits(pro.phone);
      if (p) phones[p] = pro;

      const h = normalizeWebsiteHost(pro.website);
      if (h) hosts[h] = pro;
    });

    return { names, phones, hosts };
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
      return { isDuplicate: false };
    },
    [existingIndex, importedIds]
  );

  const getDraftForPlace = useCallback(
    (place: GooglePlaceCandidate): PlaceDraftOverride => {
      const existing = draftOverrides[place.placeId];
      if (existing) return existing;
      const inferredCategory = inferCategoryFromPlace(
        place,
        defaultBatchCategory,
        existingCategories
      );
      const cityShort = selectedZone.label.split('(')[0].trim();
      return {
        category: inferredCategory,
        languages: inferInitialLanguages(query, place.name),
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
    }

    try {
      const textQuery =
        selectedZone.queryHint &&
        !activeQuery.toLowerCase().includes(selectedZone.queryHint.toLowerCase())
          ? `${activeQuery} ${selectedZone.queryHint}`
          : activeQuery;

      // Primary path: Official Maps JavaScript API Places API (New) Place.searchByText()
      // Works seamlessly with HTTP-referrer-restricted browser keys & AI Studio Demo Keys without CORS issues.
      // Docs: https://developers.google.com/maps/documentation/javascript/place-search?utm_campaign=gmp_mcp_codeassist_v1_aistudio
      if (!isPagination && placesLib?.Place?.searchByText) {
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
            maxResultCount: 20,
            ...(minRating ? { minRating: Number(minRating) } : {}),
          };

          const response = await placesLib.Place.searchByText(jsRequest);
          const rawPlaces = Array.isArray(response?.places) ? response.places : [];

          const mappedPlaces: GooglePlaceCandidate[] = rawPlaces
            .filter(
              (p) =>
                p &&
                p.businessStatus !== 'CLOSED_PERMANENTLY' &&
                Boolean(p.displayName)
            )
            .map((p) => {
              const loc = p.location;
              const lat =
                typeof loc?.lat === 'function'
                  ? loc.lat()
                  : typeof (loc as any)?.lat === 'number'
                  ? (loc as any).lat
                  : null;
              const lng =
                typeof loc?.lng === 'function'
                  ? loc.lng()
                  : typeof (loc as any)?.lng === 'number'
                  ? (loc as any).lng
                  : null;

              return {
                placeId: String(p.id || `${p.displayName}-${lat}-${lng}`),
                name: String(p.displayName || '').trim(),
                formattedAddress: String(p.formattedAddress || '').trim(),
                shortAddress: String(p.formattedAddress || '').trim(),
                lat,
                lng,
                phone: String(p.internationalPhoneNumber || p.nationalPhoneNumber || '').trim(),
                website: String(p.websiteURI || '').trim(),
                googleMapsUri: String(p.googleMapsURI || '').trim(),
                primaryType: String(p.primaryType || '').trim(),
                primaryTypeLabel: String(p.primaryTypeDisplayName || '').trim(),
                types: Array.isArray(p.types) ? p.types : [],
                businessStatus: String(p.businessStatus || 'OPERATIONAL'),
                liveRating: typeof p.rating === 'number' ? p.rating : null,
                liveRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : 0,
              };
            });

          setResults(mappedPlaces);
          setDraftOverrides({});
          setNextPageToken(null);
          if (options?.overrideCategory !== undefined) {
            setDefaultBatchCategory(options.overrideCategory);
          }
          setHasSearched(true);
          return;
        } catch (sdkErr: any) {
          const sdkMsg = String(sdkErr?.message || sdkErr || '');
          const isQuotaErr =
            /RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QuotaExceeded|OverQuota|429/i.test(sdkMsg);
          if (isQuotaErr) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            setSearchError(
              'Google Maps Platform quota reached for today. Please check the banner above for instructions.'
            );
            return;
          }
          // Fall through to server proxy if JS SDK call fails for non-quota reasons
          console.warn('[AdminGooglePlacesFinder] JS Place.searchByText fallback to server proxy:', sdkMsg);
        }
      }

      // Secondary / pagination path: Server-side Places API (New) REST proxy
      const basePayload = isPagination && lastSearchPayload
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

      // Tier 2 Demo Key Quota Defense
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

      if (isPagination) {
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
      } else {
        setResults(incomingPlaces);
        setLastSearchPayload(basePayload);
        setDraftOverrides({});
        if (options?.overrideCategory !== undefined) {
          setDefaultBatchCategory(options.overrideCategory);
        }
      }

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
    setQuery(preset.query);
    setDefaultBatchCategory(preset.category);
    void executeSearch({
      overrideQuery: preset.query,
      overrideCategory: preset.category,
    });
  };

  const visibleResults = useMemo(() => {
    if (!hideDuplicates) return results;
    return results.filter((place) => !getDuplicateMatch(place).isDuplicate);
  }, [results, hideDuplicates, getDuplicateMatch]);

  const selectablePlaces = useMemo(
    () => results.filter((place) => !getDuplicateMatch(place).isDuplicate),
    [results, getDuplicateMatch]
  );

  const selectedPlacesList = useMemo(
    () => selectablePlaces.filter((place) => selectedIds[place.placeId]),
    [selectablePlaces, selectedIds]
  );

  const duplicateCount = results.length - selectablePlaces.length;

  const toggleSelectPlace = (placeId: string) => {
    setSelectedIds((prev) => ({
      ...prev,
      [placeId]: !prev[placeId],
    }));
  };

  const handleSelectAllNew = () => {
    const allSelected =
      selectablePlaces.length > 0 &&
      selectablePlaces.every((p) => selectedIds[p.placeId]);
    if (allSelected) {
      setSelectedIds({});
    } else {
      const next: Record<string, boolean> = {};
      selectablePlaces.forEach((p) => {
        next[p.placeId] = true;
      });
      setSelectedIds(next);
    }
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
              Discover live businesses across Valencia city and surrounding towns, skip existing duplicates automatically, and import into <strong className="text-slate-700">Google Pros</strong>.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-400 self-start sm:self-center">
            Powered by Google Places API (New)
          </span>
        </div>

        {/* Search Form */}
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
              <option value={5000}>5 km (Neighborhood)</option>
              <option value={8000}>8 km (Local town)</option>
              <option value={12000}>12 km (Nearby towns)</option>
              <option value={25000}>25 km (Valencia Metro)</option>
              <option value={35000}>35 km (Wider Province)</option>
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
          {/* Batch Toolbar */}
          <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-slate-900">
                {results.length} found
              </span>
              <span className="text-slate-300">•</span>
              <span className="font-semibold text-emerald-700">
                {selectablePlaces.length} new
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
                  {selectedPlacesList.length === selectablePlaces.length
                    ? 'Clear selection'
                    : `Select all new (${selectablePlaces.length})`}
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
              Start expanding your Valencia &amp; Alentours directory
            </h5>
            <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
              Pick a surrounding town like <strong>L&apos;Eliana</strong>, <strong>Paterna</strong>, <strong>Bétera</strong>, <strong>Alboraya</strong>, <strong>Torrent</strong>, or <strong>Sagunto</strong>, then click any quick profession preset above. You can inspect pins on the map, customize categories and languages, and import multiple Google Pros in one click.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
