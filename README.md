# Atmospheric

Atmospheric est une application social media/editorial construite avec React, Vite, TypeScript, Tailwind CSS et Firebase. Le projet combine un fil de contenu, des stories a expiration, un editeur de posts avec assistance IA, et une gestion de profil/authentification en temps reel.

Ce README est volontairement detaille pour qu'un collaborateur puisse prendre le projet en main rapidement et comprendre les choix techniques sans avoir a fouiller tout le code.

## Vue d'ensemble

L'application contient les parcours suivants:

- Authentification par email/mot de passe et via Google.
- Fil principal avec posts, likes, commentaires et bookmarks.
- Stories avec expiration logique a 24 heures.
- Editeur de posts avec preview Markdown, upload d'image et aide IA via Gemini.
- Edition du profil utilisateur.
- Page communautaire pour decouvrir et suivre d'autres comptes.

L'application est principalement front-end, avec Firebase comme couche backend serverless.

## Stack technique

- Frontend: React 19 + TypeScript
- Build tool: Vite
- Styling: Tailwind CSS 4
- Animations: motion
- Icones: lucide-react
- Navigation: react-router-dom
- Backend as a service: Firebase Auth + Firestore
- IA de redaction: @google/genai
- Utilitaires: clsx, tailwind-merge, react-markdown

## Prise en main rapide

### Prerequis

- Node.js 18 ou plus recent recommande
- npm
- Un projet Firebase actif
- Une cle Gemini si tu veux utiliser l'assistance IA dans l'editeur de posts

### Installation

```bash
npm install
```

### Configuration locale

Le projet lit la configuration Firebase depuis [firebase-applet-config.json](firebase-applet-config.json). Ce fichier contient les identifiants publics du projet Firebase et est deja consomme par [src/lib/firebase.ts](src/lib/firebase.ts).

Pour l'assistance IA dans l'editeur, ajoute une variable d'environnement locale:

```bash
GEMINI_API_KEY=ta_cle_gemini
```

Place-la dans un fichier [.env.local](.env.local) a la racine du projet.

### Lancement

```bash
npm run dev
```

Ensuite, ouvre l'URL affichee par Vite.

### Verification de qualite

```bash
npm run lint
npm run build
```

## Scripts disponibles

Les scripts declares dans [package.json](package.json) sont les suivants:

- `npm run dev`: lance le serveur de developpement Vite.
- `npm run build`: genere le build de production.
- `npm run preview`: previsualise le build de production.
- `npm run clean`: supprime le dossier `dist`.
- `npm run lint`: lance la verification TypeScript avec `tsc --noEmit`.

## Architecture du projet

### Point d'entree

- [src/main.tsx](src/main.tsx) initialise React et enveloppe l'application dans `AuthProvider`.
- [src/App.tsx](src/App.tsx) definit le router et les routes protegees.

### Authentification

- [src/context/AuthContext.tsx](src/context/AuthContext.tsx) gere l'etat utilisateur.
- A la connexion, le contexte verifie si le document utilisateur existe dans Firestore.
- Si le document n'existe pas, il est cree automatiquement.
- Les donnees utilisateur sont ecoutees en temps reel via `onSnapshot`.

### Acces Firebase

- [src/lib/firebase.ts](src/lib/firebase.ts) initialise Firebase Auth et Firestore.
- Les helpers Firestore sont re-exportes depuis ce fichier pour centraliser les imports.
- La connexion est testee au chargement via `getDocFromServer` sur un document de test.

### Pages principales

- [src/pages/DashboardPage.tsx](src/pages/DashboardPage.tsx): fil principal, stories, posts, lecture de stories.
- [src/pages/StoryEditorPage.tsx](src/pages/StoryEditorPage.tsx): creation de stories.
- [src/pages/EditorPage.tsx](src/pages/EditorPage.tsx): creation de posts, preview Markdown, assistance IA.
- [src/pages/FriendsPage.tsx](src/pages/FriendsPage.tsx): decouverte et follow d'utilisateurs.
- [src/pages/ProfilePage.tsx](src/pages/ProfilePage.tsx): profil utilisateur et posts.
- [src/pages/ProfileEditorPage.tsx](src/pages/ProfileEditorPage.tsx): edition du profil.
- [src/pages/LoginPage.tsx](src/pages/LoginPage.tsx) et [src/pages/RegisterPage.tsx](src/pages/RegisterPage.tsx): parcours auth.

### Composants reutilisables

- [src/components/Layout.tsx](src/components/Layout.tsx): layout global.
- [src/components/Sidebar.tsx](src/components/Sidebar.tsx): navigation principale.
- [src/components/TopBar.tsx](src/components/TopBar.tsx): barre haute.
- [src/components/Button.tsx](src/components/Button.tsx): bouton standardise.
- [src/components/Card.tsx](src/components/Card.tsx): carte standardisee.
- [src/components/Input.tsx](src/components/Input.tsx): champ standardise.

