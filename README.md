# Atmospheric

Application sociale/editoriale construite avec React, Vite, TypeScript et Firebase.

Cette version du README reflete l'etat actuel du projet (avril 2026), notamment les changements recents autour du systeme d'amis, des invitations, du blocage, de la visibilite des posts et des stories 24h.

## Sommaire

1. Vue d'ensemble
2. Nouveautes recentes
3. Stack technique
4. Installation et lancement
5. Configuration
6. Scripts npm
7. Fonctionnalites par ecran
8. Modele de donnees Firestore
9. Regles Firestore
10. Limitations et points d'attention

## Vue d'ensemble

Atmospheric propose:

- Authentification email/mot de passe et Google.
- Fil d'actualite centre sur les relations d'amitie.
- Gestion des posts (creation, edition, suppression).
- Stories avec expiration logique a 24h.
- Commentaires et likes en temps reel.
- Module social complet: invitations, amis, blocage.
- Edition de profil.
- Assistance IA dans l'editeur de post via Gemini.

L'application est front-end, avec Firebase (Auth + Firestore) comme backend serverless.

## Nouveautes recentes

Les changements importants recemment integres:

- Passage d'un feed public a un feed social filtre.
  Les posts visibles sont limites a:
  - ses propres posts,
  - les posts publics de ses amis,
  - hors relations bloquees.
- Ajout du graphe social et de la moderation utilisateur:
  - `friendRequests` (invitation en attente/acceptee/rejetee),
  - `friends` (relation d'amitie),
  - `blocks` (blocage unilateral).
- Ajout du parametre `allowComments` sur les posts.
  Un auteur peut desactiver les commentaires lors de la creation/edition.
- Renforcement des regles Firestore:
  - lecture des posts conditionnee a la relation d'amitie et au blocage,
  - creation de commentaires conditionnee par `allowComments`,
  - acces controle pour les collections sociales (`friendRequests`, `friends`, `blocks`).
- Stories 24h: expiration toujours geree cote UI via `expiresAt` (ou fallback `createdAt + 24h`).

## Stack technique

- React 19
- TypeScript
- Vite 6
- Tailwind CSS 4
- motion
- react-router-dom 7
- Firebase Auth + Firestore
- react-markdown
- @google/genai (Gemini)

## Installation et lancement

### Prerequis

- Node.js 18+
- npm
- Projet Firebase actif
- Cle Gemini (optionnel, pour l'assistance IA)

### Installation

```bash
npm install
```

### Demarrage

```bash
npm run dev
```

### Verification

```bash
npm run lint
npm run build
```

## Configuration

### Firebase

La configuration Firebase est lue dans `firebase-applet-config.json`.

Initialisation principale dans `src/lib/firebase.ts`:

- `auth` pour l'authentification,
- `db` pour Firestore (avec `firestoreDatabaseId`),
- re-export des helpers Firestore/Auth utilises dans l'app.

### Variable IA Gemini

Ajouter dans `.env.local`:

```bash
GEMINI_API_KEY=ta_cle
```

La variable est injectee dans le build via `vite.config.ts` avec:

- `process.env.GEMINI_API_KEY`

## Scripts npm

Scripts declares dans `package.json`:

- `npm run dev`: serveur de dev Vite
- `npm run build`: build production
- `npm run preview`: preview du build
- `npm run clean`: suppression du dossier dist
- `npm run lint`: verification TypeScript (`tsc --noEmit`)

## Fonctionnalites par ecran

### Auth

- `src/pages/LoginPage.tsx`
  - login email/password
  - login Google
- `src/pages/RegisterPage.tsx`
  - inscription email/password avec prenom/nom/handle
  - inscription Google
- `src/context/AuthContext.tsx`
  - synchronisation temps reel du document utilisateur
  - creation automatique du doc `users/{uid}` si absent

### Dashboard

`src/pages/DashboardPage.tsx`

- Reel de stories + viewer.
- Feed des posts selon les relations sociales.
- Like/unlike en temps reel (`likes`).
- Commentaires en temps reel (`comments`) si autorises.
- Suggestions d'utilisateurs avec envoi d'invitation.
- Prise en compte des blocages (masquage des contenus).

### Posts

`src/pages/EditorPage.tsx`

- Creation et edition de posts.
- Markdown + preview.
- Upload image en base64 (limite 800KB) ou URL.
- Choix de tags.
- Parametres:
  - `isPrivate`
  - `allowComments`
- Assistance IA Gemini:
  - suggestion de titre,
  - generation de contenu,
  - amelioration de contenu existant.

`src/pages/ProfilePage.tsx`

- Liste des posts de l'utilisateur.
- Edition/suppression rapide d'un post.

### Social (amis, invitations, blocage)

`src/pages/FriendsPage.tsx`

- Onglets: Discover, Requests, Friends, Blocked.
- Envoi/annulation d'invitation.
- Acceptation/rejet d'invitation.
- Suppression d'ami.
- Blocage/deblocage.

### Stories

`src/pages/StoryEditorPage.tsx`

- Creation d'une story avec image + label.
- Ecriture de `expiresAt` a +24h.
- Affichage des stories actives sur le dashboard uniquement.

### Profil

- `src/pages/ProfileEditorPage.tsx`: edition de `name`, `handle`, `bio`, `avatar`.

## Modele de donnees Firestore

Collections principales:

- `users`
  - `uid`, `name`, `email`, `handle`, `avatar`, `bio`, `followersCount`, `followingCount`, `role`, `createdAt`
- `posts`
  - `authorId`, `authorName`, `authorAvatar`, `title`, `content`, `image`, `tags`, `isPrivate`, `allowComments`, `likesCount`, `commentsCount`, `createdAt`
- `stories`
  - `ownerId`, `ownerName`, `ownerAvatar`, `label`, `image`, `expiresAt`, `createdAt`
- `likes`
  - `userId`, `postId`, `createdAt`
- `comments`
  - `userId`, `userName`, `userAvatar`, `postId`, `content`, `createdAt`
- `friendRequests`
  - `senderId`, `receiverId`, `status`, `createdAt`
- `friends`
  - `userA`, `userB`, `members`, `createdAt`
- `blocks`
  - `blockerId`, `blockedId`, `createdAt`
- `follows`
  - encore present dans les regles et certaines stats utilisateur, mais la logique active de feed social repose maintenant surtout sur `friends`.

## Regles Firestore

Fichier: `firestore.rules`.

Comportements importants:

- Lecture reservee aux utilisateurs authentifies.
- Lecture des posts conditionnee par `canReadPost(...)`:
  - auteur courant,
  - ou post public d'un ami,
  - et absence de blocage bilateral.
- Commentaires autorises seulement si le post source accepte les commentaires.
- Collections sociales (`friendRequests`, `friends`, `blocks`) securisees avec validation des identifiants et des timestamps recents.
- Histoires supprimables par proprietaire ou admin.

## Limitations et points d'attention

- Les stories expirees ne sont pas supprimees physiquement de Firestore automatiquement.
  L'expiration est appliquee dans l'UI.
- Le lien "Forgot password" existe dans l'UI login mais aucune route dediee n'est declaree actuellement.
- La route `/bookmarks` existe mais reutilise `DashboardPage`.
- `followersCount` / `followingCount` existent dans le profil, mais la relation sociale principale du feed est maintenant `friends`.

## Structure rapide

```text
src/
  components/  composants UI reutilisables
  context/     etat global (auth)
  lib/         initialisation Firebase + utilitaires
  pages/       ecrans metier
```

## Licence

Aucune licence n'est declaree pour le moment.