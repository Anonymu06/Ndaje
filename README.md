# Ndaje — Déploiement GitHub & Vercel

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
   - Le modèle principal est `gemini-3.8-flash`. `gemini-3.5-flash-lite` sert uniquement de secours en cas d'indisponibilité technique ; il n'est pas utilisé quand Gemini renvoie une limite de quota, afin de ne pas dégrader la qualité. Aucun réglage de modèle n'est requis.
3. Clé Gemini : **ne la restreins pas par domaine HTTP** (l'appel part de ton serveur, il serait refusé). Restreins-la par API (Generative Language API uniquement) et surveille le quota dans Google AI Studio.

## Supabase (synchro et partage)
1. Exécute `supabase_setup.sql` dans le SQL Editor. Il est relançable sans risque, y compris sur une base existante.
2. Les utilisateurs créent un compte dans l'app (nom d'utilisateur, email, mot de passe) ; la configuration publique du projet est intégrée à l'app. Ils n'ont pas à fournir d'URL ni de clé.
3. Teste les 4 rôles avant de partager une vraie réunion : propriétaire, éditeur, observateur, inconnu.
4. Active la confirmation d'email dans Supabase Auth (le partage se base sur l'email du compte).

## Mettre à jour une installation existante
Le cache PWA utilise la version `ndaje-pwa-v18`. Si une ancienne version reste affichée après la mise à jour, ferme puis rouvre l’application.

## Personnalité visuelle
L’identité de Ndaje utilise un emblème robot/orbite, des avatars distincts pour les Dots et une interface sombre aux accents cyan et violets.

## Feuille de route
Les tâches préalables à la commercialisation sont suivies dans [ROADMAP.md](./ROADMAP.md).

## Modifier le design
Le CSS est compilé (`tailwind.css`). Si tu ajoutes de nouvelles classes Tailwind dans `index.html` : `npm install` puis `npm run css`, et pousse le `tailwind.css` régénéré.
