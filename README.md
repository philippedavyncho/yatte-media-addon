# Yatte Media

Addon Stremio open source en français : catalogues de films et séries alimentés par TMDB, recherche, fiches détaillées et connexion facultative à une bibliothèque Yatte Media Server.

> L’addon ne fournit aucune source vidéo publique. Il expose uniquement les fichiers personnels terminés et autorisés du serveur que l’utilisateur a configuré.

## Fonctionnalités

- Films populaires et nouveautés cinéma.
- Séries populaires et nouveautés séries.
- Catalogues par genre et recherche de films/séries.
- Affiches, descriptions, genres et années de sortie TMDB.
- Bibliothèque personnelle et progression aria2 quand un serveur Yatte est connecté.
- Recherche de films portant une déclaration de domaine public dans Internet Archive et téléchargement torrent sur le serveur Yatte.
- Lecture directe des vidéos terminées depuis le serveur personnel, avec requêtes HTTP Range.
- Page de configuration avec test de connexion et installation Stremio.
- Limitation des requêtes HTTP et des tests de connexion.
- Utilisable en mode catalogue seul, sans compte ni serveur Yatte.

L’interface de lecture et les fiches restent celles de Stremio. L’addon ne remplace pas l’interface native du lecteur.

## Architecture

```text
src/
  addon/       manifest et assemblage des handlers SDK
  catalogs/    catalogues TMDB, genres, bibliothèque et téléchargements
  metadata/    client TMDB, cache et normalisation des fiches
  streams/     flux autorisés de la bibliothèque personnelle
  providers/   client HTTP du serveur Yatte avec protection SSRF
  config/      configuration runtime et page d’installation
  server-app.js serveur HTTP, routeur SDK, test de connexion
tests/         tests de protocole, métadonnées, configuration et sécurité
docs/          contrat API, décisions et déploiement
```

Le service addon est indépendant du backend torrent. L’addon conserve seulement un cache mémoire borné ; SQLite n’est pas nécessaire à son fonctionnement. Le SDK officiel est `stremio-addon-sdk` 1.6.10. Il fournit `addonBuilder`, `getRouter`, la validation du manifest, les routes du protocole et CORS. Le SDK n’a pas de dépendance native ; l’application utilise Node.js 24 LTS et Express 4.21.2.

## Prérequis

- Node.js 24 LTS recommandé (minimum Node 22.9).
- npm.
- Un jeton TMDB API Read Access Token pour les catalogues publics.
- Facultatif : une instance Yatte Media Server avec l’API addon dédiée activée.

Le SDK actuel est publié en version 1.6.10 sur npm. Le lockfile fixe les dépendances. Aucun module natif ni binaire téléchargé à l’installation n’est requis.

## Installation et démarrage local

```sh
cd yatte-media-addon
npm ci
cp .env.example .env
```

Définir `TMDB_API_READ_ACCESS_TOKEN` dans l’environnement ou dans `.env` local (ne jamais committer ce fichier). Ensuite :

```sh
npm start
```

Ouvrir `http://127.0.0.1:7000/configure`. Pour le test local, ajouter l’addon par l’adresse `127.0.0.1`. Les versions Stremio qui imposent HTTPS aux URLs non-loopback ne chargeront pas une URL HTTP du réseau local.

## Configuration Yatte

Dans `/configure`, saisir l’adresse du serveur et son jeton addon dédié, puis tester la connexion. Le dépôt autonome `yatte-media-server` expose l’API v1 décrite dans [docs/API-CONTRACT.md](docs/API-CONTRACT.md).

Un addon hébergé en public refuse les URLs HTTP et les adresses IP privées, locales ou link-local afin d’éviter les requêtes SSRF. Pour une instance auto-hébergée dans le réseau domestique, configurer explicitement :

```env
PUBLIC_ADDON_MODE=false
ALLOW_PRIVATE_SERVER_URL=true
```

N’activer l’accès aux IP privées que sur une instance que tu contrôles. Une instance publique doit joindre le serveur Yatte via une adresse HTTPS accessible depuis Internet, par exemple un domaine et un tunnel HTTPS correctement protégé. Un serveur Yatte accessible seulement sur le Wi-Fi n’est pas joignable par l’hébergement public.

L’addon limite les requêtes à 300/minute par adresse source par défaut (`REQUESTS_PER_MINUTE`). Render doit activer `TRUST_PROXY=true` pour lire l’adresse client transmise par son proxy; n’activer ce réglage que derrière un proxy de confiance.

Le SDK transmet les paramètres utilisateur dans le chemin de l'URL d'installation de l'addon. Le jeton peut donc apparaître dans cette URL, dans l'historique local ou dans les journaux d'un proxy. Utiliser un jeton addon dédié, révocable, protéger l'accès aux logs et ne pas partager le lien configuré. Ce jeton permet la lecture de la bibliothèque et la création de liens signés limités aux torrents marqués domaine public sur Internet Archive; il ne permet pas d'appeler l'API d'administration. Le jeton d'administration Yatte/aria2 ne doit jamais être utilisé ici.

