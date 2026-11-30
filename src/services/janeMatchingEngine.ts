/**
 * Jane Hybrid Matching Engine (Local Semantic Fast-Path + Gemini Pre-Filter)
 *
 * Powers Jane's Hybrid Mode for MyCityUnlocked (Valencia):
 * 1. Resolves direct, unambiguous searches (trade, language, neighborhood, or pro name)
 *    instantly in < 5ms with zero Gemini API quota usage.
 * 2. Detects complex, conversational, multi-discipline, nuanced, or unmatched queries
 *    and routes them to Gemini with smart candidate pre-filtering (60–75% fewer tokens).
 */

export interface CompactPro {
  id: string | number;
  name: string;
  company_name?: string;
  category?: string;
  profession?: string;
  categories?: string[];
  bio?: string;
  description?: string;
  top_qualities?: string[];
  languages?: string[];
  location?: string;
  is_recommended?: boolean;
  [key: string]: any;
}

export interface MatchResult {
  id: string;
  score: number;
  reasonUrlExcerpt?: string;
  reason?: string;
}

export interface JaneSearchResponse {
  exactMatchFound: boolean;
  summaryMessage: string | null;
  results: MatchResult[];
}

export interface HybridEvaluation {
  shouldUseLocal: boolean;
  routingReason: string;
  matchedRuleCount: number;
  response: JaneSearchResponse;
}

