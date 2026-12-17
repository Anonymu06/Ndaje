# DOTS — Déploiement GitHub & Vercel

## Structure à pousser à la racine du dépôt
```
index.html  tailwind.css  sw.js  manifest.json  icon.svg  icon-*.png
api/ask.js            ← doit être dans le dossier api/
vendor/               ← librairies hébergées (Supabase, Word, PDF…), aucune dépendance CDN
supabase_setup.sql
```

## Vercel
1. Importe le dépôt (Framework Preset : Other).
2. Variables d'environnement (Settings → Environment Variables), puis redéploie :
   - `GEMINI_API_KEY` : ta clé Gemini (reste côté serveur).
   - `ACCESS_CODE` : obligatoire. Choisis un code long (12 caractères ou plus).
   - `GEMINI_MODELS` : facultatif, modèles séparés par des virgules (principal puis secours). Défaut : `gemini-3.8-flash`.
3. Clé Gemini : **ne la restreins pas par domaine HTTP** (l'appel part de ton serveur, il serait refusé). Restreins-la par API (Generative Language API uniquement) et surveille le quota dans Google AI Studio.

## Supabase (synchro et partage)
1. Exécute `supabase_setup.sql` dans le SQL Editor. Il est relançable sans risque, y compris sur une base existante.
2. Dans l'app : Réglages → Compte Cloud (URL du projet + clé anon), puis connexion.
3. Teste les 4 rôles avant de partager une vraie réunion : propriétaire, éditeur, observateur, inconnu.
4. Active la confirmation d'email dans Supabase Auth (le partage se base sur l'email du compte).

## Mettre à jour une installation existante
Le cache du service worker passe en `dots-pwa-v4` : au prochain chargement, recharge deux fois la page (ou désinstalle puis réinstalle la PWA sur le téléphone).

## Modifier le design
Le CSS est compilé (`tailwind.css`). Si tu ajoutes de nouvelles classes Tailwind dans `index.html` : `npm install` puis `npm run css`, et pousse le `tailwind.css` régénéré.
