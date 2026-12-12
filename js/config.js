// =============================================================================
// Configuration de la synchronisation (Supabase).
// Collez ici l'URL de votre projet et la clé publique « anon »
// (Supabase > Project Settings > API). Voir le README, étape 4.
//
// ⚠️ La clé « anon » est faite pour être publique : elle ne donne accès qu'à ce
// que les règles de sécurité (RLS) autorisent. Ne collez JAMAIS ici la clé
// « service_role » : elle donnerait tous les droits à n'importe qui.
//
// Tant que ces deux valeurs sont vides, le site fonctionne quand même et garde
// les relevés uniquement sur l'appareil.
// =============================================================================
window.CONFIG_NADAL = {
  supabaseUrl: '',      // ex. 'https://abcdefghijkl.supabase.co'
  supabaseAnonKey: '',  // ex. 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9....'
};