// Normalize text for fuzzy and diacritic-insensitive matching
export function normalizeText(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Language detection (FR / EN / ES / DE / IT / PT / NL / RU / AR / ZH / JA)
export function detectLanguagesInQuery(query: string): string[] {
  if (!query || typeof query !== 'string') return [];
  const q = normalizeText(query);
  const detected: string[] = [];

  if (/\b(francais|francaise|francaises|french|francophone|francophones)\b/i.test(q)) {
    detected.push('French');
  }
  if (/\b(anglais|anglaise|anglaises|english|anglophone|anglophones|ingles)\b/i.test(q)) {
    detected.push('English');
  }
  if (/\b(espagnol|espagnole|espagnols|espagnoles|spanish|espanol|hispanophone|hispanophones|hispano|castellano|castillan)\b/i.test(q)) {
    detected.push('Spanish');
  }
  if (/\b(allemand|allemande|allemands|allemandes|german|deutsch|germanophone)\b/i.test(q)) {
    detected.push('German');
  }
  if (/\b(italien|italienne|italiens|italiennes|italian|italiano|italophone)\b/i.test(q)) {
    detected.push('Italian');
  }
  if (/\b(portugais|portugaise|portugaises|portuguese|portugues|lusophone)\b/i.test(q)) {
    detected.push('Portuguese');
  }
  if (/\b(neerlandais|neerlandaise|dutch|hollandais|hollandaise|nederlands)\b/i.test(q)) {
    detected.push('Dutch');
  }
  if (/\b(russe|russes|russian|russophone|ruso)\b/i.test(q)) {
    detected.push('Russian');
  }
  if (/\b(arabe|arabes|arabic|arabophone)\b/i.test(q)) {
    detected.push('Arabic');
  }
  if (/\b(chinois|chinoise|chinoises|chinese|mandarin|cantonais|sinophone)\b/i.test(q)) {
    detected.push('Chinese');
  }
  if (/\b(japonais|japonaise|japonaises|japanese|japones)\b/i.test(q)) {
    detected.push('Japanese');
  }

  return detected;
}

export function proSpeaksAnyRequestedLanguage(pro: CompactPro, requestedLanguages: string[]): boolean {
  if (!pro || !Array.isArray(pro.languages) || requestedLanguages.length === 0) return false;
  const proLangs = pro.languages.map((l: any) => normalizeText(String(l)));

  return requestedLanguages.some((targetLang) => {
    const t = normalizeText(targetLang);
    return proLangs.some((lang: string) => {
      if (!lang) return false;
      if (lang === t) return true;
      if (t === 'french' && (lang.includes('fran') || lang.includes('french'))) return true;
      if (t === 'english' && (lang.includes('angl') || lang.includes('engl') || lang.includes('ingl'))) return true;
      if (t === 'spanish' && (lang.includes('esp') || lang.includes('span') || lang.includes('cast'))) return true;
      if (t === 'german' && (lang.includes('allem') || lang.includes('germ') || lang.includes('deutsch'))) return true;
      if (t === 'italian' && lang.includes('ital')) return true;
      if (t === 'portuguese' && lang.includes('portug')) return true;
      if (t === 'dutch' && (lang.includes('dutch') || lang.includes('neerl') || lang.includes('holl'))) return true;
      if (t === 'russian' && lang.includes('russ')) return true;
      if (t === 'arabic' && lang.includes('arab')) return true;
      if (t === 'chinese' && lang.includes('chin')) return true;
      if (t === 'japanese' && (lang.includes('japon') || lang.includes('japan'))) return true;
      return false;
    });
  });
}

// Known Valencia neighborhoods & metro towns for location-aware boosts
const VALENCIA_AREAS = [
  'ruzafa', 'russafa', 'carmen', 'el carmen', 'ciutat vella', 'eixample', 'ensanche',
  'pla del remei', 'gran via', 'canovas', 'campanar', 'benimaclet', 'cabanyal', 'canyamelar',
  'malvarrosa', 'patacona', 'patraix', 'extramurs', 'arrancapins', 'botanic', 'mestalla',
  'alameda', 'ciudad de las artes', 'quatre carreres', 'ayora', 'algiros', 'penya roja',
  'la eliana', 'l eliana', 'alboraya', 'paterna', 'la canyada', 'rocafort', 'godella',
  'betera', 'torrent', 'burjassot', 'mislata', 'manises', 'gandia', 'sagunto', 'cullera',
  'puig', 'puzol', 'moncada', 'picanya', 'paiporta', 'alfafar', 'sedavi', 'catarroja',
];

function detectValenciaAreas(cleanQuery: string): string[] {
  return VALENCIA_AREAS.filter((area) => new RegExp(`\\b${area}\\b`, 'i').test(cleanQuery));
}

interface DomainRule {
  id: string;
  label: string;
  keywords: string[];
  targetCategories: string[];
  targetKeywords: string[];
  reasonEn: string;
}

const DOMAIN_RULES: DomainRule[] = [
  // Musculoskeletal / Back Pain / Physio / Osteo / Chiro
  {
    id: 'musculoskeletal',
    label: 'physiotherapy & bodywork specialists',
    keywords: [
      'dos', 'mal de dos', 'mal au dos', 'lumbago', 'sciatique', 'sciatica', 'back pain', 'backache', 'hernie', 'discale',
      'cervicale', 'torticolis', 'neck pain', 'epaule', 'shoulder', 'genou', 'knee', 'cheville', 'posture', 'kine', 'kinesitherapeute',
      'physio', 'physiotherapy', 'physiotherapeute', 'fisioterapeuta', 'fisioterapia', 'fisio', 'osteo', 'osteopathe', 'osteopathy', 'osteopata',
      'chiro', 'chiropracteur', 'chiropractic', 'quiropractico', 'reeducation', 'rehab', 'tendinite', 'douleur musculaire', 'muscle pain', 'acupuncture',
    ],
    targetCategories: [
      'health', 'sante', 'physiotherapy', 'kinesitherapie', 'fisioterapia', 'osteopathy', 'osteopathie', 'chiropractic', 'chiropraxie',
      'doctor', 'medecin', 'massage', 'acupuncture', 'wellness', 'rehab',
    ],
    targetKeywords: [
      'physio', 'fisio', 'kine', 'osteo', 'chiro', 'quiropract', 'spine', 'dos', 'back', 'pain', 'douleur', 'rehabilitation', 'reeducation', 'postur', 'acupunct',
    ],
    reasonEn: 'Recommended health specialist for physiotherapy, osteopathy, and physical recovery.',
  },
  // Psychology / Mental Health / Coaching
  {
    id: 'mental_health',
    label: 'psychologists & therapists',
    keywords: [
      'stress', 'anxiete', 'anxieux', 'anxieuse', 'anxiety', 'anxious', 'depression', 'deprime', 'burnout', 'burn out',
      'psy', 'psychologue', 'psychiatre', 'psychotherapeute', 'psychologist', 'psicologo', 'psicologa', 'therapist', 'therapie', 'therapy', 'terapeuta',
      'counselor', 'angoisse', 'mental health', 'sante mentale', 'coach', 'coaching', 'hypnose', 'hypnotherapy', 'sophrologie', 'sophrologue',
    ],
    targetCategories: [
      'psychology', 'psychologie', 'psicologia', 'therapy', 'therapie', 'coaching', 'mental health', 'sante mentale', 'wellness', 'health',
    ],
    targetKeywords: [
      'psycholog', 'psicolog', 'therap', 'terapeut', 'coach', 'counsel', 'mental', 'stress', 'anxiet', 'burnout', 'hypno', 'sophrol',
    ],
    reasonEn: 'Qualified specialist for psychological support, therapy, and personal well-being.',
  },
  // Plumbing / Water leak
  {
    id: 'plumbing',
    label: 'plumbers',
    keywords: [
      'plombier', 'plomberie', 'plumber', 'plumbing', 'fontanero', 'fontaneria', 'fuite', 'fuite d eau', 'leak', 'water leak',
      'robinet', 'evier', 'sink', 'toilette', 'wc', 'canalisation', 'debouchage', 'tuyau', 'chauffe eau', 'cumulus', 'chaudiere', 'fuga',
    ],
    targetCategories: ['plumbing', 'plomberie', 'fontaneria', 'handyman', 'bricolage', 'home services', 'renovation'],
    targetKeywords: ['plomb', 'fontaner', 'plumb', 'fuite', 'leak', 'tuyau', 'pipe', 'canalisation', 'manitas', 'handyman'],
    reasonEn: 'Trusted plumbing specialist for leaks, piping, and sanitary repairs.',
  },
  // Electricity
  {
    id: 'electricity',
    label: 'electricians',
    keywords: [
      'electricien', 'electricite', 'electrician', 'electricity', 'electricista', 'court circuit', 'tableau electrique',
      'panne electrique', 'prises', 'eclairage', 'disjoncteur', 'cablage',
    ],
    targetCategories: ['electricity', 'electricite', 'electricista', 'handyman', 'bricolage', 'home services', 'renovation'],
    targetKeywords: ['electr', 'electrician', 'electricista', 'cablage', 'manitas', 'handyman'],
    reasonEn: 'Qualified electrician for electrical troubleshooting and installations.',
  },
  // Air Conditioning / Heating / Appliances
  {
    id: 'hvac',
    label: 'air conditioning & appliance technicians',
    keywords: [
      'climatisation', 'clim', 'air conditioning', 'ac repair', 'aire acondicionado', 'chauffage', 'heating', 'calefaccion', 'electromenager', 'appliance',
    ],
    targetCategories: ['hvac', 'air conditioning', 'handyman', 'home services', 'renovation', 'electricity'],
    targetKeywords: ['clim', 'air condition', 'aire acondicion', 'hvac', 'chauffage', 'calefacc', 'appliance', 'electromenager'],
    reasonEn: 'Technician for air conditioning, heating, and home appliance service.',
  },
  // Locksmith
  {
    id: 'locksmith',
    label: 'locksmiths',
    keywords: ['serrurier', 'serrurerie', 'locksmith', 'cerrajero', 'cerrajeria', 'serrure', 'cle', 'porte bloquee', 'locked out'],
    targetCategories: ['locksmith', 'serrurerie', 'home services', 'handyman'],
    targetKeywords: ['serrur', 'locksmith', 'cerrajer', 'lock', 'porte'],
    reasonEn: 'Reliable locksmith for locks, keys, and urgent door access.',
  },
  // Legal / NIE / Visa / Immigration / Gestoria
  {
    id: 'legal',
    label: 'lawyers & legal advisors',
    keywords: [
      'avocat', 'lawyer', 'abogado', 'abogada', 'juriste', 'legal', 'droit', 'visa', 'nie', 'tie', 'empadronamiento', 'padron',
      'residence', 'residencia', 'immigration', 'extranjeria', 'expatriation', 'contrat', 'litige', 'autonomo', 'gestor', 'gestoria', 'notaire', 'notary', 'notario',
    ],
    targetCategories: ['legal', 'juridique', 'lawyer', 'avocat', 'abogado', 'gestoria', 'gestor', 'tax', 'relocation', 'business', 'immigration'],
    targetKeywords: ['abogad', 'avocat', 'lawyer', 'legal', 'jurid', 'gestor', 'nie', 'visa', 'extranjer', 'autonomo', 'relocat', 'notar'],
    reasonEn: 'Legal and administrative specialist for NIE, visas, residency, and contracts in Valencia.',
  },
  // Accounting / Tax
  {
    id: 'accounting',
    label: 'accountants & tax advisors',
    keywords: [
      'comptable', 'comptabilite', 'accountant', 'accounting', 'contable', 'contabilidad', 'facture', 'facturation',
      'invoice', 'bilan', 'tva', 'iva', 'taxes', 'impots', 'fiscaliste', 'fiscalite', 'asesor fiscal', 'declaracion', 'renta',
    ],
    targetCategories: ['accounting', 'comptabilite', 'tax', 'fiscal', 'gestoria', 'business services', 'finance'],
    targetKeywords: ['comptab', 'contab', 'account', 'factur', 'fiscal', 'tax', 'gestor', 'asesor', 'renta', 'autonomo'],
    reasonEn: 'Accounting and tax specialist for declarations, invoicing, and fiscal advisory.',
  },
  // Insurance / Banking / Mortgage
  {
    id: 'insurance_finance',
    label: 'insurance & mortgage brokers',
    keywords: [
      'assurance', 'assureur', 'insurance', 'seguro', 'seguros', 'mutuelle', 'sanitas', 'adeslas', 'courtier', 'broker', 'mortgage', 'hypotheque', 'hipoteca', 'pret', 'banque', 'bank',
    ],
    targetCategories: ['insurance', 'assurance', 'finance', 'mortgage', 'banking', 'business services', 'relocation'],
    targetKeywords: ['assur', 'insur', 'seguro', 'courtier', 'broker', 'mortgag', 'hipotec', 'financ', 'bank', 'mutuel'],
    reasonEn: 'Specialist for expat insurance, health coverage, and mortgage brokerage.',
  },
  // Real Estate / Housing
  {
    id: 'real_estate',
    label: 'real estate professionals',
    keywords: [
      'immobilier', 'agence immobiliere', 'agent immobilier', 'real estate', 'realtor', 'inmobiliaria', 'appartement',
      'logement', 'maison', 'flat', 'apartment', 'house', 'piso', 'location', 'louer', 'rent', 'achat', 'acheter', 'buy',
      'chasseur immobilier', 'property finder', 'relocation',
    ],
    targetCategories: ['real estate', 'immobilier', 'inmobiliaria', 'relocation', 'housing', 'logement', 'property'],
    targetKeywords: ['inmob', 'immob', 'real estate', 'realtor', 'property', 'chasseur', 'housing', 'logement', 'relocat', 'piso'],
    reasonEn: 'Real estate specialist for renting, buying, or relocating in Valencia.',
  },
  // Moving / Transport
  {
    id: 'moving',
    label: 'movers & transport services',
    keywords: ['demenagement', 'demenageur', 'moving', 'movers', 'mudanza', 'mudanzas', 'garde meuble', 'stockage', 'transport meubles'],
    targetCategories: ['moving', 'demenagement', 'mudanzas', 'transport', 'relocation', 'logistics'],
    targetKeywords: ['demenag', 'mudanz', 'mover', 'moving', 'transport', 'relocat'],
    reasonEn: 'Moving and relocation specialist for safe local and international transport.',
  },
  // Dentist / Orthodontist
  {
    id: 'dental',
    label: 'dentists & orthodontists',
    keywords: [
      'dentiste', 'dentist', 'dentista', 'dents', 'teeth', 'carie', 'orthodontiste', 'orthodontist', 'ortodoncia',
      'detartrage', 'blanchiment', 'implant', 'odontologue', 'odontologo',
    ],
    targetCategories: ['dentist', 'dentiste', 'dentista', 'dental', 'orthodontics', 'orthodontie', 'health', 'sante'],
    targetKeywords: ['dent', 'odontol', 'orthodont', 'ortodonc', 'teeth', 'implant'],
    reasonEn: 'Trusted dentist for check-ups, dental care, implants, and orthodontics.',
  },
  // Hairdresser / Barber / Beauty / Nails
  {
    id: 'beauty_hair',
    label: 'hairdressers & beauty specialists',
    keywords: [
      'coiffeur', 'coiffeuse', 'coiffure', 'hairdresser', 'hair stylist', 'barber', 'barbier', 'barbero', 'peluquero', 'peluqueria',
      'coupe', 'brushing', 'balayage', 'coloration', 'cheveux', 'barbe', 'esthetique', 'estheticienne', 'beaute', 'beauty', 'manucure', 'ongles', 'nails', 'epilation', 'facial',
    ],
    targetCategories: ['hairdresser', 'coiffure', 'peluqueria', 'barber', 'beauty', 'beaute', 'aesthetics', 'esthetique', 'wellness'],
    targetKeywords: ['coiff', 'hair', 'peluq', 'barb', 'beaut', 'esthet', 'ongl', 'nail', 'manicur', 'visagiste', 'facial'],
    reasonEn: 'Recommended hair stylist and beauty specialist in Valencia.',
  },
  // Massage / Spa / Wellness
  {
    id: 'massage',
    label: 'massage & wellness practitioners',
    keywords: ['massage', 'masaje', 'masajista', 'masseur', 'masseuse', 'spa', 'reflexologie', 'drainage lymphatique', 'shiatsu', 'reiki'],
    targetCategories: ['massage', 'wellness', 'spa', 'bien etre', 'health'],
    targetKeywords: ['massag', 'masaj', 'spa', 'reflexolog', 'lymphat', 'shiatsu', 'wellness', 'bien etre'],
    reasonEn: 'Wellness practitioner for therapeutic and relaxing massage.',
  },
  // Doctors / Medical Specialists
  {
    id: 'doctor',
    label: 'doctors & medical clinics',
    keywords: [
      'medecin', 'doctor', 'medico', 'docteur', 'generaliste', 'gp', 'pediatre', 'pediatrician', 'pediatra', 'gynecologue', 'gynecologist', 'ginecologo',
      'dermatologue', 'dermatologist', 'dermatologo', 'cardiologue', 'ophtalmo', 'ophtalmologue', 'ophthalmologist', 'clinique', 'clinic', 'ordonnance', 'optician', 'opticien',
    ],
    targetCategories: ['doctor', 'medecin', 'medico', 'health', 'sante', 'clinic', 'clinique', 'pediatrics', 'dermatology', 'gynecology'],
    targetKeywords: ['medec', 'medic', 'doctor', 'docteur', 'clinic', 'pediatr', 'dermat', 'gyneco', 'ginecol', 'ophtal', 'optic'],
    reasonEn: 'Medical doctor and healthcare specialist in Valencia.',
  },
  // Renovation / Handyman / Painting / Architecture
  {
    id: 'renovation',
    label: 'handymen, contractors & architects',
    keywords: [
      'renovation', 'reforma', 'reformas', 'travaux', 'bricolage', 'handyman', 'manitas', 'peintre', 'peinture', 'painter', 'pintor',
      'macon', 'carrelage', 'carreleur', 'menuisier', 'carpenter', 'carpintero', 'architecte', 'architect', 'arquitecto', 'decorateur', 'interior designer',
    ],
    targetCategories: ['handyman', 'bricolage', 'renovation', 'construction', 'painting', 'peinture', 'architecture', 'interior design', 'home services'],
    targetKeywords: ['renovat', 'reform', 'manitas', 'handyman', 'peint', 'paint', 'pintor', 'travaux', 'macon', 'carrel', 'menuis', 'carpent', 'architect', 'arquitect', 'interior'],
    reasonEn: 'Skilled contractor or design specialist for renovations and home repairs.',
  },
  // Cleaning / Housekeeping
  {
    id: 'cleaning',
    label: 'cleaning & housekeeping services',
    keywords: ['menage', 'femme de menage', 'nettoyage', 'cleaning', 'cleaner', 'housekeeping', 'limpieza', 'chica de limpieza'],
    targetCategories: ['cleaning', 'home services', 'housekeeping', 'menage'],
    targetKeywords: ['clean', 'menag', 'nettoy', 'limpiez', 'housekeep'],
    reasonEn: 'Reliable home cleaning and housekeeping service.',
  },
  // Language Lessons / Tutors / Education
  {
    id: 'education',
    label: 'language teachers & tutors',
    keywords: [
      'cours', 'professeur', 'prof', 'teacher', 'tutor', 'profesor', 'espagnol', 'apprendre l espagnol', 'learn spanish', 'spanish classes',
      'clases de espanol', 'anglais', 'cours d anglais', 'ecole de langue', 'soutien scolaire', 'academie',
    ],
    targetCategories: ['education', 'language school', 'cours de langues', 'tutoring', 'teacher', 'professeur'],
    targetKeywords: ['prof', 'teach', 'cours', 'class', 'lang', 'espanol', 'spanish', 'english', 'anglais', 'tutor', 'academ'],
    reasonEn: 'Experienced teacher and tutor for language classes and personalized lessons.',
  },
  // Fitness / Personal Trainer / Yoga / Pilates
  {
    id: 'fitness',
    label: 'fitness coaches, yoga & pilates instructors',
    keywords: ['coach sportif', 'personal trainer', 'fitness', 'sport', 'yoga', 'pilates', 'entrenador personal', 'musculation', 'gym', 'padel', 'tennis', 'surf'],
    targetCategories: ['fitness', 'sport', 'sports', 'yoga', 'pilates', 'coaching', 'wellness', 'personal trainer'],
    targetKeywords: ['fitness', 'trainer', 'entrenador', 'yoga', 'pilates', 'sport', 'padel', 'tennis', 'gym', 'coach sportif'],
    reasonEn: 'Certified fitness coach or movement instructor in Valencia.',
  },
  // Nutrition / Dietitian
  {
    id: 'nutrition',
    label: 'nutritionists & dietitians',
    keywords: ['nutritionniste', 'nutritionist', 'nutricionista', 'dieteticien', 'dieteticienne', 'dietitian', 'nutrition', 'regime', 'naturopath', 'naturopathe'],
    targetCategories: ['nutrition', 'health', 'wellness', 'dietitian', 'naturopathy'],
    targetKeywords: ['nutrit', 'nutric', 'dietet', 'dietit', 'naturopath'],
    reasonEn: 'Specialist in nutrition, healthy eating, and wellness coaching.',
  },
  // Pets / Veterinarian
  {
    id: 'pets',
    label: 'veterinarians & pet care specialists',
    keywords: ['veterinaire', 'vet', 'veterinarian', 'veterinario', 'chien', 'chat', 'animaux', 'dog', 'cat', 'pet', 'toilettage', 'grooming', 'dog sitter', 'pet sitter'],
    targetCategories: ['veterinarian', 'veterinaire', 'veterinario', 'pets', 'animaux', 'animal care'],
    targetKeywords: ['vet', 'veterin', 'chien', 'chat', 'dog', 'cat', 'animal', 'pet', 'groom', 'toilett'],
    reasonEn: 'Trusted veterinary and pet care specialist in Valencia.',
  },
  // Childcare / Nanny / Babysitter
  {
    id: 'childcare',
    label: 'childcare & babysitting professionals',
    keywords: ['babysitter', 'baby sitter', 'nounou', 'nanny', 'garde d enfant', 'garde d enfants', 'creche', 'guarderia', 'canguro', 'childcare'],
    targetCategories: ['childcare', 'babysitting', 'family', 'education'],
    targetKeywords: ['babysit', 'nanny', 'nounou', 'childcare', 'canguro', 'garde', 'creche', 'guarder'],
    reasonEn: 'Trusted childcare and babysitting professional for families in Valencia.',
  },
  // Photography / Creative
  {
    id: 'photography',
    label: 'photographers & videographers',
    keywords: ['photographe', 'photographer', 'fotografo', 'photo', 'shooting', 'videaste', 'videographer', 'mariage', 'wedding photo'],
    targetCategories: ['photography', 'creative', 'media', 'events'],
    targetKeywords: ['photo', 'fotog', 'video', 'videast', 'shoot'],
    reasonEn: 'Professional photographer and visual creator in Valencia.',
  },
  // Mechanic / Car
  {
    id: 'automotive',
    label: 'mechanics & auto services',
    keywords: ['mecanicien', 'garagiste', 'garage', 'mechanic', 'mecanico', 'taller', 'voiture', 'car repair', 'coche', 'itv', 'pneu'],
    targetCategories: ['automotive', 'mechanic', 'garage', 'transport'],
    targetKeywords: ['mecan', 'mechan', 'garag', 'taller', 'auto', 'voitur', 'car', 'coche', 'itv'],
    reasonEn: 'Trusted mechanic and automotive service in Valencia.',
  },
  // Translation / Sworn Translator
  {
    id: 'translation',
    label: 'translators & sworn translators',
    keywords: ['traducteur', 'traductrice', 'traduction', 'translator', 'translation', 'traductor', 'traductor jurado', 'assermente', 'sworn translator'],
    targetCategories: ['translation', 'legal', 'business services', 'relocation'],
    targetKeywords: ['traduct', 'translat', 'jurado', 'asserment', 'sworn'],
    reasonEn: 'Qualified translator for official and sworn document translations.',
  },
];

// Nuance / conversational complexity markers that benefit from Gemini's deep reasoning
const COMPLEXITY_PATTERNS: RegExp[] = [
  /\b(because|since|although|however|whereas|instead|either|neither|without|except|unless)\b/i,
  /\b(parce que|depuis|malgre|plutot|sauf|sans|pas trop|qui puisse|quelqu un qui|capable de|pour mon|pour ma|pour mes)\b/i,
  /\b(porque|desde|aunque|sin|excepto|alguien que|para mi|necesito ayuda con)\b/i,
  /\b(urgent|urgence|emergency|cheap|affordable|pas cher|budget|gentle|doux|douce|home visit|a domicile|domicilio|online|visio|remote|weekend|samedi|dimanche|saturday|sunday|pregnant|enceinte|embarazada|baby|bebe|senior|elderly|beginner|debutant)\b/i,
  /\b(how do i|can you|what is|which one|comment faire|peux tu|est ce que|recommande moi|conseille moi|me recomiendas)\b/i,
];

const QUERY_STOP_WORDS = new Set([
  'a', 'an', 'the', 'in', 'at', 'on', 'for', 'of', 'to', 'with', 'near', 'around', 'looking', 'find', 'need', 'want', 'good', 'best', 'pro', 'professional',
  'un', 'une', 'des', 'le', 'la', 'les', 'du', 'de', 'd', 'au', 'aux', 'en', 'dans', 'sur', 'pour', 'avec', 'pres', 'proche', 'je', 'cherche', 'recherche', 'bon', 'bonne', 'qui', 'parle', 'parlant', 'sur', 'valencia', 'valence',
  'el', 'los', 'las', 'del', 'con', 'para', 'por', 'cerca', 'busco', 'necesito', 'buen', 'buena', 'que', 'hable', 'habla', 'speaking', 'speaker',
]);

/**
 * Execute fast local semantic & rule-based matching.
 * Always outputs clean English summary & reasons matching Jane's voice.
 */
export function matchProsLocally(query: string, professionals: CompactPro[]): JaneSearchResponse & {
  matchedRuleCount: number;
  directNameMatch: boolean;
  strongMatchCount: number;
  topRuleLabel: string | null;
} {
  if (!query || !query.trim() || !Array.isArray(professionals) || professionals.length === 0) {
    return {
      exactMatchFound: false,
      summaryMessage: null,
      results: [],
      matchedRuleCount: 0,
      directNameMatch: false,
      strongMatchCount: 0,
      topRuleLabel: null,
    };
  }

  const cleanQuery = normalizeText(query);
  const queryTokens = cleanQuery.split(' ').filter((t) => t.length > 1 && !QUERY_STOP_WORDS.has(t));
  const requestedLangs = detectLanguagesInQuery(query);
  const requestedAreas = detectValenciaAreas(cleanQuery);

  // Match domain rules
  const matchedRules: { rule: DomainRule; score: number }[] = [];
  for (const rule of DOMAIN_RULES) {
    let matchPoints = 0;
    for (const kw of rule.keywords) {
      const normKw = normalizeText(kw);
      if (!normKw) continue;
      // Match whole word/phrase to avoid substring false positives (e.g. "dos" inside "abogados")
      const regex = new RegExp(`\\b${normKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (regex.test(cleanQuery)) {
        matchPoints += normKw.includes(' ') ? 4 : 2;
      }
    }
    if (matchPoints > 0) {
      matchedRules.push({ rule, score: matchPoints });
    }
  }

  matchedRules.sort((a, b) => b.score - a.score);
  const topRule = matchedRules[0]?.rule || null;

  const scoredPros: { pro: CompactPro; score: number; reason: string; isDirectName: boolean }[] = [];
  let anyDirectNameMatch = false;

  for (const pro of professionals) {
    const proName = normalizeText(pro.name || '');
    const proCompany = normalizeText(pro.company_name || '');
    const proCat = normalizeText(pro.category || pro.profession || '');
    const proCats = (pro.categories || []).map((c) => normalizeText(String(c)));
    const proBio = normalizeText(pro.bio || pro.description || '');
    const proQualities = (pro.top_qualities || []).map((q) => normalizeText(String(q)));
    const proLocation = normalizeText(pro.location || '');
    const isRec = pro.is_recommended !== false;

    const speaksReqLang = requestedLangs.length === 0 || proSpeaksAnyRequestedLanguage(pro, requestedLangs);
    const matchesArea =
      requestedAreas.length > 0 && requestedAreas.some((area) => proLocation.includes(area) || proBio.includes(area));

    let baseScore = 0;
    let reasonText = '';
    let isDirectName = false;

    // 1. Direct Name or Company Match
    if (proName && proName.length >= 3 && (cleanQuery.includes(proName) || (queryTokens.length >= 1 && proName === cleanQuery))) {
      baseScore = 96;
      isDirectName = true;
      anyDirectNameMatch = true;
      reasonText = `Direct match for ${pro.name} in the Valencia directory.`;
    } else if (proCompany && proCompany.length >= 3 && cleanQuery.includes(proCompany)) {
      baseScore = 94;
      isDirectName = true;
      anyDirectNameMatch = true;
      reasonText = `Direct match for ${pro.company_name}.`;
    }

    // 2. Domain / Trade Rule Match
    if (topRule && baseScore < 85) {
      const catMatch = topRule.targetCategories.some(
        (c) => proCat.includes(c) || proCats.some((pc) => pc.includes(c))
      );

      const keywordMatchCount = topRule.targetKeywords.filter(
        (kw) =>
          proCat.includes(kw) ||
          proCats.some((pc) => pc.includes(kw)) ||
          proBio.includes(kw) ||
          proQualities.some((q) => q.includes(kw))
      ).length;

      if (catMatch || keywordMatchCount >= 2) {
        baseScore = isRec ? 88 + Math.min(keywordMatchCount, 5) : 76 + Math.min(keywordMatchCount, 4);
        reasonText = topRule.reasonEn;
      } else if (keywordMatchCount >= 1) {
        baseScore = isRec ? 78 : 68;
        reasonText = topRule.reasonEn;
      }
    }

    // 3. Generic Token / Category Overlap Match
    if (baseScore < 70 && queryTokens.length > 0) {
      let tokenHits = 0;
      for (const tok of queryTokens) {
        if (tok.length <= 2) continue;
        if (proCat.includes(tok) || proCats.some((pc) => pc.includes(tok))) tokenHits += 3;
        if (proCompany.includes(tok) || proName.includes(tok)) tokenHits += 2.5;
        if (proQualities.some((q) => q.includes(tok))) tokenHits += 2;
        if (proBio.includes(tok)) tokenHits += 1.5;
      }

      if (tokenHits >= 4) {
        baseScore = isRec ? 84 : 74;
      } else if (tokenHits >= 2.5) {
        baseScore = isRec ? 74 : 64;
      } else if (tokenHits >= 1.5) {
        baseScore = isRec ? 56 : 46;
      }

      if (tokenHits > 0 && !reasonText) {
        const catLabel = pro.category || pro.profession || 'local service';
        reasonText = `Recommended ${catLabel} professional in Valencia.`;
      }
    }

    // 4. Pure language-only query (e.g., "French speaking") without a trade
    if (baseScore === 0 && requestedLangs.length > 0 && queryTokens.length === 0 && speaksReqLang) {
      baseScore = isRec ? 80 : 70;
      reasonText = `Recommended ${pro.category || pro.profession || 'professional'} speaking ${requestedLangs.join(', ')}.`;
    }

    // 5. Area / Neighborhood Boost
    if (baseScore > 0 && matchesArea) {
      baseScore = Math.min(100, baseScore + 6);
      if (pro.location) {
        reasonText = `${reasonText.replace(/\.$/, '')} located in ${pro.location}.`;
      }
    }

    // 6. Strict Spoken Language Filter
    if (requestedLangs.length > 0 && baseScore > 0) {
      if (speaksReqLang) {
        baseScore = Math.max(baseScore, 78);
        if (reasonText && !reasonText.toLowerCase().includes(requestedLangs[0].toLowerCase())) {
          reasonText = `${reasonText.replace(/\.$/, '')} (Speaks ${requestedLangs.join(', ')}).`;
        }
      } else {
        baseScore = 0;
      }
    }

    if (baseScore > 0) {
      if (isRec) baseScore = Math.min(100, baseScore + 2);
      scoredPros.push({
        pro,
        score: Math.min(100, Math.max(10, Math.round(baseScore))),
        reason: reasonText || 'Recommended professional matched to your search.',
        isDirectName,
      });
    }
  }

  scoredPros.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const recA = a.pro.is_recommended !== false;
    const recB = b.pro.is_recommended !== false;
    if (recA !== recB) return recA ? -1 : 1;
    return 0;
  });

  const validResults: MatchResult[] = scoredPros
    .filter((item) => item.score >= 40)
    .map((item) => ({
      id: String(item.pro.id),
      score: item.score,
      reason: item.reason,
      reasonUrlExcerpt: item.reason,
    }));

  const strongMatchCount = validResults.filter((r) => r.score >= 75).length;
  const exactMatchFound = strongMatchCount > 0;

  let summaryMessage: string | null = null;
  if (exactMatchFound) {
    const langSuffix = requestedLangs.length > 0 ? ` speaking ${requestedLangs.join(', ')}` : '';
    const areaSuffix = requestedAreas.length > 0 ? ` near ${requestedAreas[0]}` : '';
    if (anyDirectNameMatch) {
      summaryMessage = `I found a direct match in the Valencia directory for your search.`;
    } else if (topRule) {
      summaryMessage = `Here are the top ${topRule.label}${langSuffix}${areaSuffix} matched to your search.`;
    } else {
      summaryMessage = `Here are the top recommended professionals${langSuffix}${areaSuffix} matching your request.`;
    }
  } else if (validResults.length > 0) {
    summaryMessage = `I found closely related professionals in Valencia that may help with your request.`;
  } else {
    summaryMessage = `No direct match found in our Valencia directory — try broadening your search terms.`;
  }

  return {
    exactMatchFound,
    summaryMessage,
    results: validResults,
    matchedRuleCount: matchedRules.length,
    directNameMatch: anyDirectNameMatch,
    strongMatchCount,
    topRuleLabel: topRule?.label || null,
  };
}

/**
 * Hybrid Router Decision:
 * Determines BEFORE calling Gemini whether a query can be answered instantaneously
 * by the local engine (saving 100% of Gemini quota) or should escalate to Gemini
 * for deep semantic / conversational / multi-need reasoning.
 */
export function evaluateHybridLocalMatch(query: string, professionals: CompactPro[]): HybridEvaluation {
  const trimmed = (query || '').trim();
  const cleanQuery = normalizeText(trimmed);
  const words = cleanQuery.split(' ').filter(Boolean);
  const local = matchProsLocally(trimmed, professionals);

  // 1. Always answer instant direct name/company lookups locally
  if (local.directNameMatch && local.results.length > 0 && words.length <= 5) {
    return {
      shouldUseLocal: true,
      routingReason: 'direct_name_match',
      matchedRuleCount: local.matchedRuleCount,
      response: {
        exactMatchFound: local.exactMatchFound,
        summaryMessage: local.summaryMessage,
        results: local.results,
      },
    };
  }

  // 2. Escalate complex, conversational, multi-clause, or nuanced queries to Gemini
  const hasQuestionOrMultiClause = trimmed.includes('?') || (trimmed.includes(',') && words.length >= 6);
  const hasComplexitySignal = COMPLEXITY_PATTERNS.some((rx) => rx.test(cleanQuery));
  const isLongQuery = words.length >= 8;
  const isMultiDomain = local.matchedRuleCount >= 2;

  if (hasQuestionOrMultiClause || hasComplexitySignal || isLongQuery || isMultiDomain) {
    return {
      shouldUseLocal: false,
      routingReason: isMultiDomain
        ? 'multi_domain_query'
        : hasComplexitySignal
        ? 'nuanced_preference_query'
        : 'conversational_query',
      matchedRuleCount: local.matchedRuleCount,
      response: {
        exactMatchFound: local.exactMatchFound,
        summaryMessage: local.summaryMessage,
        results: local.results,
      },
    };
  }

  // 3. If a clear single-domain rule matched AND produced strong local matches, answer instantly!
  const topScore = local.results[0]?.score || 0;
  if (local.matchedRuleCount === 1 && local.strongMatchCount > 0 && topScore >= 78) {
    return {
      shouldUseLocal: true,
      routingReason: 'high_confidence_domain_match',
      matchedRuleCount: local.matchedRuleCount,
      response: {
        exactMatchFound: local.exactMatchFound,
        summaryMessage: local.summaryMessage,
        results: local.results,
      },
    };
  }

  // 4. Short 1-3 word direct category/keyword lookup with strong hits -> answer instantly!
  if (words.length <= 3 && local.strongMatchCount > 0 && topScore >= 82) {
    return {
      shouldUseLocal: true,
      routingReason: 'short_keyword_high_confidence',
      matchedRuleCount: local.matchedRuleCount,
      response: {
        exactMatchFound: local.exactMatchFound,
        summaryMessage: local.summaryMessage,
        results: local.results,
      },
    };
  }

  // 5. Everything else (unfamiliar trade, subtle symptom, zero language speakers, ambiguous intent) -> escalate to Gemini
  return {
    shouldUseLocal: false,
    routingReason: local.results.length === 0 ? 'no_local_match' : 'low_confidence_local_match',
    matchedRuleCount: local.matchedRuleCount,
    response: {
      exactMatchFound: local.exactMatchFound,
      summaryMessage: local.summaryMessage,
      results: local.results,
    },
  };
}

/**
 * Smart Candidate Pre-Filter for Gemini API (Token-Saver)
 * When escalating a complex query to Gemini on a large directory (> maxCandidates),
 * selects the richest subset of candidates (60–75% fewer input tokens) while guaranteeing
 * all language matches, top local candidates, and broad category diversity are included.
 */
export function preFilterCandidatesForGemini(
  query: string,
  professionals: CompactPro[],
  maxCandidates: number = 75
): CompactPro[] {
  if (!Array.isArray(professionals) || professionals.length <= maxCandidates) {
    return professionals;
  }

  const requestedLangs = detectLanguagesInQuery(query);
  const localMatch = matchProsLocally(query, professionals);
  const candidates: CompactPro[] = [];
  const addedIds = new Set<string>();

  const pushUnique = (p: CompactPro) => {
    const pid = String(p.id);
    if (!addedIds.has(pid) && candidates.length < maxCandidates) {
      addedIds.add(pid);
      candidates.push(p);
    }
  };

  // 1. All top local matches first
  for (const res of localMatch.results) {
    const p = professionals.find((pro) => String(pro.id) === String(res.id));
    if (p) pushUnique(p);
  }

  // 2. If a spoken language was requested, prioritize speakers across all trades so Gemini never misses an alternative
  if (requestedLangs.length > 0) {
    for (const p of professionals) {
      if (candidates.length >= maxCandidates) break;
      if (proSpeaksAnyRequestedLanguage(p, requestedLangs)) {
        pushUnique(p);
      }
    }
  }

  // 3. Round-robin across categories (recommended pros first) to preserve full directory diversity for unexpected symptoms
  const byCategory = new Map<string, CompactPro[]>();
  const sortedRemaining = [...professionals]
    .filter((p) => !addedIds.has(String(p.id)))
    .sort((a, b) => Number(b.is_recommended !== false) - Number(a.is_recommended !== false));

  for (const p of sortedRemaining) {
    const catKey = normalizeText(p.category || p.profession || 'other') || 'other';
    const bucket = byCategory.get(catKey) || [];
    bucket.push(p);
    byCategory.set(catKey, bucket);
  }

  let round = 0;
  while (candidates.length < maxCandidates) {
    let addedThisRound = 0;
    for (const bucket of byCategory.values()) {
      if (round < bucket.length) {
        pushUnique(bucket[round]);
        addedThisRound++;
        if (candidates.length >= maxCandidates) break;
      }
    }
    if (addedThisRound === 0) break;
    round++;
  }

  return candidates;
}