Pour que la recherche de films du domaine public fonctionne, configurer `YATTE_ADDON_TOKEN`, puis saisir l'URL du serveur et ce jeton dédié dans Stremio. Pour un identifiant IMDb (`tt...`), l'addon résout le titre avec TMDB, puis utilise Cinemeta comme repli sans clé si TMDB n'est pas configuré ou répond en erreur. Un identifiant TMDB (`tmdb:movie:...`) et les catalogues TMDB propres à l'addon nécessitent `TMDB_API_READ_ACCESS_TOKEN`. L'addon cherche ensuite des correspondances Internet Archive déclarées sous Public Domain Mark 1.0 ou CC0. En sélectionnant un résultat, Stremio appelle le serveur, qui revalide ces métadonnées, télécharge le torrent avec aria2 et renvoie le fichier vidéo une fois terminé. Le serveur limite à deux ces téléchargements simultanés.

Les licences et déclarations sont fournies par les déposants Internet Archive et peuvent être inexactes ou varier selon le pays. Vérifier la fiche de l'œuvre et ses droits avant de lancer un téléchargement. La source publique ne couvre ici que les films; les séries et la lecture avant la fin du téléchargement ne sont pas prises en charge. Le téléchargement peut prendre du temps; la lecture ne démarre qu'une fois le fichier terminé.

## TMDB et attribution

Fournir `TMDB_API_READ_ACCESS_TOKEN` côté serveur. Le client appelle l’API TMDB avec un en-tête Bearer ; la clé ne va pas dans les réponses Stremio. `TMDB_LANGUAGE` vaut `fr-FR` par défaut. Les réponses sont mises en cache en mémoire pendant cinq minutes (250 entrées maximum).

L’utilisation de l’API et des images TMDB doit respecter ses conditions. Pour un usage non commercial, afficher le logo TMDB approuvé et le texte suivant dans la section À propos/Crédits de la distribution : « This product uses the TMDB API but is not endorsed or certified by TMDB. » Une licence commerciale doit être demandée à TMDB. Les images et métadonnées ne deviennent pas libres de droits parce que le code de l’addon est open source.

## Installation dans Stremio

1. Déployer l’addon sur une URL HTTPS publique ou locale (loopback).
2. Ouvrir `https://<hôte>/configure`.
3. Laisser les champs serveur vides pour les catalogues publics seuls, ou renseigner et tester l’instance Yatte.
4. Cliquer sur **Installer dans Stremio** et confirmer dans l’application.

Le serveur HTTPS doit fournir `/manifest.json`, CORS est ajouté par le SDK. Les flux vidéo viennent directement du serveur personnel et doivent être joignables depuis l’appareil qui lit la vidéo. Pour Google TV, utiliser une adresse stable du téléphone/serveur et vérifier son accessibilité depuis le réseau du téléviseur.

## Déploiement HTTPS

### Render Blueprint

Le fichier [`render.yaml`](render.yaml) décrit un service Node HTTPS public. Connecter un dépôt GitHub contenant le dossier addon à Render, créer le Blueprint, puis saisir le jeton TMDB lorsque Render le demande. Render fournit une URL `onrender.com` avec terminaison TLS et sonde `/manifest.json`. Tu peux ensuite ajouter un domaine personnalisé.

### Docker ou autre hébergeur Node

```sh
docker build -t yatte-media-addon .
docker run --rm -p 7000:7000 -e TMDB_API_READ_ACCESS_TOKEN='…' yatte-media-addon
```

Terminer TLS devant le port 7000 avec l’hébergeur ou un reverse proxy. Ne pas exposer le serveur de développement directement en HTTP sur Internet.

## Tests

```sh
npm ci
npm test
npm audit
npm run check
```

Les tests utilisent un faux fournisseur TMDB et un faux serveur local pour les scénarios de protocole ; ils n’exigent pas de vraie clé API. Ils valident le manifest et le routeur SDK, la recherche, les métadonnées, la configuration, le refus SSRF, le token read-only, les fichiers terminés, les liens signés et HTTP Range. La lecture dans les applications Stremio Android/TV/Google TV et une vraie instance TMDB restent des essais manuels à effectuer après déploiement.

## Dépannage

- **Catalogues vides** : vérifier `TMDB_API_READ_ACCESS_TOKEN`, le réseau sortant et les limites TMDB.
- **Connexion Yatte refusée** : vérifier `YATTE_ADDON_TOKEN`, l’URL HTTPS publique, les logs et la compatibilité d’API v1.
- **Adresse privée bloquée** : le service hébergé refuse le LAN. Utiliser une URL HTTPS publique/tunnel ou auto-héberger l’addon avec les options de réseau privé.
- **Vidéo absente** : seuls les fichiers vidéo complets enregistrés comme tâche aria2 `complete` et situés sous `YATTE_DOWNLOAD_DIR` sont publiés.
- **Lecture sans navigation** : vérifier que le reverse proxy transmet `Range` et `HEAD` sans tamponner le corps vidéo.
- **Google TV inaccessible** : l’URL manifeste HTTPS et l’URL de média sont deux connexions distinctes. Tester le manifeste depuis Stremio puis l’URL de média depuis le téléviseur.

## Captures d’écran

À ajouter après essai sur Stremio Desktop et Google TV : page de configuration, rangée catalogue, fiche TMDB et bibliothèque personnelle.

## Contribution

1. Forker le dépôt et créer une branche.
2. Installer avec `npm ci`.
3. Exécuter `npm test`, `npm run check` et `npm audit`.
4. Ouvrir une pull request décrivant le changement et les tests Stremio réalisés.

Ne pas ajouter de scrapers de sources illicites, de clés TMDB, de jetons Yatte ni de liens de bibliothèques personnelles aux fixtures.

## Licence

Code distribué sous licence MIT (voir [LICENSE](LICENSE)). Les marques, affiches et données TMDB restent soumises aux droits et conditions de leurs titulaires.