## Model de donnees Firestore

### `users`

Cree et maintenu par le flux d'authentification.

Champs principaux:

- `uid`
- `name`
- `email`
- `handle`
- `avatar`
- `bio`
- `followersCount`
- `followingCount`
- `role`
- `createdAt`

### `posts`

Cree depuis l'editeur de posts.

Champs principaux:

- `authorId`
- `authorName`
- `authorAvatar`
- `title`
- `content`
- `image`
- `tags`
- `isPrivate`
- `likesCount`
- `commentsCount`
- `createdAt`

### `stories`

Cree depuis l'editeur de stories.

Champs principaux:

- `ownerId`
- `ownerName`
- `ownerAvatar`
- `label`
- `image`
- `expiresAt`
- `createdAt`

Note importante: l'application filtre les stories expirees cote client a partir de `expiresAt`. Firestore ne supprime pas automatiquement les documents apres 24h dans l'etat actuel.

### `follows`

Relation de follow entre utilisateurs.

Champs principaux:

- `followerId`
- `followingId`
- `createdAt`

### `likes`

Relation de like pour un post.

Champs principaux:

- `userId`
- `postId`
- `createdAt`

### `comments`

Commentaires sur les posts.

Champs principaux:

- `userId`
- `userName`
- `userAvatar`
- `postId`
- `content`
- `createdAt`

## Regles Firestore

Les regles se trouvent dans [firestore.rules](firestore.rules).

Points a connaitre:

- La lecture est reservee aux utilisateurs authentifies.
- La creation de documents verifie generalement la fraicheur des timestamps avec `isRecent`.
- Les modifications de compteurs sont limitees aux champs attendus.
- Les stories sont protegees par des regles d'authentification et de proprietaire, mais pas par une suppression TTL native.

Si tu modifies les modeles de donnees, il faut presque toujours synchroniser:

- le code TypeScript,
- les regles Firestore,
- et eventuellement les ecrans qui consomment ces donnees.

## Gestion des stories a 24h

Le flux actuel fonctionne ainsi:

1. Une story est creee avec `expiresAt = now + 24h`.
2. Le dashboard recupere les stories depuis Firestore.
3. Les stories expirees sont masquees dans l'UI.
4. Si une story ouverte expire pendant la session, le viewer se ferme.

Si tu veux une vraie suppression physique au bout de 24h, il faudra ajouter un mecanisme backend dedie, par exemple une Cloud Function programmee ou un job planifie.

## Flux IA dans l'editeur

L'editeur de posts utilise `@google/genai` dans [src/pages/EditorPage.tsx](src/pages/EditorPage.tsx).

Points importants:

- La cle Gemini est injectee via `process.env.GEMINI_API_KEY`.
- La valeur est lue dans [vite.config.ts](vite.config.ts) via `loadEnv` et `define`.
- Sans cette variable, la fonction d'assistance IA ne pourra pas fonctionner.

## Conventions de code

- React fonctionnel avec hooks.
- Routes protegees centralisees dans `ProtectedRoute`.
- Acces Firestore centralise dans [src/lib/firebase.ts](src/lib/firebase.ts).
- Gestion d'erreur Firestore standardisee dans les pages qui ecrivent ou lisent la base.
- Style visuel coherent avec Tailwind et les composants maison.

## Points de vigilance pour un contributeur

- Ne pas modifier la configuration Firebase sans verifier l'impact sur `db` et les regles.
- Ne pas oublier de garder les champs `createdAt` et `expiresAt` au format timestamp Firestore.
- Les compteurs `likesCount`, `commentsCount`, `followersCount` et `followingCount` sont relies a la logique applicative et aux regles.
- Les images utilisateur utilisent parfois des URL externes, avec `referrerPolicy="no-referrer"` dans l'UI.

## Depannage rapide

### Les stories apparaissent encore apres 24h

Verifie que les documents disposent bien de `expiresAt`. Si un ancien document n'a pas ce champ, l'UI retombe sur `createdAt + 24h`.

### L'assistance IA ne marche pas

Verifie la presence de `GEMINI_API_KEY` dans [.env.local](.env.local) et relance le serveur de dev.

### Firebase ne repond pas

Verifie que [firebase-applet-config.json](firebase-applet-config.json) pointe vers le bon projet et que Firestore est active.

### Erreurs de compilation TypeScript

Lance:

```bash
npm run lint
```

## Structure resumee

```text
src/
  components/   UI reutilisable
  context/      Auth et etat global
  lib/          Firebase et utilitaires
  pages/        Ecrans metier
```

## Licence

Aucune licence n'est declaree dans le projet pour l'instant.
